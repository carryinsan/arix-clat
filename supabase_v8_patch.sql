-- ============================================================================
-- ARIXCLAT V8 — UNIFIED QUESTION + ERROR LOGGING SQL UPDATE (100% IDEMPOTENT)
-- Paste this ENTIRE script ONCE into Supabase SQL Editor and click RUN.
-- 1. Creates `public.question_logs` to track every question (Right / Wrong / Skipped)
--    with Primary Error Code, Secondary Error Code, Root Cause, Time & Notes.
-- 2. Links `public.error_logs` to `study_sessions` and `question_logs` so questions
--    and mistakes stay seamlessly connected across the entire app.
-- 3. Enforces RLS + explicit `service_role` grants (prevents HTTP 403 errors).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. QUESTION-BY-QUESTION LOGS TABLE (Connected to Sessions, Mocks & Error Logs)
CREATE TABLE IF NOT EXISTS public.question_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.study_sessions(id) ON DELETE CASCADE,
  mock_id UUID REFERENCES public.mocks(id) ON DELETE CASCADE,
  error_log_id UUID REFERENCES public.error_logs(id) ON DELETE SET NULL,
  logged_date DATE NOT NULL DEFAULT CURRENT_DATE,
  section TEXT NOT NULL,
  source_name TEXT NOT NULL DEFAULT 'Practice Set',
  question_number INTEGER NOT NULL DEFAULT 1,
  outcome TEXT NOT NULL CHECK (outcome IN ('correct', 'wrong', 'skipped')),
  time_seconds INTEGER DEFAULT NULL,
  primary_error_code TEXT DEFAULT NULL,
  secondary_error_code TEXT DEFAULT NULL,
  root_cause TEXT DEFAULT NULL,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. LINK ERROR LOGS BACK TO SESSIONS & INDIVIDUAL QUESTIONS
ALTER TABLE public.error_logs ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES public.study_sessions(id) ON DELETE SET NULL;
ALTER TABLE public.error_logs ADD COLUMN IF NOT EXISTS question_log_id UUID REFERENCES public.question_logs(id) ON DELETE SET NULL;
ALTER TABLE public.error_logs ADD COLUMN IF NOT EXISTS question_number INTEGER DEFAULT NULL;
ALTER TABLE public.error_logs ADD COLUMN IF NOT EXISTS source_name TEXT DEFAULT NULL;

-- 3. PERFORMANCE INDEXES (PER-USER ISOLATED)
CREATE INDEX IF NOT EXISTS idx_question_logs_user_date ON public.question_logs(user_id, logged_date DESC);
CREATE INDEX IF NOT EXISTS idx_question_logs_user_section ON public.question_logs(user_id, section);
CREATE INDEX IF NOT EXISTS idx_question_logs_user_session ON public.question_logs(user_id, session_id);
CREATE INDEX IF NOT EXISTS idx_question_logs_user_outcome ON public.question_logs(user_id, outcome);
CREATE INDEX IF NOT EXISTS idx_error_logs_session ON public.error_logs(user_id, session_id);

-- 4. RLS & EXPLICIT SERVER-ONLY service_role GRANTS (NO 403 ERRORS)
ALTER TABLE public.question_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;

SELECT 'ArixCLAT V8 Unified Question + Error Logging schema installed successfully.' AS status;
