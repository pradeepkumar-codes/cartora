-- ==============================================================================
-- CARTORA DATABASE MIGRATION: PHASE 4
-- Advanced Admin Controls, Approval Workflows, Role Escalation & Immutable Audit Logs
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ENUM EXTENSIONS: Item & Approval Statuses
-- ------------------------------------------------------------------------------
ALTER TYPE item_status_type ADD VALUE IF NOT EXISTS 'changes_requested';
ALTER TYPE item_status_type ADD VALUE IF NOT EXISTS 'cancelled';
ALTER TYPE item_status_type ADD VALUE IF NOT EXISTS 'removed';

ALTER TYPE approval_status_type ADD VALUE IF NOT EXISTS 'changes_requested';
ALTER TYPE approval_status_type ADD VALUE IF NOT EXISTS 'cancelled';
ALTER TYPE approval_status_type ADD VALUE IF NOT EXISTS 'removed';

-- ------------------------------------------------------------------------------
-- 2. SCHEMA EXTENSIONS: cart_items, room_members, rooms, notifications
-- ------------------------------------------------------------------------------

-- cart_items extensions for advanced approvals
ALTER TABLE public.cart_items
ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
ADD COLUMN IF NOT EXISTS approval_notes TEXT,
ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_cart_items_status_room ON public.cart_items(room_id, status);

-- room_members extensions for granular member permissions & custom spending caps
ALTER TABLE public.room_members
ADD COLUMN IF NOT EXISTS can_add_items BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS can_approve_items BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS can_invite BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS custom_spending_limit NUMERIC(12,2) DEFAULT NULL CHECK (custom_spending_limit IS NULL OR custom_spending_limit >= 0),
ADD COLUMN IF NOT EXISTS spending_contribution NUMERIC(12,2) NOT NULL DEFAULT 0.00;

-- rooms table granular locking flags
ALTER TABLE public.rooms
ADD COLUMN IF NOT EXISTS lock_product_additions BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS lock_membership_joining BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS lock_cart_editing BOOLEAN NOT NULL DEFAULT false;

-- notifications table event_type tagging
ALTER TABLE public.notifications
ADD COLUMN IF NOT EXISTS event_type VARCHAR(50) DEFAULT 'general';

CREATE INDEX IF NOT EXISTS idx_notifications_room_user ON public.notifications(room_id, user_id, is_read);

-- ------------------------------------------------------------------------------
-- 3. AUDIT LOGS TABLE: Immutable Activity Trail
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    actor_name VARCHAR(150),
    action_type VARCHAR(60) NOT NULL,
    target_type VARCHAR(30) NOT NULL, -- 'item' | 'member' | 'room' | 'budget'
    target_id TEXT,
    target_name TEXT,
    previous_value JSONB DEFAULT NULL,
    updated_value JSONB DEFAULT NULL,
    reason TEXT DEFAULT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_room_audit_logs_room_time ON public.room_audit_logs(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_room_audit_logs_action ON public.room_audit_logs(action_type);

-- Enable RLS on audit logs
ALTER TABLE public.room_audit_logs ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 4. SECURITY DEFINER HELPER FUNCTIONS: Role & Permission Validation
-- ------------------------------------------------------------------------------

-- Check if user is Owner of room
CREATE OR REPLACE FUNCTION public.is_room_owner(p_room_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.rooms
        WHERE id = p_room_id AND owner_id = p_user_id
    ) OR EXISTS (
        SELECT 1 FROM public.room_members
        WHERE room_id = p_room_id 
          AND user_id = p_user_id 
          AND role = 'owner' 
          AND status = 'approved'
    );
$$;

-- Check if user is Admin (Owner or Co-Admin) of room
CREATE OR REPLACE FUNCTION public.is_room_admin(p_room_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.room_members
        WHERE room_id = p_room_id 
          AND user_id = p_user_id 
          AND role IN ('owner', 'co-admin') 
          AND status = 'approved'
    ) OR EXISTS (
        SELECT 1 FROM public.rooms
        WHERE id = p_room_id AND owner_id = p_user_id
    );
$$;

-- ------------------------------------------------------------------------------
-- 5. RLS POLICIES FOR AUDIT LOGS
-- ------------------------------------------------------------------------------

-- Members can view audit logs for rooms they belong to
DROP POLICY IF EXISTS "Members can view room audit logs" ON public.room_audit_logs;
CREATE POLICY "Members can view room audit logs"
ON public.room_audit_logs
FOR SELECT
USING (public.is_room_member(room_id, auth.uid()));

-- Insert allowed via authenticated functions and triggers
DROP POLICY IF EXISTS "System can insert audit logs" ON public.room_audit_logs;
CREATE POLICY "System can insert audit logs"
ON public.room_audit_logs
FOR INSERT
WITH CHECK (public.is_room_member(room_id, auth.uid()) OR auth.uid() IS NOT NULL);

-- Strict immutability: Updates and deletes prohibited
DROP POLICY IF EXISTS "No one can update audit logs" ON public.room_audit_logs;
DROP POLICY IF EXISTS "No one can delete audit logs" ON public.room_audit_logs;

-- ------------------------------------------------------------------------------
-- 6. TRANSACTIONAL RPC: Approve Cart Item (Atomic Budget Check & Audit)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_cart_item_transactional(
    p_item_id UUID,
    p_modified_quantity INT DEFAULT NULL,
    p_approval_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_item RECORD;
    v_room RECORD;
    v_actor_name TEXT;
    v_new_qty INT;
    v_item_cost NUMERIC(12,2);
    v_current_approved_spent NUMERIC(12,2);
    v_member_spent NUMERIC(12,2);
    v_member_limit NUMERIC(12,2);
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller must be authenticated.';
    END IF;

    -- Fetch item details
    SELECT * INTO v_item FROM public.cart_items WHERE id = p_item_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Cart item not found: %', p_item_id;
    END IF;

    -- Check caller is room owner or co-admin
    IF NOT public.is_room_admin(v_item.room_id, v_user_id) THEN
        RAISE EXCEPTION 'Forbidden: Only room owners or co-admins can approve items.';
    END IF;

    -- Fetch room details
    SELECT * INTO v_room FROM public.rooms WHERE id = v_item.room_id;
    IF v_room.is_locked OR v_room.lock_cart_editing THEN
        RAISE EXCEPTION 'Room or cart is locked. Cannot approve items.';
    END IF;

    -- Resolve quantity & cost
    v_new_qty := COALESCE(p_modified_quantity, v_item.quantity);
    IF v_new_qty < 1 THEN
        RAISE EXCEPTION 'Item quantity must be at least 1.';
    END IF;
    v_item_cost := (v_item.price * v_new_qty)::numeric(12,2);

    -- Strict Budget Revalidation
    IF v_room.budget_enabled AND v_room.budget_limit > 0 THEN
        SELECT COALESCE(SUM(price * quantity), 0.00)
        INTO v_current_approved_spent
        FROM public.cart_items
        WHERE room_id = v_item.room_id 
          AND status = 'approved'
          AND id <> p_item_id;

        IF v_room.budget_mode = 'strict' AND (v_current_approved_spent + v_item_cost) > v_room.budget_limit THEN
            RAISE EXCEPTION 'Strict Budget Exceeded: Approving this item (₹%) would exceed remaining room budget of ₹% (Total Budget: ₹%, Current Approved: ₹%).',
                v_item_cost,
                GREATEST(0.00, v_room.budget_limit - v_current_approved_spent),
                v_room.budget_limit,
                v_current_approved_spent;
        END IF;

        -- Member limit check
        SELECT custom_spending_limit INTO v_member_limit
        FROM public.room_members
        WHERE room_id = v_item.room_id AND user_id = v_item.added_by;

        v_member_limit := COALESCE(v_member_limit, v_room.per_member_budget, 0);
        IF v_member_limit > 0 AND v_room.budget_mode = 'strict' THEN
            SELECT COALESCE(SUM(price * quantity), 0.00)
            INTO v_member_spent
            FROM public.cart_items
            WHERE room_id = v_item.room_id 
              AND added_by = v_item.added_by
              AND status = 'approved'
              AND id <> p_item_id;

            IF (v_member_spent + v_item_cost) > v_member_limit THEN
                RAISE EXCEPTION 'Member Spending Limit Exceeded: Item cost (₹%) exceeds member spending cap of ₹% (Current Spent: ₹%).',
                    v_item_cost,
                    v_member_limit,
                    v_member_spent;
            END IF;
        END IF;
    END IF;

    -- Update Item to Approved
    UPDATE public.cart_items
    SET status = 'approved',
        quantity = v_new_qty,
        approval_notes = p_approval_notes,
        resolved_by = v_user_id,
        resolved_at = timezone('utc'::text, now()),
        updated_at = timezone('utc'::text, now())
    WHERE id = p_item_id;

    -- Fetch actor name for audit
    SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_user_id;

    -- Insert Audit Log
    INSERT INTO public.room_audit_logs (
        room_id,
        actor_id,
        actor_name,
        action_type,
        target_type,
        target_id,
        target_name,
        previous_value,
        updated_value,
        reason
    ) VALUES (
        v_item.room_id,
        v_user_id,
        COALESCE(v_actor_name, 'Admin'),
        'item_approved',
        'item',
        p_item_id::text,
        v_item.name,
        jsonb_build_object('status', v_item.status, 'quantity', v_item.quantity),
        jsonb_build_object('status', 'approved', 'quantity', v_new_qty, 'price', v_item.price),
        p_approval_notes
    );

    -- Notify item creator
    INSERT INTO public.notifications (
        user_id,
        room_id,
        category,
        event_type,
        title,
        message,
        metadata
    ) VALUES (
        v_item.added_by,
        v_item.room_id,
        'approval',
        'item_approved',
        'Item Approved: ' || v_item.name,
        'Your request for "' || v_item.name || '" has been approved by ' || COALESCE(v_actor_name, 'Admin') || ' and added to the shared cart.',
        jsonb_build_object('item_id', p_item_id, 'approved_by', v_user_id)
    );

    RETURN jsonb_build_object(
        'success', true,
        'item_id', p_item_id,
        'status', 'approved',
        'quantity', v_new_qty,
        'total_cost', v_item_cost,
        'message', 'Item successfully approved and added to shared cart.'
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 7. TRANSACTIONAL RPC: Bulk Approve Cart Items
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bulk_approve_cart_items(
    p_item_ids UUID[],
    p_approval_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item_id UUID;
    v_success_count INT := 0;
    v_errors JSONB := '[]'::jsonb;
    v_res JSONB;
BEGIN
    FOREACH v_item_id IN ARRAY p_item_ids LOOP
        BEGIN
            v_res := public.approve_cart_item_transactional(v_item_id, NULL, p_approval_notes);
            v_success_count := v_success_count + 1;
        EXCEPTION WHEN OTHERS THEN
            v_errors := v_errors || jsonb_build_object('item_id', v_item_id, 'error', SQLERRM);
        END;
    END LOOP;

    RETURN jsonb_build_object(
        'success', (v_success_count > 0),
        'approved_count', v_success_count,
        'total_requested', array_length(p_item_ids, 1),
        'errors', v_errors
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 8. TRANSACTIONAL RPC: Reject Cart Item or Request Changes
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reject_cart_item_transactional(
    p_item_id UUID,
    p_reason TEXT,
    p_request_changes BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_item RECORD;
    v_actor_name TEXT;
    v_target_status item_status_type;
    v_action_label TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller must be authenticated.';
    END IF;

    SELECT * INTO v_item FROM public.cart_items WHERE id = p_item_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Cart item not found: %', p_item_id;
    END IF;

    IF NOT public.is_room_admin(v_item.room_id, v_user_id) THEN
        RAISE EXCEPTION 'Forbidden: Only room owners or co-admins can resolve approvals.';
    END IF;

    v_target_status := CASE WHEN p_request_changes THEN 'changes_requested'::item_status_type ELSE 'rejected'::item_status_type END;
    v_action_label := CASE WHEN p_request_changes THEN 'item_changes_requested' ELSE 'item_rejected' END;

    UPDATE public.cart_items
    SET status = v_target_status,
        rejection_reason = p_reason,
        resolved_by = v_user_id,
        resolved_at = timezone('utc'::text, now()),
        updated_at = timezone('utc'::text, now())
    WHERE id = p_item_id;

    SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_user_id;

    -- Audit Log
    INSERT INTO public.room_audit_logs (
        room_id,
        actor_id,
        actor_name,
        action_type,
        target_type,
        target_id,
        target_name,
        previous_value,
        updated_value,
        reason
    ) VALUES (
        v_item.room_id,
        v_user_id,
        COALESCE(v_actor_name, 'Admin'),
        v_action_label,
        'item',
        p_item_id::text,
        v_item.name,
        jsonb_build_object('status', v_item.status),
        jsonb_build_object('status', v_target_status),
        p_reason
    );

    -- Notify item creator
    INSERT INTO public.notifications (
        user_id,
        room_id,
        category,
        event_type,
        title,
        message,
        metadata
    ) VALUES (
        v_item.added_by,
        v_item.room_id,
        'approval',
        v_action_label,
        CASE WHEN p_request_changes THEN 'Changes Requested: ' || v_item.name ELSE 'Item Request Rejected: ' || v_item.name END,
        'Reason: ' || COALESCE(p_reason, 'No reason specified.'),
        jsonb_build_object('item_id', p_item_id, 'reason', p_reason, 'status', v_target_status)
    );

    RETURN jsonb_build_object(
        'success', true,
        'item_id', p_item_id,
        'status', v_target_status,
        'message', CASE WHEN p_request_changes THEN 'Changes requested from member.' ELSE 'Item rejected.' END
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 9. TRANSACTIONAL RPC: Transfer Room Ownership
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.transfer_room_ownership_transactional(
    p_room_id UUID,
    p_new_owner_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_new_owner RECORD;
    v_actor_name TEXT;
    v_new_owner_name TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller must be authenticated.';
    END IF;

    -- Validate caller is current owner
    IF NOT public.is_room_owner(p_room_id, v_user_id) THEN
        RAISE EXCEPTION 'Forbidden: Only the current room owner can transfer ownership.';
    END IF;

    IF v_user_id = p_new_owner_id THEN
        RAISE EXCEPTION 'New owner cannot be the current owner.';
    END IF;

    -- Validate target user is an approved member
    SELECT rm.*, p.full_name INTO v_new_owner 
    FROM public.room_members rm
    JOIN public.profiles p ON p.id = rm.user_id
    WHERE rm.room_id = p_room_id AND rm.user_id = p_new_owner_id AND rm.status = 'approved';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target user must be an approved member of this room.';
    END IF;

    -- Update rooms owner_id
    UPDATE public.rooms
    SET owner_id = p_new_owner_id,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_room_id;

    -- Update new owner role to 'owner'
    UPDATE public.room_members
    SET role = 'owner'
    WHERE room_id = p_room_id AND user_id = p_new_owner_id;

    -- Demote old owner to 'co-admin'
    UPDATE public.room_members
    SET role = 'co-admin'
    WHERE room_id = p_room_id AND user_id = v_user_id;

    SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_user_id;
    v_new_owner_name := v_new_owner.full_name;

    -- Audit Log
    INSERT INTO public.room_audit_logs (
        room_id,
        actor_id,
        actor_name,
        action_type,
        target_type,
        target_id,
        target_name,
        previous_value,
        updated_value,
        reason
    ) VALUES (
        p_room_id,
        v_user_id,
        COALESCE(v_actor_name, 'Previous Owner'),
        'ownership_transferred',
        'member',
        p_new_owner_id::text,
        v_new_owner_name,
        jsonb_build_object('owner_id', v_user_id),
        jsonb_build_object('owner_id', p_new_owner_id),
        'Ownership transferred by previous owner'
    );

    RETURN jsonb_build_object(
        'success', true,
        'room_id', p_room_id,
        'new_owner_id', p_new_owner_id,
        'message', 'Room ownership successfully transferred to ' || v_new_owner_name
    );
END;
$$;
