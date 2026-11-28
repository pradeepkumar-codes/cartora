-- ==============================================================================
-- CARTORA DATABASE MIGRATION 05: PHASE 3 ROOMS, INVITATIONS & MEMBERSHIP SUITE
-- Collaborative Room Creation, Secure Joining, Invites, Roles & Lifecycle
-- ==============================================================================

-- Enable pgcrypto for secure password hashing and token generation
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. SCHEMA EXTENSIONS: Rooms, Members & Invitations
-- ------------------------------------------------------------------------------

-- Rooms: add per-member spending limit and archived flag
ALTER TABLE public.rooms 
ADD COLUMN IF NOT EXISTS per_member_budget NUMERIC(12,2) DEFAULT 0.00 CHECK (per_member_budget >= 0);

-- Room Members: add membership status for approval workflow
ALTER TABLE public.room_members 
ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_room_members_status ON public.room_members(room_id, status);

-- Room Invitations: add usage caps and revocation
ALTER TABLE public.room_invitations
ADD COLUMN IF NOT EXISTS max_uses INTEGER DEFAULT NULL CHECK (max_uses IS NULL OR max_uses > 0),
ADD COLUMN IF NOT EXISTS uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
ADD COLUMN IF NOT EXISTS is_revoked BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_room_invitations_token ON public.room_invitations(invite_code);

-- ------------------------------------------------------------------------------
-- 2. UPDATED HELPER FUNCTIONS: Enforce Approved Membership in RLS
-- ------------------------------------------------------------------------------

-- Update is_room_member to require approved status
CREATE OR REPLACE FUNCTION public.is_room_member(check_room_id UUID, check_user_id UUID)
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
          AND status = 'approved'
    );
$$;

-- Helper to check if a user has a pending join request
CREATE OR REPLACE FUNCTION public.is_room_pending_member(check_room_id UUID, check_user_id UUID)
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
          AND status = 'pending'
    );
$$;

-- ------------------------------------------------------------------------------
-- 3. SECURE FUNCTION: Public Room Preview
-- Returns ONLY non-sensitive preview info (NO passwords, NO private items)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_room_preview(p_room_code TEXT)
RETURNS TABLE (
    room_id UUID,
    code VARCHAR,
    name VARCHAR,
    description TEXT,
    category VARCHAR,
    mode VARCHAR,
    status VARCHAR,
    member_limit INT,
    current_members_count BIGINT,
    has_password BOOLEAN,
    require_join_approval BOOLEAN,
    shopping_deadline DATE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        r.id AS room_id,
        r.code,
        r.name,
        r.description,
        r.category,
        r.mode,
        r.status,
        r.member_limit,
        COALESCE(COUNT(m.id) FILTER (WHERE m.status = 'approved'), 0) AS current_members_count,
        (r.password_hash IS NOT NULL AND r.password_hash <> '') AS has_password,
        COALESCE(s.require_join_approval, FALSE) AS require_join_approval,
        r.shopping_deadline
    FROM public.rooms r
    LEFT JOIN public.room_members m ON m.room_id = r.id
    LEFT JOIN public.room_settings s ON s.room_id = r.id
    WHERE UPPER(r.code) = UPPER(TRIM(p_room_code))
    GROUP BY r.id, r.code, r.name, r.description, r.category, r.mode, r.status, r.member_limit, r.password_hash, s.require_join_approval, r.shopping_deadline;
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. SECURE FUNCTION: Transactional Room Creation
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
    p_notifications JSONB DEFAULT '{}'::jsonb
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
        COALESCE(p_per_member_budget, 0),
        COALESCE(p_free_delivery, 0),
        COALESCE(p_member_limit, 10),
        p_deadline,
        v_password_hash,
        v_user_id
    )
    RETURNING id INTO v_room_id;

    -- 2. Insert Owner Member
    INSERT INTO public.room_members (
        room_id,
        user_id,
        role,
        status,
        approved_at
    ) VALUES (
        v_room_id,
        v_user_id,
        'owner',
        'approved',
        NOW()
    )
    ON CONFLICT (room_id, user_id) 
    DO UPDATE SET role = 'owner', status = 'approved';

    -- 3. Insert Room Settings
    INSERT INTO public.room_settings (
        room_id,
        allow_member_edit_own,
        allow_member_delete_own,
        allow_item_comments,
        allow_product_voting,
        require_join_approval,
        allow_member_invites
    ) VALUES (
        v_room_id,
        COALESCE((p_permissions->>'editOwnItems')::boolean, TRUE),
        COALESCE((p_permissions->>'deleteOwnItems')::boolean, TRUE),
        COALESCE((p_permissions->>'allowComments')::boolean, TRUE),
        COALESCE((p_permissions->>'allowVoting')::boolean, TRUE),
        COALESCE(p_require_approval, (p_permissions->>'joinApproval')::boolean, FALSE),
        COALESCE((p_permissions->>'allowInvites')::boolean, TRUE)
    )
    ON CONFLICT (room_id) DO UPDATE SET
        allow_member_edit_own = EXCLUDED.allow_member_edit_own,
        allow_member_delete_own = EXCLUDED.allow_member_delete_own,
        allow_item_comments = EXCLUDED.allow_item_comments,
        allow_product_voting = EXCLUDED.allow_product_voting,
        require_join_approval = EXCLUDED.require_join_approval,
        allow_member_invites = EXCLUDED.allow_member_invites;

    -- 4. Insert Notification Settings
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
        notify_budget_warning,
        notify_deadline_approaching
    ) VALUES (
        v_room_id,
        v_user_id,
        COALESCE((p_notifications->>'master')::boolean, TRUE),
        COALESCE((p_notifications->>'itemAdded')::boolean, TRUE),
        COALESCE((p_notifications->>'itemEdited')::boolean, TRUE),
        COALESCE((p_notifications->>'itemRemoved')::boolean, TRUE),
        COALESCE((p_notifications->>'memberJoined')::boolean, TRUE),
        COALESCE((p_notifications->>'memberLeft')::boolean, FALSE),
        COALESCE((p_notifications->>'approvalRequested')::boolean, TRUE),
        COALESCE((p_notifications->>'budgetExceeded')::boolean, TRUE),
        COALESCE((p_notifications->>'deadlineApproaching')::boolean, TRUE)
    )
    ON CONFLICT (room_id, user_id) DO NOTHING;

    -- 5. Log Activity
    INSERT INTO public.activity_logs (
        room_id,
        actor_id,
        action_type,
        target_name,
        details
    ) VALUES (
        v_room_id,
        v_user_id,
        'room_created',
        TRIM(p_name),
        jsonb_build_object(
            'code', v_room_code,
            'mode', p_mode,
            'category', p_category,
            'budget', p_budget,
            'require_approval', p_require_approval
        )
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'room_id', v_room_id,
        'code', v_room_code,
        'name', TRIM(p_name),
        'mode', p_mode
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. SECURE FUNCTION: Join Room (Code or Password)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.join_room_secure(
    p_room_code TEXT,
    p_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_room RECORD;
    v_settings RECORD;
    v_existing_member RECORD;
    v_approved_count BIGINT;
    v_is_pending BOOLEAN;
    v_user_name TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller must be an authenticated user.';
    END IF;

    -- Fetch room
    SELECT * INTO v_room FROM public.rooms WHERE UPPER(code) = UPPER(TRIM(p_room_code));
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Room code not found.');
    END IF;

    -- Check if room is archived
    IF v_room.status = 'archived' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This room has been archived and is not accepting new members.');
    END IF;

    -- Check password if room has password
    IF v_room.password_hash IS NOT NULL AND v_room.password_hash <> '' THEN
        IF p_password IS NULL OR TRIM(p_password) = '' THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Room is password protected. Password is required.', 'requires_password', TRUE);
        END IF;
        IF crypt(TRIM(p_password), v_room.password_hash) <> v_room.password_hash THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Incorrect room password. Please try again.');
        END IF;
    END IF;

    -- Check if already member
    SELECT * INTO v_existing_member FROM public.room_members WHERE room_id = v_room.id AND user_id = v_user_id;
    IF FOUND THEN
        IF v_existing_member.status = 'approved' THEN
            RETURN jsonb_build_object('success', TRUE, 'status', 'approved', 'already_member', TRUE, 'code', v_room.code, 'room_id', v_room.id);
        ELSIF v_existing_member.status = 'pending' THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Your membership request is currently awaiting admin approval.', 'status', 'pending');
        END IF;
    END IF;

    -- Check member limit
    SELECT COUNT(*) INTO v_approved_count FROM public.room_members WHERE room_id = v_room.id AND status = 'approved';
    IF v_approved_count >= v_room.member_limit THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Room has reached its maximum capacity (' || v_room.member_limit || ' members).');
    END IF;

    -- Check if room requires joining approval
    SELECT * INTO v_settings FROM public.room_settings WHERE room_id = v_room.id;
    v_is_pending := COALESCE(v_settings.require_join_approval, FALSE);

    -- Fetch user display name
    SELECT full_name INTO v_user_name FROM public.profiles WHERE id = v_user_id;
    v_user_name := COALESCE(v_user_name, 'New Member');

    IF v_is_pending THEN
        -- Insert pending request
        INSERT INTO public.room_members (
            room_id, user_id, role, status, requested_at
        ) VALUES (
            v_room.id, v_user_id, 'member', 'pending', NOW()
        )
        ON CONFLICT (room_id, user_id) 
        DO UPDATE SET status = 'pending', requested_at = NOW();

        -- Log activity
        INSERT INTO public.activity_logs (
            room_id, actor_id, action_type, target_name, details
        ) VALUES (
            v_room.id, v_user_id, 'join_requested', v_user_name, jsonb_build_object('user_id', v_user_id)
        );

        -- Notify room admins
        INSERT INTO public.notifications (
            user_id, room_id, title, message, type, action_url
        )
        SELECT 
            m.user_id, v_room.id, 'New Join Request', 
            v_user_name || ' requested to join ' || v_room.name, 'approval',
            'room.html?code=' || v_room.code || '#members'
        FROM public.room_members m
        WHERE m.room_id = v_room.id AND m.role IN ('owner', 'co-admin') AND m.status = 'approved';

        RETURN jsonb_build_object(
            'success', TRUE,
            'status', 'pending',
            'requires_approval', TRUE,
            'code', v_room.code,
            'room_id', v_room.id,
            'message', 'Your request to join has been submitted to the room administrator.'
        );
    ELSE
        -- Direct approval
        INSERT INTO public.room_members (
            room_id, user_id, role, status, approved_at
        ) VALUES (
            v_room.id, v_user_id, 'member', 'approved', NOW()
        )
        ON CONFLICT (room_id, user_id) 
        DO UPDATE SET status = 'approved', approved_at = NOW();

        -- Log activity
        INSERT INTO public.activity_logs (
            room_id, actor_id, action_type, target_name, details
        ) VALUES (
            v_room.id, v_user_id, 'member_joined', v_user_name, jsonb_build_object('user_id', v_user_id)
        );

        -- Notify room members
        INSERT INTO public.notifications (
            user_id, room_id, title, message, type, action_url
        )
        SELECT 
            m.user_id, v_room.id, 'New Member Joined', 
            v_user_name || ' has joined ' || v_room.name, 'member',
            'room.html?code=' || v_room.code || '#members'
        FROM public.room_members m
        WHERE m.room_id = v_room.id AND m.user_id <> v_user_id AND m.status = 'approved';

        RETURN jsonb_build_object(
            'success', TRUE,
            'status', 'approved',
            'requires_approval', FALSE,
            'code', v_room.code,
            'room_id', v_room.id,
            'message', 'Welcome! You have successfully joined the room.'
        );
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 6. SECURE FUNCTION: Respond to Join Request (Approve/Reject)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.respond_to_join_request(
    p_room_id UUID,
    p_target_user_id UUID,
    p_approve BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID;
    v_is_admin BOOLEAN;
    v_target_name TEXT;
    v_room_name TEXT;
    v_room_code TEXT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized.';
    END IF;

    -- Verify caller is room admin
    v_is_admin := public.is_room_admin(p_room_id, v_caller_id);
    IF NOT v_is_admin THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized: Only room administrators can review joining requests.');
    END IF;

    SELECT name, code INTO v_room_name, v_room_code FROM public.rooms WHERE id = p_room_id;
    SELECT full_name INTO v_target_name FROM public.profiles WHERE id = p_target_user_id;
    v_target_name := COALESCE(v_target_name, 'Member');

    IF p_approve THEN
        UPDATE public.room_members
        SET status = 'approved', approved_at = NOW(), approved_by = v_caller_id
        WHERE room_id = p_room_id AND user_id = p_target_user_id;

        -- Log activity
        INSERT INTO public.activity_logs (
            room_id, actor_id, action_type, target_name, details
        ) VALUES (
            p_room_id, v_caller_id, 'join_approved', v_target_name, jsonb_build_object('target_user', p_target_user_id)
        );

        -- Notify user
        INSERT INTO public.notifications (
            user_id, room_id, title, message, type, action_url
        ) VALUES (
            p_target_user_id, p_room_id, 'Request Approved!',
            'Your request to join ' || v_room_name || ' was approved. You can now access the shared cart.',
            'approval', 'room.html?code=' || v_room_code
        );

        RETURN jsonb_build_object('success', TRUE, 'action', 'approved', 'message', v_target_name || ' was approved.');
    ELSE
        DELETE FROM public.room_members
        WHERE room_id = p_room_id AND user_id = p_target_user_id;

        -- Log activity
        INSERT INTO public.activity_logs (
            room_id, actor_id, action_type, target_name, details
        ) VALUES (
            p_room_id, v_caller_id, 'join_rejected', v_target_name, jsonb_build_object('target_user', p_target_user_id)
        );

        -- Notify user
        INSERT INTO public.notifications (
            user_id, room_id, title, message, type, action_url
        ) VALUES (
            p_target_user_id, p_room_id, 'Request Update',
            'Your request to join ' || v_room_name || ' was declined.',
            'system', 'dashboard.html'
        );

        RETURN jsonb_build_object('success', TRUE, 'action', 'rejected', 'message', v_target_name || ' was declined.');
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 7. SECURE FUNCTION: Create & Manage Room Invitations
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_room_invitation(
    p_room_id UUID,
    p_expires_hours INT DEFAULT 168, -- 7 days default
    p_max_uses INT DEFAULT NULL,
    p_recipient_email TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID;
    v_settings RECORD;
    v_is_admin BOOLEAN;
    v_token TEXT;
    v_invitation_id UUID;
    v_expires_at TIMESTAMPTZ;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized.';
    END IF;

    -- Check invite permissions
    v_is_admin := public.is_room_admin(p_room_id, v_caller_id);
    SELECT * INTO v_settings FROM public.room_settings WHERE room_id = p_room_id;

    IF NOT v_is_admin AND NOT COALESCE(v_settings.allow_member_invites, TRUE) THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Room settings do not permit members to generate invitation links.');
    END IF;

    -- Generate secure cryptographic token
    v_token := encode(gen_random_bytes(16), 'hex');
    v_expires_at := NOW() + (COALESCE(p_expires_hours, 168) || ' hours')::interval;

    INSERT INTO public.room_invitations (
        room_id,
        inviter_id,
        invite_code,
        recipient_email,
        status,
        max_uses,
        uses_count,
        is_revoked,
        expires_at
    ) VALUES (
        p_room_id,
        v_caller_id,
        v_token,
        NULLIF(TRIM(COALESCE(p_recipient_email, '')), ''),
        'pending',
        p_max_uses,
        0,
        FALSE,
        v_expires_at
    )
    RETURNING id INTO v_invitation_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'invitation_id', v_invitation_id,
        'invite_token', v_token,
        'expires_at', v_expires_at,
        'max_uses', p_max_uses
    );
END;
$$;

-- Join via invitation token
CREATE OR REPLACE FUNCTION public.join_via_invitation(
    p_invite_token TEXT,
    p_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_invite RECORD;
    v_room RECORD;
    v_join_result JSONB;
BEGIN
    SELECT * INTO v_invite 
    FROM public.room_invitations 
    WHERE invite_code = TRIM(p_invite_token);

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid invitation link.');
    END IF;

    IF v_invite.is_revoked THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This invitation link has been revoked by a room administrator.');
    END IF;

    IF v_invite.expires_at < NOW() THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This invitation link has expired.');
    END IF;

    IF v_invite.max_uses IS NOT NULL AND v_invite.uses_count >= v_invite.max_uses THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This invitation link has reached its maximum usage limit.');
    END IF;

    SELECT code INTO v_room FROM public.rooms WHERE id = v_invite.room_id;

    -- Execute secure join
    v_join_result := public.join_room_secure(v_room.code, p_password);

    -- If successfully joined or requested, increment usage count
    IF (v_join_result->>'success')::boolean THEN
        UPDATE public.room_invitations 
        SET uses_count = uses_count + 1 
        WHERE id = v_invite.id;
    END IF;

    RETURN v_join_result;
END;
$$;

-- Revoke invitation
CREATE OR REPLACE FUNCTION public.revoke_room_invitation(p_invitation_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID;
    v_invite RECORD;
BEGIN
    v_caller_id := auth.uid();
    SELECT * INTO v_invite FROM public.room_invitations WHERE id = p_invitation_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Invitation not found.');
    END IF;

    IF NOT public.is_room_admin(v_invite.room_id, v_caller_id) AND v_invite.inviter_id <> v_caller_id THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized to revoke this invitation.');
    END IF;

    UPDATE public.room_invitations 
    SET is_revoked = TRUE, status = 'revoked' 
    WHERE id = p_invitation_id;

    RETURN jsonb_build_object('success', TRUE, 'message', 'Invitation revoked successfully.');
END;
$$;

-- ------------------------------------------------------------------------------
-- 8. SECURE FUNCTION: Room Membership Role Management (Promote, Demote, Remove, Leave)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.manage_room_member(
    p_room_id UUID,
    p_target_user_id UUID,
    p_action TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID;
    v_is_owner BOOLEAN;
    v_is_admin BOOLEAN;
    v_target_role TEXT;
    v_target_name TEXT;
    v_room_name TEXT;
    v_other_members_count INT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized.';
    END IF;

    v_is_owner := public.is_room_owner(p_room_id, v_caller_id);
    v_is_admin := public.is_room_admin(p_room_id, v_caller_id);
    v_target_role := public.get_user_room_role(p_room_id, p_target_user_id);

    SELECT name INTO v_room_name FROM public.rooms WHERE id = p_room_id;
    SELECT full_name INTO v_target_name FROM public.profiles WHERE id = p_target_user_id;
    v_target_name := COALESCE(v_target_name, 'Member');

    IF p_action = 'promote_co_admin' THEN
        IF NOT v_is_owner THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Only the primary room owner can promote members to co-admin.');
        END IF;
        UPDATE public.room_members SET role = 'co-admin' WHERE room_id = p_room_id AND user_id = p_target_user_id;
        
        INSERT INTO public.activity_logs (room_id, actor_id, action_type, target_name, details)
        VALUES (p_room_id, v_caller_id, 'role_changed', v_target_name, jsonb_build_object('new_role', 'co-admin'));

        RETURN jsonb_build_object('success', TRUE, 'message', v_target_name || ' was promoted to Co-Admin.');

    ELSIF p_action = 'demote_member' THEN
        IF NOT v_is_owner THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Only the primary room owner can demote co-admins.');
        END IF;
        UPDATE public.room_members SET role = 'member' WHERE room_id = p_room_id AND user_id = p_target_user_id;

        INSERT INTO public.activity_logs (room_id, actor_id, action_type, target_name, details)
        VALUES (p_room_id, v_caller_id, 'role_changed', v_target_name, jsonb_build_object('new_role', 'member'));

        RETURN jsonb_build_object('success', TRUE, 'message', v_target_name || ' was demoted to standard member.');

    ELSIF p_action = 'remove_member' THEN
        IF NOT v_is_admin THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Only room administrators can remove members.');
        END IF;
        IF v_target_role = 'owner' THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'The room owner cannot be removed. Ownership must be transferred first.');
        END IF;

        DELETE FROM public.room_members WHERE room_id = p_room_id AND user_id = p_target_user_id;

        INSERT INTO public.activity_logs (room_id, actor_id, action_type, target_name, details)
        VALUES (p_room_id, v_caller_id, 'member_removed', v_target_name, jsonb_build_object('removed_by', v_caller_id));

        RETURN jsonb_build_object('success', TRUE, 'message', v_target_name || ' was removed from the room.');

    ELSIF p_action = 'leave_room' THEN
        IF v_target_user_id <> v_caller_id THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'You can only remove yourself when leaving a room.');
        END IF;

        IF v_is_owner THEN
            SELECT COUNT(*) INTO v_other_members_count 
            FROM public.room_members 
            WHERE room_id = p_room_id AND user_id <> v_caller_id AND status = 'approved';

            IF v_other_members_count > 0 THEN
                RETURN jsonb_build_object('success', FALSE, 'error', 'As the room owner, you must transfer room ownership before leaving because other members exist.');
            END IF;
        END IF;

        DELETE FROM public.room_members WHERE room_id = p_room_id AND user_id = v_caller_id;

        INSERT INTO public.activity_logs (room_id, actor_id, action_type, target_name, details)
        VALUES (p_room_id, v_caller_id, 'member_left', v_target_name, '{}'::jsonb);

        RETURN jsonb_build_object('success', TRUE, 'message', 'You have left ' || v_room_name || '.');

    ELSE
        RETURN jsonb_build_object('success', FALSE, 'error', 'Unknown action.');
    END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 9. SECURE FUNCTION: Room Lifecycle (Archive, Restore, Lock, Delete)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_room_lifecycle(
    p_room_id UUID,
    p_new_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID;
    v_is_owner BOOLEAN;
    v_is_admin BOOLEAN;
    v_room_name TEXT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized.';
    END IF;

    v_is_owner := public.is_room_owner(p_room_id, v_caller_id);
    v_is_admin := public.is_room_admin(p_room_id, v_caller_id);

    SELECT name INTO v_room_name FROM public.rooms WHERE id = p_room_id;

    IF p_new_status = 'delete' THEN
        IF NOT v_is_owner THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Only the primary room owner can permanently delete a room.');
        END IF;
        DELETE FROM public.rooms WHERE id = p_room_id;
        RETURN jsonb_build_object('success', TRUE, 'message', 'Room permanently deleted.');
    END IF;

    IF NOT v_is_admin THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Only room administrators can modify room lifecycle status.');
    END IF;

    IF p_new_status IN ('active', 'locked', 'completed', 'archived') THEN
        UPDATE public.rooms 
        SET status = p_new_status, is_locked = (p_new_status = 'locked'), updated_at = NOW() 
        WHERE id = p_room_id;

        INSERT INTO public.activity_logs (room_id, actor_id, action_type, target_name, details)
        VALUES (p_room_id, v_caller_id, 'status_changed', v_room_name, jsonb_build_object('status', p_new_status));

        RETURN jsonb_build_object('success', TRUE, 'status', p_new_status, 'message', 'Room status updated to ' || p_new_status);
    END IF;

    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid status.');
END;
$$;
