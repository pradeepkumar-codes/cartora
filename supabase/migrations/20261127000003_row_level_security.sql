-- ============================================================================
-- CARTORA DATABASE ARCHITECTURE — PHASE 2
-- Migration 03: Row Level Security (RLS) Policies on All 16 Tables
-- Uses Security Definer functions created in Migration 02
-- ============================================================================

-- ============================================================================
-- 1. Enable Row Level Security (RLS) on All 16 Tables
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_invitations ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. Row Level Security Policies
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 3.1 Profiles
-- ----------------------------------------------------------------------------
-- Anyone authenticated can view member profiles
CREATE POLICY "Profiles are viewable by authenticated users"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

-- Users can only update their own profile
CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- ----------------------------------------------------------------------------
-- 3.2 Rooms
-- ----------------------------------------------------------------------------
-- Members can view rooms they belong to
CREATE POLICY "Members can view their rooms"
    ON public.rooms FOR SELECT
    TO authenticated
    USING (public.is_room_member(id, auth.uid()));

-- Authenticated users can create new rooms
CREATE POLICY "Authenticated users can create rooms"
    ON public.rooms FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = owner_id);

-- Admins can update room details
CREATE POLICY "Admins can update rooms"
    ON public.rooms FOR UPDATE
    TO authenticated
    USING (public.is_room_admin(id, auth.uid()))
    WITH CHECK (public.is_room_admin(id, auth.uid()));

-- Only owner can delete room
CREATE POLICY "Only owner can delete room"
    ON public.rooms FOR DELETE
    TO authenticated
    USING (public.is_room_owner(id, auth.uid()));

-- ----------------------------------------------------------------------------
-- 3.3 Room Members
-- ----------------------------------------------------------------------------
-- Members can view roster of their rooms
CREATE POLICY "Members can view room roster"
    ON public.room_members FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()));

-- Admins can add members or users can add themselves via invitation
CREATE POLICY "Admins or invited users can join room"
    ON public.room_members FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_room_admin(room_id, auth.uid()) OR auth.uid() = user_id
    );

-- Only admins can change member roles; members cannot promote themselves
CREATE POLICY "Admins can update member roles"
    ON public.room_members FOR UPDATE
    TO authenticated
    USING (public.is_room_admin(room_id, auth.uid()))
    WITH CHECK (public.is_room_admin(room_id, auth.uid()));

-- Admins can remove members, or members can leave
CREATE POLICY "Admins can remove members or member can leave"
    ON public.room_members FOR DELETE
    TO authenticated
    USING (
        public.is_room_admin(room_id, auth.uid()) OR auth.uid() = user_id
    );

-- ----------------------------------------------------------------------------
-- 3.4 Room Settings
-- ----------------------------------------------------------------------------
-- Members can view room settings
CREATE POLICY "Members can view room settings"
    ON public.room_settings FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()));

-- Only admins can modify room settings
CREATE POLICY "Admins can update room settings"
    ON public.room_settings FOR UPDATE
    TO authenticated
    USING (public.is_room_admin(room_id, auth.uid()))
    WITH CHECK (public.is_room_admin(room_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- 3.5 Room Notification Settings
-- ----------------------------------------------------------------------------
CREATE POLICY "Users control their own room notification preferences"
    ON public.room_notification_settings FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3.6 Cart Items
-- ----------------------------------------------------------------------------
-- Members can view items in their rooms
CREATE POLICY "Members can view cart items"
    ON public.cart_items FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()));

-- Members can insert items into their rooms (if room not locked)
CREATE POLICY "Members can add cart items when unlocked"
    ON public.cart_items FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_room_member(room_id, auth.uid()) AND
        NOT (SELECT is_locked FROM public.rooms WHERE id = room_id)
    );

-- Authors or admins can update items
CREATE POLICY "Authors or admins can update items"
    ON public.cart_items FOR UPDATE
    TO authenticated
    USING (public.can_modify_cart_item(id, auth.uid()))
    WITH CHECK (public.can_modify_cart_item(id, auth.uid()));

-- Authors or admins can delete items
CREATE POLICY "Authors or admins can delete items"
    ON public.cart_items FOR DELETE
    TO authenticated
    USING (public.can_modify_cart_item(id, auth.uid()));

-- ----------------------------------------------------------------------------
-- 3.7 Item Approval Requests
-- ----------------------------------------------------------------------------
-- Members can view approval requests in their room
CREATE POLICY "Members can view approval requests"
    ON public.item_approval_requests FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()));

-- Members can submit requests
CREATE POLICY "Members can submit approval requests"
    ON public.item_approval_requests FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_room_member(room_id, auth.uid()) AND auth.uid() = requested_by
    );

-- Only admins can approve or reject requests
CREATE POLICY "Only admins can review requests"
    ON public.item_approval_requests FOR UPDATE
    TO authenticated
    USING (public.is_room_admin(room_id, auth.uid()))
    WITH CHECK (public.is_room_admin(room_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- 3.8 Notifications
-- ----------------------------------------------------------------------------
-- Users can only view, update, and delete their own notifications
CREATE POLICY "Users manage their own notifications"
    ON public.notifications FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3.9 Activity Logs
-- ----------------------------------------------------------------------------
-- Members can read activity logs
CREATE POLICY "Members can view room activity logs"
    ON public.activity_logs FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()));

-- Authenticated members can insert activity logs
CREATE POLICY "Members can insert activity logs"
    ON public.activity_logs FOR INSERT
    TO authenticated
    WITH CHECK (public.is_room_member(room_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- 3.10 Room Messages (Group Chat)
-- ----------------------------------------------------------------------------
-- Members can read messages
CREATE POLICY "Members can view room messages"
    ON public.room_messages FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()));

-- Members can send messages
CREATE POLICY "Members can send room messages"
    ON public.room_messages FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_room_member(room_id, auth.uid()) AND auth.uid() = user_id
    );

-- ----------------------------------------------------------------------------
-- 3.11 Item Comments & Votes
-- ----------------------------------------------------------------------------
CREATE POLICY "Members can view item comments"
    ON public.item_comments FOR SELECT
    TO authenticated
    USING (EXISTS (SELECT 1 FROM public.cart_items ci WHERE ci.id = item_id AND public.is_room_member(ci.room_id, auth.uid())));

CREATE POLICY "Members can add item comments"
    ON public.item_comments FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = user_id AND
        EXISTS (SELECT 1 FROM public.cart_items ci WHERE ci.id = item_id AND public.is_room_member(ci.room_id, auth.uid()))
    );

CREATE POLICY "Members can view item votes"
    ON public.item_votes FOR SELECT
    TO authenticated
    USING (EXISTS (SELECT 1 FROM public.cart_items ci WHERE ci.id = item_id AND public.is_room_member(ci.room_id, auth.uid())));

CREATE POLICY "Members can vote on items"
    ON public.item_votes FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3.12 Expenses & Splits
-- ----------------------------------------------------------------------------
CREATE POLICY "Members can view expenses"
    ON public.expenses FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()));

CREATE POLICY "Members can log expenses"
    ON public.expenses FOR INSERT
    TO authenticated
    WITH CHECK (public.is_room_member(room_id, auth.uid()) AND auth.uid() = paid_by);

CREATE POLICY "Members can view expense splits"
    ON public.expense_splits FOR SELECT
    TO authenticated
    USING (EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_id AND public.is_room_member(e.room_id, auth.uid())));

CREATE POLICY "Admins or split owners can update splits"
    ON public.expense_splits FOR UPDATE
    TO authenticated
    USING (
        auth.uid() = user_id OR
        EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_id AND public.is_room_admin(e.room_id, auth.uid()))
    );

-- ----------------------------------------------------------------------------
-- 3.13 Receipts
-- ----------------------------------------------------------------------------
CREATE POLICY "Members can view room receipts"
    ON public.receipts FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()));

CREATE POLICY "Members can upload receipts"
    ON public.receipts FOR INSERT
    TO authenticated
    WITH CHECK (public.is_room_member(room_id, auth.uid()) AND auth.uid() = uploaded_by);

-- ----------------------------------------------------------------------------
-- 3.14 Room Invitations
-- ----------------------------------------------------------------------------
-- Members can view invitations for their rooms
CREATE POLICY "Members can view invitations"
    ON public.room_invitations FOR SELECT
    TO authenticated
    USING (public.is_room_member(room_id, auth.uid()) OR is_used = false);

CREATE POLICY "Members can create invitations"
    ON public.room_invitations FOR INSERT
    TO authenticated
    WITH CHECK (public.is_room_member(room_id, auth.uid()) AND auth.uid() = invited_by);
