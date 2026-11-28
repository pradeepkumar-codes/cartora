-- ==============================================================================
-- CARTORA DATABASE MIGRATION 04: SEED DATA & TEST FIXTURES
-- Phase 2: Authentication & Database Foundation
-- Optional fixtures for testing Supabase database, RLS, and collaborative views
-- ==============================================================================

-- Note: Seed data creates standard category defaults and demonstrates schema structures.
-- To insert user-linked rooms, a real user profile (authenticated in auth.users) must be referenced.

-- Create a comment documenting schema status
COMMENT ON SCHEMA public IS 'Cartora Phase 2 Collaborative Commerce Database Schema';
COMMENT ON TABLE public.profiles IS 'User profiles linked 1:1 with Supabase Auth auth.users';
COMMENT ON TABLE public.rooms IS 'Collaborative shopping rooms with code, mode, status, and budget limits';
COMMENT ON TABLE public.room_members IS 'Membership and role tracking (owner, co-admin, member) per room';
COMMENT ON TABLE public.room_settings IS 'Granular permissions and thresholds for each room';
COMMENT ON TABLE public.cart_items IS 'Shopping list items with priority, status, shared/personal split';
COMMENT ON TABLE public.item_approval_requests IS 'Item approval requests for rooms operating in Approval Mode';
COMMENT ON TABLE public.notifications IS 'Targeted user notifications for approvals, budget alerts, and activity';
COMMENT ON TABLE public.activity_logs IS 'Immutable audit trail of all actions performed within a room';
COMMENT ON TABLE public.room_messages IS 'Group discussion and item mentions inside shopping rooms';
COMMENT ON TABLE public.item_comments IS 'Discussion threads attached to specific cart items';
COMMENT ON TABLE public.item_votes IS 'Upvote / downvote consensus tracking per cart item';
COMMENT ON TABLE public.expenses IS 'Consolidated expense records with split calculation rules';
COMMENT ON TABLE public.expense_splits IS 'Per-member split balance tracking and settlement status';
COMMENT ON TABLE public.receipts IS 'Uploaded receipt images with extraction totals and status';
COMMENT ON TABLE public.room_invitations IS 'Invitation tokens and email invites for room onboarding';
