-- ==============================================================================
-- CARTORA DATABASE MIGRATION: PHASE 5
-- Smart Shared Shopping Cart, Duplicate Intelligence, Lifecycle & Cost Calculator
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ENUMS & EXTENSIONS: Priority & Expense Types
-- ------------------------------------------------------------------------------
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'priority_level') THEN
        CREATE TYPE priority_level AS ENUM ('essential', 'normal', 'optional', 'low', 'med', 'high', 'urgent');
    ELSE
        ALTER TYPE priority_level ADD VALUE IF NOT EXISTS 'essential';
        ALTER TYPE priority_level ADD VALUE IF NOT EXISTS 'normal';
        ALTER TYPE priority_level ADD VALUE IF NOT EXISTS 'optional';
    END IF;
END $$;

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'expense_type') THEN
        CREATE TYPE expense_type AS ENUM ('shared', 'personal');
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. SCHEMA EXTENSIONS: cart_items table
-- ------------------------------------------------------------------------------
ALTER TABLE public.cart_items
ADD COLUMN IF NOT EXISTS product_id TEXT,
ADD COLUMN IF NOT EXISTS brand TEXT,
ADD COLUMN IF NOT EXISTS model TEXT,
ADD COLUMN IF NOT EXISTS variant TEXT,
ADD COLUMN IF NOT EXISTS retailer_identifier TEXT,
ADD COLUMN IF NOT EXISTS normalized_name TEXT,
ADD COLUMN IF NOT EXISTS expense_type VARCHAR(20) NOT NULL DEFAULT 'shared',
ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL,
ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS restored_at TIMESTAMPTZ DEFAULT NULL,
ADD COLUMN IF NOT EXISTS restored_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Indexes for fast querying, filtering and duplicate detection
CREATE INDEX IF NOT EXISTS idx_cart_items_room_deleted ON public.cart_items(room_id, is_deleted);
CREATE INDEX IF NOT EXISTS idx_cart_items_room_product ON public.cart_items(room_id, product_id) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_cart_items_room_normalized_name ON public.cart_items(room_id, normalized_name) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_cart_items_room_expense_type ON public.cart_items(room_id, expense_type);
CREATE INDEX IF NOT EXISTS idx_cart_items_priority ON public.cart_items(room_id, priority);

-- ------------------------------------------------------------------------------
-- 3. SCHEMA EXTENSIONS: rooms table (Delivery, Discounts & Cart Lifecycle)
-- ------------------------------------------------------------------------------
ALTER TABLE public.rooms
ADD COLUMN IF NOT EXISTS free_delivery_threshold NUMERIC(12,2) NOT NULL DEFAULT 400.00,
ADD COLUMN IF NOT EXISTS estimated_delivery_fee NUMERIC(12,2) NOT NULL DEFAULT 49.00,
ADD COLUMN IF NOT EXISTS manual_discount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS cart_lifecycle_status VARCHAR(30) NOT NULL DEFAULT 'active'; -- 'active' | 'locked' | 'completed' | 'archived'

-- ------------------------------------------------------------------------------
-- 4. CART SNAPSHOTS TABLE: Completed Sessions & Finalized Orders
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_cart_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    snapshot_title VARCHAR(200) NOT NULL,
    finalized_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    subtotal NUMERIC(12,2) NOT NULL,
    delivery_fee NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    discount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    grand_total NUMERIC(12,2) NOT NULL,
    items_count INTEGER NOT NULL DEFAULT 0,
    approved_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    member_shares JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(30) NOT NULL DEFAULT 'completed', -- 'completed' | 'archived'
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cart_snapshots_room ON public.room_cart_snapshots(room_id, created_at DESC);

-- Enable RLS on snapshots
ALTER TABLE public.room_cart_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view room cart snapshots" ON public.room_cart_snapshots;
CREATE POLICY "Members can view room cart snapshots"
ON public.room_cart_snapshots FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.room_members rm
        WHERE rm.room_id = room_cart_snapshots.room_id
          AND rm.user_id = auth.uid()
          AND rm.status = 'approved'
    )
);

DROP POLICY IF EXISTS "Admins can create cart snapshots" ON public.room_cart_snapshots;
CREATE POLICY "Admins can create cart snapshots"
ON public.room_cart_snapshots FOR INSERT
TO authenticated
WITH CHECK (
    public.is_room_admin(room_id, auth.uid())
);

-- ------------------------------------------------------------------------------
-- 5. ATOMIC RPC: Smart Item Addition (Open/Approval Mode & Budget Guard)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.add_cart_item_smart(
    p_room_id UUID,
    p_name TEXT,
    p_price NUMERIC,
    p_quantity INTEGER DEFAULT 1,
    p_product_id TEXT DEFAULT NULL,
    p_brand TEXT DEFAULT NULL,
    p_model TEXT DEFAULT NULL,
    p_variant TEXT DEFAULT NULL,
    p_category TEXT DEFAULT 'General',
    p_image TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_priority TEXT DEFAULT 'normal',
    p_expense_type TEXT DEFAULT 'shared',
    p_retailer_url TEXT DEFAULT NULL,
    p_assigned_to UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_caller_role VARCHAR(20);
    v_room RECORD;
    v_item_cost NUMERIC(12,2);
    v_target_status item_status_type;
    v_target_approval approval_status_type;
    v_new_item_id UUID;
    v_normalized TEXT;
    v_user_name TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    -- Fetch caller role & verify approved membership
    SELECT role INTO v_caller_role
    FROM public.room_members
    WHERE room_id = p_room_id AND user_id = v_user_id AND status = 'approved';

    IF v_caller_role IS NULL THEN
        RAISE EXCEPTION 'Not an active approved member of this room.';
    END IF;

    -- Fetch caller name
    SELECT COALESCE(full_name, 'Room Member') INTO v_user_name
    FROM public.profiles
    WHERE id = v_user_id;

    -- Lock room record to prevent race conditions during budget check
    SELECT * INTO v_room
    FROM public.rooms
    WHERE id = p_room_id
    FOR UPDATE;

    IF v_room IS NULL THEN
        RAISE EXCEPTION 'Room does not exist.';
    END IF;

    -- Check lock states
    IF v_room.status = 'archived' OR v_room.cart_lifecycle_status = 'archived' THEN
        RAISE EXCEPTION 'This room is archived and cannot receive new items.';
    END IF;

    IF v_room.lock_product_additions THEN
        RAISE EXCEPTION 'Product additions are currently locked by the room administrator.';
    END IF;

    -- Validate quantity
    IF p_quantity < 1 OR p_quantity > 99 THEN
        RAISE EXCEPTION 'Quantity must be between 1 and 99.';
    END IF;

    v_item_cost := ROUND(p_price * p_quantity, 2);
    v_normalized := LOWER(REGEXP_REPLACE(TRIM(p_name), '[^a-zA-Z0-9]+', ' ', 'g'));

    -- Determine item entry status based on room mode
    IF v_room.mode = 'open' THEN
        v_target_status := 'approved'::item_status_type;
        v_target_approval := 'approved'::approval_status_type;

        -- Strict budget enforcement in Open Mode
        IF v_room.budget_mode = 'strict' AND v_room.budget > 0 THEN
            IF (v_room.spent + v_item_cost) > v_room.budget THEN
                RAISE EXCEPTION 'Strict Budget Exceeded: Addition of ₹% would bring total to ₹%, exceeding budget ceiling of ₹%.',
                    v_item_cost, (v_room.spent + v_item_cost), v_room.budget;
            END IF;
        END IF;

        -- Update room spent atomically
        UPDATE public.rooms
        SET spent = spent + v_item_cost,
            updated_at = timezone('utc'::text, now())
        WHERE id = p_room_id;
    ELSE
        -- Approval Mode: enters as pending
        v_target_status := 'pending'::item_status_type;
        v_target_approval := 'pending'::approval_status_type;
    END IF;

    -- Insert into cart_items
    INSERT INTO public.cart_items (
        room_id,
        added_by,
        product_id,
        name,
        brand,
        model,
        variant,
        normalized_name,
        category,
        price,
        quantity,
        image,
        notes,
        priority,
        status,
        approval_status,
        expense_type,
        assigned_to,
        retailer_url,
        is_deleted
    ) VALUES (
        p_room_id,
        v_user_id,
        p_product_id,
        p_name,
        p_brand,
        p_model,
        p_variant,
        v_normalized,
        p_category,
        p_price,
        p_quantity,
        p_image,
        p_notes,
        p_priority::priority_level,
        v_target_status,
        v_target_approval,
        p_expense_type,
        p_assigned_to,
        p_retailer_url,
        false
    )
    RETURNING id INTO v_new_item_id;

    -- Log activity
    INSERT INTO public.room_audit_logs (
        room_id,
        actor_id,
        actor_name,
        action_type,
        target_type,
        target_id,
        target_name,
        updated_value
    ) VALUES (
        p_room_id,
        v_user_id,
        v_user_name,
        CASE WHEN v_room.mode = 'open' THEN 'item_added_open_mode' ELSE 'item_submitted_approval' END,
        'item',
        v_new_item_id::text,
        p_name,
        jsonb_build_object(
            'price', p_price,
            'quantity', p_quantity,
            'total', v_item_cost,
            'status', v_target_status,
            'expense_type', p_expense_type
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'item_id', v_new_item_id,
        'status', v_target_status,
        'is_approved', (v_target_status = 'approved'),
        'total_cost', v_item_cost
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 6. ATOMIC RPC: Update Item Quantity with Budget Revalidation
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_cart_item_qty_transactional(
    p_item_id UUID,
    p_new_quantity INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_caller_role VARCHAR(20);
    v_item RECORD;
    v_room RECORD;
    v_diff_qty INTEGER;
    v_cost_diff NUMERIC(12,2);
    v_user_name TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_new_quantity < 1 OR p_new_quantity > 99 THEN
        RAISE EXCEPTION 'Quantity must be between 1 and 99.';
    END IF;

    -- Select and lock the item
    SELECT * INTO v_item
    FROM public.cart_items
    WHERE id = p_item_id AND is_deleted = false
    FOR UPDATE;

    IF v_item IS NULL THEN
        RAISE EXCEPTION 'Item not found or has been removed.';
    END IF;

    -- Verify membership and permissions
    SELECT role INTO v_caller_role
    FROM public.room_members
    WHERE room_id = v_item.room_id AND user_id = v_user_id AND status = 'approved';

    IF v_caller_role IS NULL THEN
        RAISE EXCEPTION 'Not an active approved member of this room.';
    END IF;

    -- Lock room
    SELECT * INTO v_room
    FROM public.rooms
    WHERE id = v_item.room_id
    FOR UPDATE;

    IF v_room.lock_cart_editing AND v_caller_role = 'member' THEN
        RAISE EXCEPTION 'Cart editing is currently locked by the administrator.';
    END IF;

    -- Authorization check: owner/co-admin can edit any item; member can only edit own item
    IF v_caller_role = 'member' AND v_item.added_by != v_user_id THEN
        RAISE EXCEPTION 'Members can only adjust the quantity of their own items.';
    END IF;

    v_diff_qty := p_new_quantity - v_item.quantity;
    v_cost_diff := ROUND(v_item.price * v_diff_qty, 2);

    -- If item is approved, validate budget if increasing
    IF v_item.status = 'approved' AND v_cost_diff > 0 THEN
        IF v_room.budget_mode = 'strict' AND v_room.budget > 0 THEN
            IF (v_room.spent + v_cost_diff) > v_room.budget THEN
                RAISE EXCEPTION 'Strict Budget Exceeded: Increasing quantity to % would cost an extra ₹%, exceeding budget ceiling of ₹%.',
                    p_new_quantity, v_cost_diff, v_room.budget;
            END IF;
        END IF;

        UPDATE public.rooms
        SET spent = spent + v_cost_diff,
            updated_at = timezone('utc'::text, now())
        WHERE id = v_item.room_id;
    ELSIF v_item.status = 'approved' AND v_cost_diff < 0 THEN
        UPDATE public.rooms
        SET spent = GREATEST(0.00, spent + v_cost_diff),
            updated_at = timezone('utc'::text, now())
        WHERE id = v_item.room_id;
    END IF;

    -- Update item
    UPDATE public.cart_items
    SET quantity = p_new_quantity,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_item_id;

    SELECT COALESCE(full_name, 'Member') INTO v_user_name FROM public.profiles WHERE id = v_user_id;

    -- Log change
    INSERT INTO public.room_audit_logs (
        room_id, actor_id, actor_name, action_type, target_type, target_id, target_name,
        previous_value, updated_value
    ) VALUES (
        v_item.room_id, v_user_id, v_user_name, 'quantity_updated', 'item', p_item_id::text, v_item.name,
        jsonb_build_object('quantity', v_item.quantity),
        jsonb_build_object('quantity', p_new_quantity, 'cost_difference', v_cost_diff)
    );

    RETURN jsonb_build_object(
        'success', true,
        'item_id', p_item_id,
        'previous_quantity', v_item.quantity,
        'new_quantity', p_new_quantity,
        'cost_difference', v_cost_diff
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 7. ATOMIC RPC: Soft Removal & Undo Restoration
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.soft_remove_cart_item(
    p_item_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_caller_role VARCHAR(20);
    v_item RECORD;
    v_user_name TEXT;
    v_item_cost NUMERIC(12,2);
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

    SELECT * INTO v_item FROM public.cart_items WHERE id = p_item_id AND is_deleted = false FOR UPDATE;
    IF v_item IS NULL THEN RAISE EXCEPTION 'Item not found or already removed.'; END IF;

    SELECT role INTO v_caller_role FROM public.room_members
    WHERE room_id = v_item.room_id AND user_id = v_user_id AND status = 'approved';
    IF v_caller_role IS NULL THEN RAISE EXCEPTION 'Not a member of this room.'; END IF;

    IF v_caller_role = 'member' AND v_item.added_by != v_user_id THEN
        RAISE EXCEPTION 'Members can only remove their own items.';
    END IF;

    v_item_cost := ROUND(v_item.price * v_item.quantity, 2);

    -- If item was approved, decrement room spent
    IF v_item.status = 'approved' THEN
        UPDATE public.rooms
        SET spent = GREATEST(0.00, spent - v_item_cost),
            updated_at = timezone('utc'::text, now())
        WHERE id = v_item.room_id;
    END IF;

    -- Mark as soft deleted
    UPDATE public.cart_items
    SET is_deleted = true,
        deleted_at = timezone('utc'::text, now()),
        deleted_by = v_user_id,
        rejection_reason = COALESCE(p_reason, rejection_reason),
        updated_at = timezone('utc'::text, now())
    WHERE id = p_item_id;

    SELECT COALESCE(full_name, 'Member') INTO v_user_name FROM public.profiles WHERE id = v_user_id;

    INSERT INTO public.room_audit_logs (
        room_id, actor_id, actor_name, action_type, target_type, target_id, target_name, reason
    ) VALUES (
        v_item.room_id, v_user_id, v_user_name, 'item_removed', 'item', p_item_id::text, v_item.name, p_reason
    );

    RETURN jsonb_build_object('success', true, 'item_id', p_item_id, 'is_deleted', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_cart_item(
    p_item_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_caller_role VARCHAR(20);
    v_item RECORD;
    v_room RECORD;
    v_item_cost NUMERIC(12,2);
    v_user_name TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

    SELECT * INTO v_item FROM public.cart_items WHERE id = p_item_id AND is_deleted = true FOR UPDATE;
    IF v_item IS NULL THEN RAISE EXCEPTION 'Deleted item not found.'; END IF;

    SELECT role INTO v_caller_role FROM public.room_members
    WHERE room_id = v_item.room_id AND user_id = v_user_id AND status = 'approved';
    IF v_caller_role IS NULL THEN RAISE EXCEPTION 'Not a member of this room.'; END IF;

    SELECT * INTO v_room FROM public.rooms WHERE id = v_item.room_id FOR UPDATE;

    v_item_cost := ROUND(v_item.price * v_item.quantity, 2);

    -- If restoring an approved item, revalidate budget
    IF v_item.status = 'approved' THEN
        IF v_room.budget_mode = 'strict' AND v_room.budget > 0 THEN
            IF (v_room.spent + v_item_cost) > v_room.budget THEN
                RAISE EXCEPTION 'Cannot restore item: Restoring this approved item (₹%) exceeds the budget ceiling (₹%).',
                    v_item_cost, v_room.budget;
            END IF;
        END IF;

        UPDATE public.rooms
        SET spent = spent + v_item_cost,
            updated_at = timezone('utc'::text, now())
        WHERE id = v_item.room_id;
    END IF;

    UPDATE public.cart_items
    SET is_deleted = false,
        restored_at = timezone('utc'::text, now()),
        restored_by = v_user_id,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_item_id;

    SELECT COALESCE(full_name, 'Member') INTO v_user_name FROM public.profiles WHERE id = v_user_id;

    INSERT INTO public.room_audit_logs (
        room_id, actor_id, actor_name, action_type, target_type, target_id, target_name
    ) VALUES (
        v_item.room_id, v_user_id, v_user_name, 'item_restored', 'item', p_item_id::text, v_item.name
    );

    RETURN jsonb_build_object('success', true, 'item_id', p_item_id, 'is_restored', true);
END;
$$;

-- ------------------------------------------------------------------------------
-- 8. ATOMIC RPC: Finalize Shopping Session Snapshot
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.finalize_cart_session(
    p_room_id UUID,
    p_title VARCHAR(200) DEFAULT 'Finalized Shared Order'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_caller_role VARCHAR(20);
    v_room RECORD;
    v_approved_items JSONB;
    v_items_count INTEGER;
    v_subtotal NUMERIC(12,2) := 0.00;
    v_delivery_fee NUMERIC(12,2) := 0.00;
    v_discount NUMERIC(12,2) := 0.00;
    v_grand_total NUMERIC(12,2) := 0.00;
    v_snapshot_id UUID;
    v_user_name TEXT;
    v_shares JSONB;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

    IF NOT public.is_room_admin(p_room_id, v_user_id) THEN
        RAISE EXCEPTION 'Only Room Owners and Co-Admins can finalize a shopping session.';
    END IF;

    SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id FOR UPDATE;
    IF v_room IS NULL THEN RAISE EXCEPTION 'Room not found.'; END IF;

    -- Aggregate approved items
    SELECT 
        COALESCE(jsonb_agg(
            jsonb_build_object(
                'id', ci.id,
                'product_id', ci.product_id,
                'name', ci.name,
                'brand', ci.brand,
                'price', ci.price,
                'quantity', ci.quantity,
                'total', ROUND(ci.price * ci.quantity, 2),
                'added_by', ci.added_by,
                'expense_type', ci.expense_type,
                'image', ci.image
            )
        ), '[]'::jsonb),
        COUNT(ci.id),
        COALESCE(SUM(ROUND(ci.price * ci.quantity, 2)), 0.00)
    INTO v_approved_items, v_items_count, v_subtotal
    FROM public.cart_items ci
    WHERE ci.room_id = p_room_id
      AND ci.status = 'approved'
      AND ci.is_deleted = false;

    IF v_items_count = 0 THEN
        RAISE EXCEPTION 'Cannot finalize session with zero approved items.';
    END IF;

    -- Calculate delivery fee based on threshold
    IF v_subtotal >= v_room.free_delivery_threshold THEN
        v_delivery_fee := 0.00;
    ELSE
        v_delivery_fee := v_room.estimated_delivery_fee;
    END IF;

    v_discount := v_room.manual_discount;
    v_grand_total := GREATEST(0.00, v_subtotal + v_delivery_fee - v_discount);

    -- Calculate member shares summary
    SELECT COALESCE(jsonb_object_agg(
        sub.added_by::text,
        sub.member_sum
    ), '{}'::jsonb)
    INTO v_shares
    FROM (
        SELECT ci.added_by, SUM(ROUND(ci.price * ci.quantity, 2)) as member_sum
        FROM public.cart_items ci
        WHERE ci.room_id = p_room_id AND ci.status = 'approved' AND ci.is_deleted = false
        GROUP BY ci.added_by
    ) sub;

    -- Insert snapshot
    INSERT INTO public.room_cart_snapshots (
        room_id,
        snapshot_title,
        finalized_by,
        subtotal,
        delivery_fee,
        discount,
        grand_total,
        items_count,
        approved_items,
        member_shares,
        status
    ) VALUES (
        p_room_id,
        p_title,
        v_user_id,
        v_subtotal,
        v_delivery_fee,
        v_discount,
        v_grand_total,
        v_items_count,
        v_approved_items,
        v_shares,
        'completed'
    )
    RETURNING id INTO v_snapshot_id;

    -- Update room lifecycle and lock cart
    UPDATE public.rooms
    SET cart_lifecycle_status = 'completed',
        lock_cart_editing = true,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_room_id;

    SELECT COALESCE(full_name, 'Admin') INTO v_user_name FROM public.profiles WHERE id = v_user_id;

    INSERT INTO public.room_audit_logs (
        room_id, actor_id, actor_name, action_type, target_type, target_id, target_name, updated_value
    ) VALUES (
        p_room_id, v_user_id, v_user_name, 'cart_session_finalized', 'room', p_room_id::text, v_room.name,
        jsonb_build_object(
            'snapshot_id', v_snapshot_id,
            'items_count', v_items_count,
            'grand_total', v_grand_total
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'snapshot_id', v_snapshot_id,
        'items_count', v_items_count,
        'subtotal', v_subtotal,
        'delivery_fee', v_delivery_fee,
        'discount', v_discount,
        'grand_total', v_grand_total
    );
END;
$$;
