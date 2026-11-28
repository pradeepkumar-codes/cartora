-- ==============================================================================
-- CARTORA DATABASE MIGRATION 06: ROOM BUDGET MANAGEMENT SUITE
-- Flexible & Strict Budget Modes, Per-Member Spending Limits, and Backend Enforcement
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SCHEMA EXTENSIONS: Budget Modes & Controls on Rooms Table
-- ------------------------------------------------------------------------------

-- Add budget_mode ('flexible' | 'strict') and budget_enabled flag to rooms
ALTER TABLE public.rooms 
ADD COLUMN IF NOT EXISTS budget_mode VARCHAR(20) NOT NULL DEFAULT 'flexible' CHECK (budget_mode IN ('flexible', 'strict')),
ADD COLUMN IF NOT EXISTS budget_enabled BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.rooms.budget_mode IS 'Enforcement mode: flexible (warns when exceeded) or strict (blocks approved additions exceeding budget)';
COMMENT ON COLUMN public.rooms.budget_enabled IS 'Toggle indicating whether room budget tracking is enabled';

-- ------------------------------------------------------------------------------
-- 2. BACKEND DATABASE ENFORCEMENT: Strict Budget Validation Trigger
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.check_strict_room_budget()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_room RECORD;
    v_current_approved_spent NUMERIC(12, 2) := 0.00;
    v_item_cost NUMERIC(12, 2) := 0.00;
    v_member_spent NUMERIC(12, 2) := 0.00;
BEGIN
    -- Only check when item is being added or updated to 'approved' status
    IF NEW.status = 'approved' THEN
        -- Fetch room details
        SELECT id, code, name, budget_enabled, budget_mode, budget_limit, per_member_budget, is_locked
        INTO v_room
        FROM public.rooms
        WHERE id = NEW.room_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Room not found for cart item.';
        END IF;

        -- Verify room is not locked
        IF v_room.is_locked THEN
            RAISE EXCEPTION 'Cannot add or approve items: Shared room cart is locked.';
        END IF;

        -- Calculate cost of the item being approved
        v_item_cost := (NEW.price * NEW.quantity)::numeric(12, 2);

        -- If budget is enabled and set
        IF v_room.budget_enabled AND v_room.budget_limit > 0 THEN
            -- Calculate current approved spending excluding this item (for updates)
            SELECT COALESCE(SUM(price * quantity), 0.00)
            INTO v_current_approved_spent
            FROM public.cart_items
            WHERE room_id = NEW.room_id 
              AND status = 'approved'
              AND (TG_OP = 'INSERT' OR id <> NEW.id);

            -- Strict Budget check: prevent exceeding total ceiling
            IF v_room.budget_mode = 'strict' AND (v_current_approved_spent + v_item_cost) > v_room.budget_limit THEN
                RAISE EXCEPTION 'Strict Budget Exceeded: Item cost (₹%) would exceed remaining room budget of ₹% (Total Budget: ₹%, Current Approved: ₹%).',
                    v_item_cost,
                    GREATEST(0.00, v_room.budget_limit - v_current_approved_spent),
                    v_room.budget_limit,
                    v_current_approved_spent;
            END IF;

            -- Per-Member Spending Limit check (if configured > 0)
            IF v_room.per_member_budget > 0 AND v_room.budget_mode = 'strict' THEN
                SELECT COALESCE(SUM(price * quantity), 0.00)
                INTO v_member_spent
                FROM public.cart_items
                WHERE room_id = NEW.room_id 
                  AND added_by = NEW.added_by
                  AND status = 'approved'
                  AND (TG_OP = 'INSERT' OR id <> NEW.id);

                IF (v_member_spent + v_item_cost) > v_room.per_member_budget THEN
                    RAISE EXCEPTION 'Member Spending Limit Exceeded: Item cost (₹%) exceeds your personal spending limit of ₹% (Your Approved Spend: ₹%).',
                        v_item_cost,
                        v_room.per_member_budget,
                        v_member_spent;
                END IF;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- Create Trigger on public.cart_items for INSERT and UPDATE of status/price/quantity
DROP TRIGGER IF EXISTS trg_check_strict_room_budget ON public.cart_items;
CREATE TRIGGER trg_check_strict_room_budget
BEFORE INSERT OR UPDATE OF status, price, quantity
ON public.cart_items
FOR EACH ROW
EXECUTE FUNCTION public.check_strict_room_budget();

-- ------------------------------------------------------------------------------
-- 3. UPDATED ROOM CREATION TRANSACTIONAL FUNCTION
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_room_transactional(
    p_name TEXT,
    p_description TEXT,
    p_category TEXT,
    p_mode TEXT,
    p_budget NUMERIC DEFAULT 0,
    p_per_member_budget NUMERIC DEFAULT 0,
    p_free_delivery NUMERIC DEFAULT 0,
    p_member_limit INT DEFAULT 10,
    p_deadline DATE DEFAULT NULL,
    p_password TEXT DEFAULT NULL,
    p_require_approval BOOLEAN DEFAULT FALSE,
    p_permissions JSONB DEFAULT '{}'::jsonb,
    p_notifications JSONB DEFAULT '{}'::jsonb,
    p_budget_mode TEXT DEFAULT 'flexible',
    p_budget_enabled BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_room_id UUID;
    v_room_code TEXT;
    v_password_hash TEXT := NULL;
    v_code_exists BOOLEAN := TRUE;
    v_attempts INT := 0;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller must be an authenticated user.';
    END IF;

    IF TRIM(p_name) = '' THEN
        RAISE EXCEPTION 'Validation Error: Room name is required.';
    END IF;

    -- Generate unique collision-resistant code: CART-XXXX
    WHILE v_code_exists AND v_attempts < 10 LOOP
        v_room_code := 'CART-' || UPPER(SUBSTRING(MD5(RANDOM()::text || CLOCK_TIMESTAMP()::text) FROM 1 FOR 4));
        SELECT EXISTS(SELECT 1 FROM public.rooms WHERE code = v_room_code) INTO v_code_exists;
        v_attempts := v_attempts + 1;
    END LOOP;

    -- Hash password if provided
    IF p_password IS NOT NULL AND TRIM(p_password) <> '' THEN
        v_password_hash := crypt(TRIM(p_password), gen_salt('bf', 8));
    END IF;

    -- 1. Insert Room
    INSERT INTO public.rooms (
        code,
        name,
        description,
        category,
        mode,
        status,
        budget_limit,
        budget_mode,
        budget_enabled,
        per_member_budget,
        free_delivery_threshold,
        member_limit,
        shopping_deadline,
        password_hash,
        owner_id
    ) VALUES (
        v_room_code,
        TRIM(p_name),
        TRIM(COALESCE(p_description, '')),
        COALESCE(NULLIF(TRIM(p_category), ''), 'Grocery Shopping'),
        CASE WHEN p_mode = 'open' THEN 'open' ELSE 'approval' END,
        'active',
        COALESCE(p_budget, 0),
        CASE WHEN p_budget_mode = 'strict' THEN 'strict' ELSE 'flexible' END,
        COALESCE(p_budget_enabled, TRUE),
        COALESCE(p_per_member_budget, 0),
        COALESCE(p_free_delivery, 0),
        COALESCE(p_member_limit, 10),
        p_deadline,
        v_password_hash,
        v_user_id
    )
    RETURNING id INTO v_room_id;

    -- 2. Add creator as Owner in room_members
    INSERT INTO public.room_members (
        room_id,
        user_id,
        role,
        status,
        approved_at,
        approved_by
    ) VALUES (
        v_room_id,
        v_user_id,
        'owner',
        'approved',
        NOW(),
        v_user_id
    );

    -- 3. Insert Room Settings
    INSERT INTO public.room_settings (
        room_id,
        allow_member_edit_own,
        allow_member_delete_own,
        allow_item_comments,
        allow_product_voting,
        require_join_approval,
        allow_member_invites,
        notify_item_added,
        notify_approval_requested,
        notify_budget_warning
    ) VALUES (
        v_room_id,
        COALESCE((p_permissions->>'editOwnItems')::boolean, TRUE),
        COALESCE((p_permissions->>'deleteOwnItems')::boolean, TRUE),
        COALESCE((p_permissions->>'allowComments')::boolean, TRUE),
        COALESCE((p_permissions->>'allowVoting')::boolean, TRUE),
        COALESCE(p_require_approval, FALSE),
        COALESCE((p_permissions->>'allowInvites')::boolean, TRUE),
        COALESCE((p_notifications->>'itemAdded')::boolean, TRUE),
        COALESCE((p_notifications->>'approvalRequested')::boolean, TRUE),
        COALESCE((p_notifications->>'budgetExceeded')::boolean, TRUE)
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'room_id', v_room_id,
        'room_code', v_room_code,
        'room_name', TRIM(p_name),
        'mode', CASE WHEN p_mode = 'open' THEN 'open' ELSE 'approval' END,
        'budget_mode', CASE WHEN p_budget_mode = 'strict' THEN 'strict' ELSE 'flexible' END,
        'budget_limit', COALESCE(p_budget, 0),
        'per_member_budget', COALESCE(p_per_member_budget, 0),
        'budget_enabled', COALESCE(p_budget_enabled, TRUE)
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. FUNCTION: Update Room Budget Settings (Admin & Owner Authorized Only)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_room_budget_settings(
    p_room_code TEXT,
    p_budget_enabled BOOLEAN,
    p_budget NUMERIC,
    p_budget_mode TEXT,
    p_per_member_budget NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_room_id UUID;
    v_user_role VARCHAR(20);
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller must be authenticated.';
    END IF;

    -- Lookup room and verify caller is owner or co-admin
    SELECT r.id, rm.role INTO v_room_id, v_user_role
    FROM public.rooms r
    LEFT JOIN public.room_members rm ON rm.room_id = r.id AND rm.user_id = v_user_id AND rm.status = 'approved'
    WHERE r.code = UPPER(TRIM(p_room_code));

    IF v_room_id IS NULL THEN
        RAISE EXCEPTION 'Room % not found.', p_room_code;
    END IF;

    IF v_user_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Forbidden: Only room owners and co-admins can modify budget settings.';
    END IF;

    -- Update room budget
    UPDATE public.rooms
    SET budget_enabled = COALESCE(p_budget_enabled, TRUE),
        budget_limit = GREATEST(0, COALESCE(p_budget, 0)),
        budget_mode = CASE WHEN p_budget_mode = 'strict' THEN 'strict' ELSE 'flexible' END,
        per_member_budget = GREATEST(0, COALESCE(p_per_member_budget, 0))
    WHERE id = v_room_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'room_code', UPPER(TRIM(p_room_code)),
        'budget_enabled', p_budget_enabled,
        'budget_limit', p_budget,
        'budget_mode', p_budget_mode,
        'per_member_budget', p_per_member_budget
    );
END;
$$;
