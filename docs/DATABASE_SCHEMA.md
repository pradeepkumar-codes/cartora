# Cartora — Database Schema & Architecture Specification
**Phase 2: Authentication & Database Foundation**

This document specifies the PostgreSQL relational database schema, integrity constraints, indexes, triggers, and Row Level Security (RLS) policies implemented for **Cartora**.

---

## 1. Entity-Relationship Overview

Cartora's database architecture is built upon 16 tables designed for high data integrity, strict role-based access control, collaborative room sharing, and precise monetary calculations.

```mermaid
erDiagram
    PROFILES ||--o{ ROOMS : "creates/owns"
    PROFILES ||--o{ ROOM_MEMBERS : "participates_in"
    PROFILES ||--o{ CART_ITEMS : "adds"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    PROFILES ||--o{ ROOM_MESSAGES : "sends"
    PROFILES ||--o{ ITEM_COMMENTS : "writes"
    PROFILES ||--o{ ITEM_VOTES : "casts"
    PROFILES ||--o{ EXPENSES : "pays"
    PROFILES ||--o{ EXPENSE_SPLITS : "shares"

    ROOMS ||--|{ ROOM_MEMBERS : "has"
    ROOMS ||--|| ROOM_SETTINGS : "configured_by"
    ROOMS ||--o{ ROOM_NOTIFICATION_SETTINGS : "notifies"
    ROOMS ||--o{ CART_ITEMS : "contains"
    ROOMS ||--o{ ACTIVITY_LOGS : "records"
    ROOMS ||--o{ ROOM_MESSAGES : "hosts"
    ROOMS ||--o{ EXPENSES : "tracks"
    ROOMS ||--o{ RECEIPTS : "stores"
    ROOMS ||--o{ ROOM_INVITATIONS : "issues"

    CART_ITEMS ||--o{ ITEM_APPROVAL_REQUESTS : "reviewed_in"
    CART_ITEMS ||--o{ ITEM_COMMENTS : "receives"
    CART_ITEMS ||--o{ ITEM_VOTES : "voted_on"

    EXPENSES ||--|{ EXPENSE_SPLITS : "divided_into"
    RECEIPTS ||--o{ EXPENSES : "evidences"
```

---

## 2. Table Specifications

### 2.1. `profiles`
Stores extended user profile and regional preference information linked 1-to-1 with `auth.users`.
- **Primary Key**: `id UUID REFERENCES auth.users(id) ON DELETE CASCADE`
- **Columns**:
  - `full_name TEXT NOT NULL`
  - `email TEXT NOT NULL`
  - `avatar_url TEXT`
  - `avatar_initials VARCHAR(4) DEFAULT 'CS'`
  - `preferred_currency VARCHAR(6) DEFAULT 'INR'` (supports `INR`, `USD`, `EUR`, `GBP`)
  - `theme_preference VARCHAR(10) DEFAULT 'light'` (`light`, `dark`, `system`)
  - `notification_preferences JSONB DEFAULT '{"email_notifications": true, "item_added": true, "approvals": true, "budget_warnings": true}'`
  - `is_guest BOOLEAN DEFAULT FALSE`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ DEFAULT NOW()`

### 2.2. `rooms`
The core collaborative workspace entity representing a shared shopping room and cart.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `code VARCHAR(16) UNIQUE NOT NULL` (e.g. `CART-4092`)
  - `name VARCHAR(120) NOT NULL`
  - `description TEXT`
  - `category VARCHAR(40) DEFAULT 'General'`
  - `mode VARCHAR(20) DEFAULT 'approval'` (`open` or `approval`)
  - `status VARCHAR(20) DEFAULT 'active'` (`active`, `recent`, `archived`)
  - `budget_enabled BOOLEAN NOT NULL DEFAULT true`
  - `budget_mode VARCHAR(20) NOT NULL DEFAULT 'flexible' CHECK (budget_mode IN ('flexible', 'strict'))`
  - `budget_limit NUMERIC(12,2) DEFAULT 0.00 CHECK (budget_limit >= 0)`
  - `per_member_budget NUMERIC(12,2) DEFAULT 0.00 CHECK (per_member_budget >= 0)`
  - `current_spent NUMERIC(12,2) DEFAULT 0.00 CHECK (current_spent >= 0)`
  - `free_delivery_threshold NUMERIC(12,2) DEFAULT 0.00 CHECK (free_delivery_threshold >= 0)`
  - `member_limit INTEGER DEFAULT 10 CHECK (member_limit >= 1)`
  - `shopping_deadline DATE`
  - `password_hash VARCHAR(255)` (optional room password)
  - `is_locked BOOLEAN DEFAULT FALSE`
  - `owner_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ DEFAULT NOW()`

### 2.3. `room_members`
Association table managing room membership, roles, and administrative hierarchies.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Unique Constraint**: `UNIQUE(room_id, user_id)`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'co-admin', 'member'))`
  - `joined_at TIMESTAMPTZ DEFAULT NOW()`

### 2.4. `room_settings`
Granular feature permissions for a room.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Unique Constraint**: `room_id UNIQUE`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `allow_member_edit_own BOOLEAN DEFAULT TRUE`
  - `allow_member_delete_own BOOLEAN DEFAULT TRUE`
  - `allow_item_comments BOOLEAN DEFAULT TRUE`
  - `allow_product_voting BOOLEAN DEFAULT TRUE`
  - `require_join_approval BOOLEAN DEFAULT FALSE`
  - `allow_member_invites BOOLEAN DEFAULT TRUE`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ DEFAULT NOW()`

### 2.5. `room_notification_settings`
Per-user notification alert preferences for each room.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Unique Constraint**: `UNIQUE(room_id, user_id)`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `master_toggle BOOLEAN DEFAULT TRUE`
  - `notify_item_added BOOLEAN DEFAULT TRUE`
  - `notify_item_edited BOOLEAN DEFAULT TRUE`
  - `notify_item_removed BOOLEAN DEFAULT TRUE`
  - `notify_member_joined BOOLEAN DEFAULT TRUE`
  - `notify_member_left BOOLEAN DEFAULT FALSE`
  - `notify_approval_requested BOOLEAN DEFAULT TRUE`
  - `notify_budget_warning BOOLEAN DEFAULT TRUE`
  - `notify_deadline_approaching BOOLEAN DEFAULT TRUE`
  - `updated_at TIMESTAMPTZ DEFAULT NOW()`

### 2.6. `cart_items`
Individual products and items added to a room's collaborative cart.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `added_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL`
  - `name VARCHAR(160) NOT NULL`
  - `category VARCHAR(40) DEFAULT 'General'`
  - `price NUMERIC(12,2) NOT NULL CHECK (price >= 0)`
  - `quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1)`
  - `image_url TEXT`
  - `priority VARCHAR(10) DEFAULT 'med' CHECK (priority IN ('low', 'med', 'high', 'urgent'))`
  - `status VARCHAR(20) DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected'))`
  - `is_shared BOOLEAN DEFAULT TRUE`
  - `personal_for UUID REFERENCES public.profiles(id) ON DELETE SET NULL`
  - `notes TEXT`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ DEFAULT NOW()`

### 2.7. `item_approval_requests`
Audit record of admin approval decisions for items in Approval Mode.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `item_id UUID REFERENCES public.cart_items(id) ON DELETE CASCADE`
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL`
  - `decision VARCHAR(20) NOT NULL CHECK (decision IN ('approved', 'rejected'))`
  - `rejection_reason TEXT`
  - `reviewed_at TIMESTAMPTZ DEFAULT NOW()`

### 2.8. `notifications`
In-app and transactional notification alerts for users.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `title VARCHAR(120) NOT NULL`
  - `message TEXT NOT NULL`
  - `type VARCHAR(30) DEFAULT 'system'`
  - `is_read BOOLEAN DEFAULT FALSE`
  - `action_url TEXT`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`

### 2.9. `activity_logs`
Chronological room event history (item additions, edits, deletions, member joins).
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL`
  - `action_type VARCHAR(40) NOT NULL`
  - `target_name VARCHAR(160)`
  - `details JSONB DEFAULT '{}'`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`

### 2.10. `room_messages`
Real-time collaborative chat messages within a room.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL`
  - `content TEXT NOT NULL`
  - `is_system_message BOOLEAN DEFAULT FALSE`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`

### 2.11. `item_comments`
Discussion threads on specific cart items.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `item_id UUID REFERENCES public.cart_items(id) ON DELETE CASCADE`
  - `user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `comment TEXT NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`

### 2.12. `item_votes`
Member votes (upvotes/downvotes) on cart items.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Unique Constraint**: `UNIQUE(item_id, user_id)`
- **Columns**:
  - `item_id UUID REFERENCES public.cart_items(id) ON DELETE CASCADE`
  - `user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `vote_type SMALLINT NOT NULL CHECK (vote_type IN (-1, 1))`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`

### 2.13. `expenses`
Finalized expenses logged against a room for split settlement.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `paid_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT`
  - `title VARCHAR(160) NOT NULL`
  - `total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0)`
  - `expense_date DATE DEFAULT CURRENT_DATE`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`

### 2.14. `expense_splits`
Individual splits indicating who owes how much for each expense.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Unique Constraint**: `UNIQUE(expense_id, user_id)`
- **Columns**:
  - `expense_id UUID REFERENCES public.expenses(id) ON DELETE CASCADE`
  - `user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `amount_owed NUMERIC(12,2) NOT NULL CHECK (amount_owed >= 0)`
  - `is_settled BOOLEAN DEFAULT FALSE`
  - `settled_at TIMESTAMPTZ`

### 2.15. `receipts`
Physical or digital purchase receipt metadata and image references.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `uploader_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL`
  - `file_url TEXT NOT NULL`
  - `merchant_name VARCHAR(120)`
  - `total_amount NUMERIC(12,2)`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`

### 2.16. `room_invitations`
Invitation tokens and links for joining private rooms.
- **Primary Key**: `id UUID DEFAULT gen_random_uuid()`
- **Columns**:
  - `room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `inviter_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `invite_code VARCHAR(32) UNIQUE NOT NULL`
  - `recipient_email VARCHAR(255)`
  - `status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked'))`
  - `expires_at TIMESTAMPTZ NOT NULL`
  - `created_at TIMESTAMPTZ DEFAULT NOW()`

---

## 3. Row Level Security (RLS) Policy Matrix

| Table | SELECT Policy | INSERT Policy | UPDATE Policy | DELETE Policy |
| :--- | :--- | :--- | :--- | :--- |
| `profiles` | Public read for authenticated users | System trigger only | User can update only own record (`id = auth.uid()`) | None |
| `rooms` | Members of room or creator | Authenticated users | Room admins (`owner` / `co-admin`) only | Room `owner` only |
| `room_members` | Members of the same room | Room admins or self via valid invite | Room admins (cannot promote self to owner) | Room admins or member leaving room |
| `room_settings` | Room members | Automatic trigger on room creation | Room admins only | Cascade on room delete |
| `room_notification_settings` | Own settings (`user_id = auth.uid()`) | Own settings | Own settings | Cascade |
| `cart_items` | Room members | Room members (in open mode or as pending) | Author if allowed by settings, or room admin | Author if allowed, or room admin |
| `item_approval_requests` | Room members | Room admins only | Room admins only | Cascade |
| `notifications` | Recipient only (`user_id = auth.uid()`) | System / authorized triggers | Recipient can mark read | Recipient only |
| `activity_logs` | Room members | Room members logging legitimate actions | None (immutable append-only) | Cascade |
| `room_messages` | Room members | Room members | Message author | Room admin or message author |
| `item_comments` | Room members | Room members | Comment author | Comment author or room admin |
| `item_votes` | Room members | Room members | Vote author | Vote author |
| `expenses` | Room members | Room members | Payer or room admin | Payer or room admin |
| `expense_splits` | Room members | Payer or room admin | Debtor (mark settled) or payer | Cascade |
| `receipts` | Room members | Room members | Uploader or room admin | Uploader or room admin |
| `room_invitations` | Room members | Room members if allowed by settings | Room admins | Room admins |

---

## 4. Phase 3 Extensions: Invitations, Membership Status & Room Procedures

Implemented via migration `20261127000005_phase3_rooms_invitations_membership.sql`.

### 4.1 Schema Alterations

1. **`rooms.per_member_budget`**:
   - `NUMERIC(12,2) DEFAULT 0.00 CHECK (per_member_budget >= 0)`
   - Allows room creators to enforce optional per-user spending ceilings within group shopping runs.

2. **`room_members.status`**:
   - `VARCHAR(20) DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected'))`
   - Gatekeeper security boundary: users requesting to join an approval-mode room receive `pending` status.
   - **Critical RLS Security Rule**: `is_room_member(room_id, user_id)` requires `status = 'approved'`. Pending members are completely blocked from reading private cart items, expenses, or chat messages.

3. **`room_members` Audit Columns**:
   - `requested_at TIMESTAMPTZ DEFAULT NOW()`
   - `approved_at TIMESTAMPTZ`
   - `approved_by UUID REFERENCES public.profiles(id)`

4. **`room_invitations` Usage Controls**:
   - `max_uses INTEGER` (optional usage ceiling)
   - `uses_count INTEGER DEFAULT 0`
   - `is_revoked BOOLEAN DEFAULT FALSE`

### 4.2 Stored Functions & Secure Remote Procedures

| Function | Security Mode | Description |
|---|---|---|
| `get_room_preview(p_room_code)` | `SECURITY DEFINER` | Returns minimal public room metadata (code, name, description, category, mode, member capacity, deadline, password requirement) **without exposing password hashes or private cart items**. |
| `create_room_transactional(...)` | `SECURITY DEFINER` | Atomically creates the room, registers the creator as `owner`, initializes default `room_settings`, creates notification preferences, and records an authoritative `activity_log`. |
| `join_room_secure(...)` | `SECURITY DEFINER` | Validates room code, verifies room password hash via `crypt()`, verifies capacity limits, blocks archived rooms, and either enrolls user directly or creates a `pending` join request depending on `require_join_approval`. |
| `respond_to_join_request(...)` | `SECURITY DEFINER` | Admin action to approve or reject a pending member request. |
| `create_room_invitation(...)` | `SECURITY DEFINER` | Generates a collision-resistant invitation token with optional expiration and usage limit. |
| `join_via_invitation(...)` | `SECURITY DEFINER` | Validates invite token, expiration, revocation status, and max usage count before admitting the member. |
| `revoke_room_invitation(...)` | `SECURITY DEFINER` | Allows room administrators to invalidate an active invitation link. |
| `manage_room_member(...)` | `SECURITY DEFINER` | Supports `promote_co_admin`, `demote_member`, `remove_member`, and `leave_room`. **Enforces constraint**: An owner cannot leave a room without first transferring ownership if other approved members exist. |
| `set_room_lifecycle(...)` | `SECURITY DEFINER` | Allows owners/co-admins to transition room state between `active`, `locked`, and `archived`, or permanently delete the room. |
