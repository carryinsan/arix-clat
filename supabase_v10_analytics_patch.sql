-- ============================================================================
-- ARIXCLAT V10 — TIER-1 ADVANCED ANALYTICS & INVESTIGATION PATCH (IDEMPOTENT)
-- Adds:
--   1. Optional execution & passage intelligence columns on public.question_logs
--   2. public.analytics_interventions (Personal Experiment Tracker)
--   3. public.study_timer_sessions (Optional Study ROI & Time-of-Day Timer)
--   4. Indexes, RLS, and explicit server-only service_role grants
-- Paste this ENTIRE script ONCE into Supabase SQL Editor and click RUN.
-- ============================================================================

-- 1. OPTIONAL QUESTION EXECUTION & PASSAGE INTELLIGENCE COLUMNS
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS response_order INTEGER DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS first_selected_option TEXT DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS passage_word_count INTEGER DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS passage_read_seconds INTEGER DEFAULT NULL;

-- 2. ANALYTICS INTERVENTIONS (Personal Experiment & Hypothesis Tracker)
CREATE TABLE IF NOT EXISTS public.analytics_interventions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  hypothesis TEXT NOT NULL DEFAULT '',
  target_type TEXT NOT NULL DEFAULT 'skill',
  target_key TEXT NOT NULL DEFAULT '',
  action_plan TEXT NOT NULL DEFAULT '',
  baseline_metric NUMERIC(7,2) DEFAULT NULL,
  baseline_sample_size INTEGER NOT NULL DEFAULT 0,
  target_metric NUMERIC(7,2) DEFAULT NULL,
  current_metric NUMERIC(7,2) DEFAULT NULL,
  current_sample_size INTEGER NOT NULL DEFAULT 0,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  review_date DATE DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','inconclusive','abandoned')),
  outcome_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. STUDY TIMER SESSIONS (Optional Study ROI & Time-of-Day Effectiveness)
CREATE TABLE IF NOT EXISTS public.study_timer_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  section TEXT NOT NULL DEFAULT 'general',
  skill_key TEXT DEFAULT NULL,
  activity_type TEXT NOT NULL DEFAULT 'practice',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ DEFAULT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  time_of_day_bucket TEXT NOT NULL DEFAULT 'morning',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. INDEXES
CREATE INDEX IF NOT EXISTS idx_question_logs_user_passage ON public.question_logs(user_id, passage_ref);
CREATE INDEX IF NOT EXISTS idx_question_logs_user_date ON public.question_logs(user_id, logged_date DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_interventions_user ON public.analytics_interventions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_timer_sessions_user_date ON public.study_timer_sessions(user_id, session_date DESC);

-- 5. RLS & EXPLICIT SERVER-ONLY service_role GRANTS (ZERO HTTP 403)
ALTER TABLE public.analytics_interventions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_timer_sessions ENABLE ROW LEVEL SECURITY;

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

SELECT 'ArixCLAT V10 Tier-1 Advanced Analytics Schema installed successfully.' AS status;
