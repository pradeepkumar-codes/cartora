-- ============================================================================
-- CARTORA DATABASE ARCHITECTURE — PHASE 2
-- Migration 01: Core Tables, Enums, Constraints, Indexes & Triggers
-- ============================================================================

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Enumerated Types
CREATE TYPE user_role_type AS ENUM ('owner', 'co-admin', 'member');
CREATE TYPE room_mode_type AS ENUM ('open', 'approval');
CREATE TYPE room_status_type AS ENUM ('active', 'archived', 'deleted');
CREATE TYPE item_priority_type AS ENUM ('low', 'medium', 'high', 'urgent');
CREATE TYPE item_status_type AS ENUM ('approved', 'pending', 'rejected');
CREATE TYPE approval_status_type AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE notification_category_type AS ENUM ('approval', 'budget', 'member', 'item', 'system');
CREATE TYPE currency_code_type AS ENUM ('INR', 'USD', 'EUR', 'GBP');

-- ============================================================================
-- 3. Core Tables
-- ============================================================================

-- 3.1 Profiles Table (Linked to Supabase Auth auth.users)
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    email TEXT NOT NULL UNIQUE,
    avatar_url TEXT,
    avatar_initials VARCHAR(4),
    preferred_currency currency_code_type DEFAULT 'INR' NOT NULL,
    theme_preference TEXT DEFAULT 'light' CHECK (theme_preference IN ('light', 'dark', 'system')),
    notification_preferences JSONB DEFAULT '{"master": true, "email": true, "push": true, "budget_alerts": true}'::jsonb NOT NULL,
    is_guest BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.2 Rooms Table
CREATE TABLE public.rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(12) NOT NULL UNIQUE CHECK (code ~* '^CART-[A-Z0-9]{4,6}$|^[A-Z0-9]{4,8}$'),
    name VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 3),
    description TEXT,
    category VARCHAR(50) DEFAULT 'Groceries' NOT NULL,
    mode room_mode_type DEFAULT 'approval' NOT NULL,
    status room_status_type DEFAULT 'active' NOT NULL,
    budget_limit NUMERIC(12, 2) DEFAULT 5000.00 NOT NULL CHECK (budget_limit >= 0),
    current_spent NUMERIC(12, 2) DEFAULT 0.00 NOT NULL CHECK (current_spent >= 0),
    free_delivery_threshold NUMERIC(12, 2) DEFAULT 4000.00 NOT NULL CHECK (free_delivery_threshold >= 0),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    is_locked BOOLEAN DEFAULT false NOT NULL,
    deadline TIMESTAMPTZ,
    shopping_deadline TIMESTAMPTZ,
    member_limit INTEGER DEFAULT 8 CHECK (member_limit >= 2 AND member_limit <= 100),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.3 Room Members Table
CREATE TABLE public.room_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role user_role_type DEFAULT 'member' NOT NULL,
    joined_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(room_id, user_id)
);

-- 3.4 Room Settings Table
CREATE TABLE public.room_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL UNIQUE REFERENCES public.rooms(id) ON DELETE CASCADE,
    budget_enabled BOOLEAN DEFAULT true NOT NULL,
    budget_limit NUMERIC(12, 2) DEFAULT 5000.00 NOT NULL CHECK (budget_limit >= 0),
    free_delivery_threshold NUMERIC(12, 2) DEFAULT 4000.00 NOT NULL CHECK (free_delivery_threshold >= 0),
    warning_threshold_percent INTEGER DEFAULT 80 NOT NULL CHECK (warning_threshold_percent BETWEEN 1 AND 100),
    per_member_limit NUMERIC(12, 2) CHECK (per_member_limit IS NULL OR per_member_limit >= 0),
    allow_member_edit_own BOOLEAN DEFAULT true NOT NULL,
    allow_member_delete_own BOOLEAN DEFAULT true NOT NULL,
    allow_item_comments BOOLEAN DEFAULT true NOT NULL,
    allow_product_voting BOOLEAN DEFAULT true NOT NULL,
    require_join_approval BOOLEAN DEFAULT true NOT NULL,
    allow_member_invites BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.5 Room Notification Settings Table
CREATE TABLE public.room_notification_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    master_toggle BOOLEAN DEFAULT true NOT NULL,
    notify_item_added BOOLEAN DEFAULT true NOT NULL,
    notify_item_edited BOOLEAN DEFAULT true NOT NULL,
    notify_item_removed BOOLEAN DEFAULT true NOT NULL,
    notify_member_joined BOOLEAN DEFAULT true NOT NULL,
    notify_member_left BOOLEAN DEFAULT false NOT NULL,
    notify_approval_requested BOOLEAN DEFAULT true NOT NULL,
    notify_budget_exceeded BOOLEAN DEFAULT true NOT NULL,
    notify_deadline_approaching BOOLEAN DEFAULT true NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(room_id, user_id)
);

-- 3.6 Cart Items Table
CREATE TABLE public.cart_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    added_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL CHECK (char_length(trim(name)) >= 2),
    category VARCHAR(50) DEFAULT 'Groceries' NOT NULL,
    price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    quantity INTEGER DEFAULT 1 NOT NULL CHECK (quantity >= 1),
    priority item_priority_type DEFAULT 'medium' NOT NULL,
    status item_status_type DEFAULT 'approved' NOT NULL,
    is_shared BOOLEAN DEFAULT true NOT NULL,
    personal_for UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.7 Item Approval Requests Table
CREATE TABLE public.item_approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL UNIQUE REFERENCES public.cart_items(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    status approval_status_type DEFAULT 'pending' NOT NULL,
    rejection_reason TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.8 Notifications Table
CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE,
    category notification_category_type DEFAULT 'system' NOT NULL,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT false NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.9 Activity Logs Table
CREATE TABLE public.activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action VARCHAR(50) DEFAULT 'general',
    action_type VARCHAR(50) NOT NULL,
    target_name TEXT,
    entity_type VARCHAR(50) DEFAULT 'room',
    entity_id UUID,
    details JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.10 Room Messages Table (Chat)
CREATE TABLE public.room_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    message TEXT NOT NULL CHECK (char_length(trim(message)) >= 1),
    item_mention_id UUID REFERENCES public.cart_items(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.11 Item Comments Table
CREATE TABLE public.item_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.cart_items(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    comment TEXT NOT NULL CHECK (char_length(trim(comment)) >= 1),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.12 Item Votes Table
CREATE TABLE public.item_votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.cart_items(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    vote_type VARCHAR(10) NOT NULL CHECK (vote_type IN ('up', 'down')),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(item_id, user_id)
);

-- 3.13 Expenses Table
CREATE TABLE public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    paid_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    title VARCHAR(150) NOT NULL,
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    shared_amount NUMERIC(12, 2) DEFAULT 0.00 NOT NULL CHECK (shared_amount >= 0),
    personal_amount NUMERIC(12, 2) DEFAULT 0.00 NOT NULL CHECK (personal_amount >= 0),
    currency currency_code_type DEFAULT 'INR' NOT NULL,
    expense_date DATE DEFAULT CURRENT_DATE NOT NULL,
    receipt_url TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.14 Expense Splits Table
CREATE TABLE public.expense_splits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    allocated_amount NUMERIC(12, 2) NOT NULL CHECK (allocated_amount >= 0),
    is_settled BOOLEAN DEFAULT false NOT NULL,
    settled_at TIMESTAMPTZ,
    UNIQUE(expense_id, user_id)
);

-- 3.15 Receipts Table
CREATE TABLE public.receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    merchant_name VARCHAR(150),
    total_amount NUMERIC(12, 2) CHECK (total_amount IS NULL OR total_amount >= 0),
    image_url TEXT NOT NULL,
    raw_ocr_json JSONB,
    verified BOOLEAN DEFAULT false NOT NULL,
    purchase_date DATE,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3.16 Room Invitations Table
CREATE TABLE public.room_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    invite_code VARCHAR(16) NOT NULL UNIQUE,
    invitee_email TEXT,
    role user_role_type DEFAULT 'member' NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    is_used BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 4. Database Indexes
-- ============================================================================
CREATE INDEX idx_rooms_code ON public.rooms(code);
CREATE INDEX idx_rooms_owner ON public.rooms(owner_id);
CREATE INDEX idx_room_members_room ON public.room_members(room_id);
CREATE INDEX idx_room_members_user ON public.room_members(user_id);
CREATE INDEX idx_cart_items_room ON public.cart_items(room_id);
CREATE INDEX idx_cart_items_status ON public.cart_items(status);
CREATE INDEX idx_approval_requests_room ON public.item_approval_requests(room_id);
CREATE INDEX idx_approval_requests_status ON public.item_approval_requests(status);
CREATE INDEX idx_notifications_user ON public.notifications(user_id, is_read);
CREATE INDEX idx_activity_logs_room ON public.activity_logs(room_id, created_at DESC);
CREATE INDEX idx_room_messages_room ON public.room_messages(room_id, created_at ASC);
CREATE INDEX idx_expenses_room ON public.expenses(room_id);
CREATE INDEX idx_expense_splits_user ON public.expense_splits(user_id, is_settled);
CREATE INDEX idx_receipts_room ON public.receipts(room_id);
CREATE INDEX idx_room_invitations_code ON public.room_invitations(invite_code);

-- ============================================================================
-- 5. Automatic Timestamp Update Triggers
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_modtime
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_rooms_modtime
    BEFORE UPDATE ON public.rooms
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_room_settings_modtime
    BEFORE UPDATE ON public.room_settings
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_cart_items_modtime
    BEFORE UPDATE ON public.cart_items
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================================
-- 6. New User Registration Trigger (Connects auth.users -> public.profiles)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email, preferred_currency)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        COALESCE((NEW.raw_user_meta_data->>'preferred_currency')::currency_code_type, 'INR'::currency_code_type)
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
