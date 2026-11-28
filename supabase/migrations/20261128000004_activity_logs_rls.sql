-- 20261128000004_activity_logs_rls.sql
-- RLS policies for activity_logs table
-- Ensure only authenticated users can insert logs for rooms they belong to
-- and can select logs for rooms they are members of.

-- Enable Row Level Security on activity_logs
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Policy: allow SELECT for members of the room (owner, co-admin, member)
CREATE POLICY select_activity_logs_on_room
  ON public.activity_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.room_members rm
      WHERE rm.room_id = activity_logs.room_id
        AND rm.user_id = auth.uid()
    )
  );

-- Policy: allow INSERT for members of the room (must be member)
CREATE POLICY insert_activity_logs_on_room
  ON public.activity_logs
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.room_members rm
      WHERE rm.room_id = NEW.room_id
        AND rm.user_id = auth.uid()
    )
  );

-- Policy: allow UPDATE only for the actor who created the log (or admin/owner)
CREATE POLICY update_activity_logs_own
  ON public.activity_logs
  FOR UPDATE
  USING (
    (auth.uid() = actor_id) OR
    EXISTS (
      SELECT 1 FROM public.room_members rm
      WHERE rm.room_id = activity_logs.room_id
        AND rm.user_id = auth.uid()
        AND rm.role IN ('owner','co-admin')
    )
  )
  WITH CHECK (
    (auth.uid() = actor_id) OR
    EXISTS (
      SELECT 1 FROM public.room_members rm
      WHERE rm.room_id = NEW.room_id
        AND rm.user_id = auth.uid()
        AND rm.role IN ('owner','co-admin')
    )
  );

-- Policy: allow DELETE only for admins/owners
CREATE POLICY delete_activity_logs_admin
  ON public.activity_logs
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.room_members rm
      WHERE rm.room_id = activity_logs.room_id
        AND rm.user_id = auth.uid()
        AND rm.role IN ('owner','co-admin')
    )
  );
