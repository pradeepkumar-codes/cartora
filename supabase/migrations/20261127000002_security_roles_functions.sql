-- ==============================================================================
-- CARTORA DATABASE MIGRATION 02: SECURITY ROLES, FUNCTIONS & TRIGGERS
-- Phase 2: Authentication & Database Foundation
-- Role Verification, Ownership Transfers, Profile Auto-Creation, Room Bootstrap
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. HELPER: Check if a user is an active member of a room
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_room_member(check_room_id UUID, check_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.room_members
        WHERE room_id = check_room_id AND user_id = check_user_id
    );
$$;

-- ------------------------------------------------------------------------------
-- 2. HELPER: Check if a user is an Admin (owner or co-admin) of a room
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_room_admin(check_room_id UUID, check_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.room_members
        WHERE room_id = check_room_id 
          AND user_id = check_user_id 
          AND role IN ('owner', 'co-admin')
    );
$$;

-- ------------------------------------------------------------------------------
-- 3. HELPER: Check if a user is the primary Owner of a room
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_room_owner(check_room_id UUID, check_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.rooms
        WHERE id = check_room_id AND owner_id = check_user_id
    );
$$;

-- ------------------------------------------------------------------------------
-- 4. HELPER: Get a user's role in a room
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_user_room_role(check_room_id UUID, check_user_id UUID)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT role FROM public.room_members
    WHERE room_id = check_room_id AND user_id = check_user_id
    LIMIT 1;
$$;

-- ------------------------------------------------------------------------------
-- 5. HELPER: Can a user modify or remove a cart item?
-- Checks item author, room settings, or admin privilege
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_modify_cart_item(check_item_id UUID, check_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
    item_rec RECORD;
    is_admin BOOLEAN;
    allow_edit BOOLEAN;
BEGIN
    SELECT room_id, added_by INTO item_rec FROM public.cart_items WHERE id = check_item_id;
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- Admins can always modify
    IF public.is_room_admin(item_rec.room_id, check_user_id) THEN
        RETURN TRUE;
    END IF;

    -- If user is the item author, check room settings
    IF item_rec.added_by = check_user_id THEN
        SELECT allow_member_edit_own INTO allow_edit FROM public.room_settings WHERE room_id = item_rec.room_id;
        RETURN COALESCE(allow_edit, TRUE);
    END IF;

    RETURN FALSE;
END;
$$;

-- ------------------------------------------------------------------------------
-- 6. TRIGGER: Automatically create public.profiles record when auth.users is created
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    raw_name TEXT;
    computed_name TEXT;
    computed_initials VARCHAR(4);
    is_anon BOOLEAN;
BEGIN
    is_anon := COALESCE((NEW.raw_app_meta_data->>'provider' = 'anonymous'), FALSE);
    raw_name := COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', '');
    
    IF trim(raw_name) = '' THEN
        IF is_anon THEN
            computed_name := 'Guest Shopper';
            computed_initials := 'GS';
        ELSE
            computed_name := split_part(COALESCE(NEW.email, 'User'), '@', 1);
            computed_initials := UPPER(SUBSTRING(computed_name, 1, 2));
        END IF;
    ELSE
        computed_name := trim(raw_name);
        computed_initials := UPPER(SUBSTRING(computed_name, 1, 1));
        IF POSITION(' ' IN computed_name) > 0 THEN
            computed_initials := UPPER(SUBSTRING(computed_name, 1, 1) || SUBSTRING(split_part(computed_name, ' ', 2), 1, 1));
        END IF;
    END IF;

    INSERT INTO public.profiles (
        id,
        full_name,
        email,
        avatar_initials,
        preferred_currency,
        theme_preference,
        is_guest
    ) VALUES (
        NEW.id,
        computed_name,
        COALESCE(NEW.email, NEW.id::text || '@guest.cartora.local'),
        computed_initials,
        COALESCE(NEW.raw_user_meta_data->>'preferred_currency', 'INR'),
        COALESCE(NEW.raw_user_meta_data->>'theme_preference', 'light'),
        is_anon
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        updated_at = NOW();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 7. TRIGGER: Automatically bootstrap room_members and room_settings on room creation
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_room_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- 1. Add owner to room_members as 'owner'
    INSERT INTO public.room_members (
        room_id,
        user_id,
        role
    ) VALUES (
        NEW.id,
        NEW.owner_id,
        'owner'
    ) ON CONFLICT (room_id, user_id) DO NOTHING;

    -- 2. Create default room_settings
    INSERT INTO public.room_settings (
        room_id,
        allow_member_edit_own,
        allow_member_delete_own,
        allow_item_comments,
        allow_product_voting,
        require_join_approval,
        allow_member_invites
    ) VALUES (
        NEW.id,
        TRUE,
        TRUE,
        TRUE,
        TRUE,
        FALSE,
        TRUE
    ) ON CONFLICT (room_id) DO NOTHING;

    -- 3. Create default owner notification settings
    INSERT INTO public.room_notification_settings (
        room_id,
        user_id,
        master_toggle,
        notify_item_added,
        notify_item_edited,
        notify_item_removed,
        notify_member_joined,
        notify_member_left,
        notify_approval_requested,
        notify_budget_exceeded,
        notify_deadline_approaching
    ) VALUES (
        NEW.id,
        NEW.owner_id,
        TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE
    ) ON CONFLICT (room_id, user_id) DO NOTHING;

    -- 4. Log initial activity
    INSERT INTO public.activity_logs (
        room_id,
        actor_id,
        user_id,
        action,
        action_type,
        target_name,
        details
    ) VALUES (
        NEW.id,
        NEW.owner_id,
        NEW.owner_id,
        'room_created',
        'room_created',
        NEW.name,
        jsonb_build_object('code', NEW.code, 'mode', NEW.mode)
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_room_created ON public.rooms;
CREATE TRIGGER on_room_created
AFTER INSERT ON public.rooms
FOR EACH ROW EXECUTE FUNCTION public.handle_new_room_created();

-- ------------------------------------------------------------------------------
-- 8. SECURE FUNCTION: Transfer Room Ownership
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.transfer_room_ownership(p_room_id UUID, p_new_owner_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    current_caller_id UUID;
BEGIN
    current_caller_id := auth.uid();
    
    -- Verify caller is the room owner
    IF NOT public.is_room_owner(p_room_id, current_caller_id) THEN
        RAISE EXCEPTION 'Unauthorized: Only the current room owner can transfer room ownership.';
    END IF;

    -- Verify target user is already a member of the room
    IF NOT public.is_room_member(p_room_id, p_new_owner_id) THEN
        RAISE EXCEPTION 'Target user must already be an active member of this room.';
    END IF;

    -- Update rooms table owner_id
    UPDATE public.rooms SET owner_id = p_new_owner_id WHERE id = p_room_id;

    -- Demote old owner to co-admin
    UPDATE public.room_members 
    SET role = 'co-admin' 
    WHERE room_id = p_room_id AND user_id = current_caller_id;

    -- Promote new owner to owner
    UPDATE public.room_members 
    SET role = 'owner' 
    WHERE room_id = p_room_id AND user_id = p_new_owner_id;

    -- Log activity
    INSERT INTO public.activity_logs (
        room_id,
        actor_id,
        action_type,
        target_name,
        details
    ) VALUES (
        p_room_id,
        current_caller_id,
        'ownership_transferred',
        'Room Ownership',
        jsonb_build_object('from_user', current_caller_id, 'to_user', p_new_owner_id)
    );

    RETURN TRUE;
END;
$$;
