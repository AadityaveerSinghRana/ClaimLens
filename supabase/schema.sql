-- ClaimLens: Auto-Routing Review Queue & Deadline Escalation Schema
-- Paste this entire script into the Supabase SQL Editor and run it once.

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- 2. Claims table
CREATE TABLE IF NOT EXISTS public.claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  claim_statement text NOT NULL,
  ai_outputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  escalation_route text NOT NULL,
  assigned_role text NOT NULL CHECK (assigned_role IN ('Claim Officer', 'Team Lead', 'Specialist')),
  status text NOT NULL DEFAULT 'awaiting_review' CHECK (status IN ('awaiting_review', 'in_review', 'decided')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high', 'urgent')),
  review_deadline timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_claims_role_deadline
  ON public.claims (assigned_role, review_deadline ASC);

CREATE INDEX IF NOT EXISTS idx_claims_status_deadline
  ON public.claims (status, review_deadline ASC);

-- 3. Audit log table
CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  actor text NOT NULL,
  action text NOT NULL,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_claim_created
  ON public.audit_log (claim_id, created_at DESC);

-- 4. Trigger function: write every status change to audit_log
CREATE OR REPLACE FUNCTION public.log_claim_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_log (claim_id, actor, action, details)
    VALUES (
      NEW.id,
      'System Trigger',
      'Claim queued with status: ' || NEW.status,
      'Route: ' || NEW.escalation_route || ' | Assigned role: ' || NEW.assigned_role || ' | Priority: ' || NEW.priority || ' | Deadline: ' || to_char(NEW.review_deadline AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS "UTC"')
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.audit_log (claim_id, actor, action, details)
    VALUES (
      NEW.id,
      'System Trigger',
      'Status changed: ' || OLD.status || ' -> ' || NEW.status,
      'Assigned role: ' || NEW.assigned_role || ' | Priority: ' || NEW.priority
    );
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_claims_status_audit ON public.claims;
CREATE TRIGGER trg_claims_status_audit
  AFTER INSERT OR UPDATE OF status ON public.claims
  FOR EACH ROW
  EXECUTE FUNCTION public.log_claim_status_change();

-- 5. Overdue escalation function
-- IMPORTANT: Only reassigns to a more senior human ('Team Lead') and raises priority.
-- Never changes a claim's decision or status to approved/rejected.
CREATE OR REPLACE FUNCTION public.escalate_overdue_claims()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  next_priority text;
  escalated_count integer := 0;
BEGIN
  FOR rec IN
    SELECT id, assigned_role, priority, review_deadline
    FROM public.claims
    WHERE status = 'awaiting_review'
      AND review_deadline < now()
      AND (assigned_role <> 'Team Lead' OR priority <> 'urgent')
    FOR UPDATE
  LOOP
    next_priority := CASE
      WHEN rec.priority = 'normal' THEN 'high'
      ELSE 'urgent'
    END;

    UPDATE public.claims
    SET assigned_role = 'Team Lead',
        priority = next_priority
    WHERE id = rec.id;

    INSERT INTO public.audit_log (claim_id, actor, action, details)
    VALUES (
      rec.id,
      'Escalation Cron',
      'Overdue claim escalated to Team Lead',
      'Review deadline (' || to_char(rec.review_deadline AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS "UTC"') || ') passed while awaiting_review. Reassigned from ' || rec.assigned_role || ' to Team Lead; raised priority from ' || rec.priority || ' to ' || next_priority || '. Status remains awaiting_review.'
    );

    escalated_count := escalated_count + 1;
  END LOOP;

  RETURN escalated_count;
END;
$$;

-- 6. Supabase Cron job: run escalate_overdue_claims() every 15 minutes
DO $$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'escalate-overdue-claims-15m';

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;
END;
$$;

SELECT cron.schedule(
  'escalate-overdue-claims-15m',
  '*/15 * * * *',
  $$SELECT public.escalate_overdue_claims();$$
);

-- 7. Row Level Security (Demo policies)
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "demo_claims_select" ON public.claims;
CREATE POLICY "demo_claims_select"
  ON public.claims FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "demo_claims_insert" ON public.claims;
CREATE POLICY "demo_claims_insert"
  ON public.claims FOR INSERT
  TO anon, authenticated
  WITH CHECK (status IN ('awaiting_review', 'in_review', 'decided'));

DROP POLICY IF EXISTS "demo_claims_update" ON public.claims;
CREATE POLICY "demo_claims_update"
  ON public.claims FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (status IN ('awaiting_review', 'in_review', 'decided'));

DROP POLICY IF EXISTS "demo_audit_log_select" ON public.audit_log;
CREATE POLICY "demo_audit_log_select"
  ON public.audit_log FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "demo_audit_log_insert" ON public.audit_log;
CREATE POLICY "demo_audit_log_insert"
  ON public.audit_log FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- 8. Enable Supabase Realtime on claims and audit_log
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'claims'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.claims;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'audit_log'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_log;
  END IF;
END;
$$;

-- 9. Automated Reviewer Email Notifications Outbox & Delivery Log (Stage 9 via Supabase)
CREATE TABLE IF NOT EXISTS public.email_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  claim_id text NOT NULL,
  route text NOT NULL,
  recipient text NOT NULL,
  cc text,
  subject text NOT NULL,
  plain_body text NOT NULL,
  html_body text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed')),
  provider text,
  message_id text,
  error_message text,
  sent_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_email_notifications_claim_created
  ON public.email_notifications (claim_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_notifications_status_created
  ON public.email_notifications (status, created_at DESC);

ALTER TABLE public.email_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "demo_email_notifications_select" ON public.email_notifications;
CREATE POLICY "demo_email_notifications_select"
  ON public.email_notifications FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "demo_email_notifications_insert" ON public.email_notifications;
CREATE POLICY "demo_email_notifications_insert"
  ON public.email_notifications FOR INSERT
  TO anon, authenticated
  WITH CHECK (status IN ('queued', 'sent', 'failed'));

DROP POLICY IF EXISTS "demo_email_notifications_update" ON public.email_notifications;
CREATE POLICY "demo_email_notifications_update"
  ON public.email_notifications FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (status IN ('queued', 'sent', 'failed'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'email_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.email_notifications;
  END IF;
END;
$$;

