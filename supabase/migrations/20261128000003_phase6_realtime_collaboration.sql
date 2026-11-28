-- =============================================================================
-- CARTORA — PHASE 6: REAL-TIME COLLABORATION & SYNCHRONIZATION MIGRATION
-- Migration: 20261128000003_phase6_realtime_collaboration.sql
-- Enables PostgreSQL Logical Replication (Supabase Realtime), Full Replica Identities,
-- Concurrency Versioning, Idempotency Keys, and Realtime Access Control Policies.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enable Supabase Realtime Publication for Essential Collaborative Tables
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  -- Enable Realtime publication if not already present
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

-- Add required collaborative tables to supabase_realtime publication
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.cart_items;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_members;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_activity_logs;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_cart_snapshots;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Configure Full Replica Identity for Complete Event Payloads
-- Allows Realtime subscribers to receive prior row state during UPDATE and DELETE
-- -----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.cart_items REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.rooms REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.room_members REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.room_activity_logs REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.room_cart_snapshots REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.notifications REPLICA IDENTITY FULL;

-- -----------------------------------------------------------------------------
-- 3. Concurrency Versioning & Idempotency Key Extensions
-- -----------------------------------------------------------------------------
ALTER TABLE public.cart_items 
  ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS last_modified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_modified_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_cart_items_idempotency 
  ON public.cart_items (room_id, idempotency_key) 
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;

-- -----------------------------------------------------------------------------
-- 4. Atomic Concurrency Quantity Update RPC
-- Prevents race conditions when two members edit quantity simultaneously
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_cart_item_qty_concurrency(
  p_item_id UUID,
  p_expected_version INTEGER,
  p_new_qty INTEGER,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_item RECORD;
  v_room RECORD;
  v_delta NUMERIC(12,2);
  v_new_total NUMERIC(12,2);
  v_new_version INTEGER;
BEGIN
  -- Lock cart item row for atomic check
  SELECT * INTO v_item
  FROM public.cart_items
  WHERE id = p_item_id AND is_deleted = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cart item with ID % not found or has been deleted.', p_item_id
      USING ERRCODE = 'P0002';
  END IF;

  -- Validate expected version for optimistic concurrency control
  IF p_expected_version IS NOT NULL AND v_item.version <> p_expected_version THEN
    RETURN jsonb_build_object(
      'success', false,
      'conflict', true,
      'currentVersion', v_item.version,
      'currentQuantity', v_item.quantity,
      'message', 'Conflict: This item was modified by another member. Please refresh.'
    );
  END IF;

  -- Validate quantity range
  IF p_new_qty < 1 OR p_new_qty > 99 THEN
    RAISE EXCEPTION 'Quantity must be an integer between 1 and 99.'
      USING ERRCODE = '22003';
  END IF;

  -- If approved, validate budget impact atomically
  IF v_item.status = 'approved' THEN
    SELECT * INTO v_room
    FROM public.rooms
    WHERE id = v_item.room_id
    FOR UPDATE;

    -- Check if room is locked
    IF v_room.is_locked OR v_room.lock_cart_editing THEN
      RAISE EXCEPTION 'Room cart is locked. Quantity modifications are prohibited.'
        USING ERRCODE = '55000';
    END IF;

    v_delta := (v_item.price * p_new_qty) - (v_item.price * v_item.quantity);

    IF v_delta > 0 AND v_room.budget_mode = 'strict' AND v_room.budget_limit IS NOT NULL THEN
      IF (v_room.total_spent + v_delta) > v_room.budget_limit THEN
        RAISE EXCEPTION 'Strict Budget Exceeded: Quantity increase of ₹% exceeds remaining room ceiling.', v_delta
          USING ERRCODE = '54023';
      END IF;
    END IF;

    -- Update room spent
    UPDATE public.rooms
    SET 
      total_spent = total_spent + v_delta,
      last_synced_at = NOW(),
      version = version + 1
    WHERE id = v_room.id;
  END IF;

  v_new_version := v_item.version + 1;
  v_new_total := v_item.price * p_new_qty;

  -- Update cart item
  UPDATE public.cart_items
  SET 
    quantity = p_new_qty,
    total_price = v_new_total,
    version = v_new_version,
    last_modified_by = p_user_id,
    last_modified_at = NOW()
  WHERE id = p_item_id;

  -- Log Activity
  INSERT INTO public.room_activity_logs (
    room_id, user_id, action_type, metadata
  ) VALUES (
    v_item.room_id,
    p_user_id,
    'update_item_quantity',
    jsonb_build_object(
      'itemId', p_item_id,
      'productName', v_item.name,
      'oldQuantity', v_item.quantity,
      'newQuantity', p_new_qty,
      'newTotal', v_new_total,
      'version', v_new_version
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'itemId', p_item_id,
    'quantity', p_new_qty,
    'totalPrice', v_new_total,
    'version', v_new_version
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Atomic Member Access Revocation RPC
-- Immediately revokes room membership and invalidates realtime access
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revoke_member_access(
  p_room_id UUID,
  p_member_id UUID,
  p_admin_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_admin_role TEXT;
  v_target_role TEXT;
  v_room_code TEXT;
  v_member_name TEXT;
BEGIN
  -- Check admin permission
  SELECT role INTO v_admin_role
  FROM public.room_members
  WHERE room_id = p_room_id AND user_id = p_admin_id;

  IF v_admin_role IS NULL OR v_admin_role NOT IN ('owner', 'co-admin') THEN
    RAISE EXCEPTION 'Unauthorized: Only room owners or co-admins can revoke member access.'
      USING ERRCODE = '42501';
  END IF;

  -- Get target member role & name
  SELECT rm.role, COALESCE(p.full_name, 'Member') INTO v_target_role, v_member_name
  FROM public.room_members rm
  LEFT JOIN public.profiles p ON p.id = rm.user_id
  WHERE rm.room_id = p_room_id AND rm.user_id = p_member_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Member not found in room.');
  END IF;

  IF v_target_role = 'owner' THEN
    RAISE EXCEPTION 'Cannot revoke access of the room owner.'
      USING ERRCODE = '42501';
  END IF;

  IF v_admin_role = 'co-admin' AND v_target_role = 'co-admin' THEN
    RAISE EXCEPTION 'Co-admins cannot revoke access of other co-admins.'
      USING ERRCODE = '42501';
  END IF;

  -- Delete membership
  DELETE FROM public.room_members
  WHERE room_id = p_room_id AND user_id = p_member_id;

  -- Log Activity
  INSERT INTO public.room_activity_logs (
    room_id, user_id, action_type, metadata
  ) VALUES (
    p_room_id,
    p_admin_id,
    'member_removed',
    jsonb_build_object(
      'revokedUserId', p_member_id,
      'revokedUserName', v_member_name,
      'revokedByRole', v_admin_role
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'roomId', p_room_id,
    'revokedUserId', p_member_id,
    'message', 'Member access revoked immediately.'
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Grant Permissions to Authenticated Users
-- -----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.update_cart_item_qty_concurrency TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_member_access TO authenticated;
