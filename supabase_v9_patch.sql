-- ============================================================================
-- ARIXCLAT V9 (FINALIZED HARDENED) — COMPLETE ADAPTIVE AI PREPARATION SYSTEM SQL
-- Paste this ENTIRE script ONCE into Supabase SQL Editor and click RUN.
-- 100% IDEMPOTENT: Safe to run on V7/V8 databases OR re-run anytime.
-- 1. Extends `public.question_logs` with answer-sheet, passage/question text,
--    options, skill, timing, confidence, diagnosis, and idempotency columns.
-- 2. Adds 10 user-isolated V9 tables:
--    user_skill_mastery, revision_items, revision_reviews, preparation_plans,
--    preparation_tasks, mock_import_jobs, learning_events, study_materials,
--    current_affairs_items, ai_prep_runs.
-- 3. Enforces RLS + explicit `service_role` grants (zero HTTP 403 errors).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. EXTEND QUESTION_LOGS FOR MOCK INGESTION, SIDE-BY-SIDE PASSAGE UI, SKILL TAGS & DIAGNOSIS
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS selected_option TEXT DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS correct_option TEXT DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS answer_key_status TEXT NOT NULL DEFAULT 'verified';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS source_question_ref TEXT DEFAULT '';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS passage_ref TEXT DEFAULT '';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS passage_text TEXT DEFAULT '';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS question_text TEXT DEFAULT '';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS options_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS topic_key TEXT DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS skill_key TEXT DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS difficulty_level TEXT DEFAULT 'standard';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS confidence_level TEXT DEFAULT 'medium';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS answer_key_source TEXT DEFAULT '';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS response_source TEXT DEFAULT 'manual';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS import_job_id UUID DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS diagnosis_status TEXT NOT NULL DEFAULT 'unverified';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS diagnosis_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS diagnosis_version TEXT DEFAULT '';
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS idempotency_key TEXT DEFAULT NULL;
ALTER TABLE public.question_logs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.question_logs DROP CONSTRAINT IF EXISTS question_logs_outcome_check;
ALTER TABLE public.question_logs ADD CONSTRAINT question_logs_outcome_check CHECK (outcome IN ('correct', 'wrong', 'skipped', 'pending'));

-- 2. USER SKILL MASTERY (Evidence-Aware Bayesian Skill Profile)
CREATE TABLE IF NOT EXISTS public.user_skill_mastery (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  section TEXT NOT NULL,
  skill_key TEXT NOT NULL,
  skill_label TEXT NOT NULL,
  estimate_pct NUMERIC(5,2) NOT NULL DEFAULT 50.00,
  evidence_count INTEGER NOT NULL DEFAULT 0,
  distinct_dates INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  evidence_tier TEXT NOT NULL DEFAULT 'insufficient_evidence',
  confidence_interval NUMERIC(5,2) NOT NULL DEFAULT 50.00,
  trend TEXT NOT NULL DEFAULT 'stable',
  last_tested_date DATE DEFAULT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, skill_key)
);

-- 3. REVISION ITEMS (Adaptive Spaced Repetition Engine)
CREATE TABLE IF NOT EXISTS public.revision_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL DEFAULT 'mistake_card',
  section TEXT NOT NULL DEFAULT 'general',
  skill_key TEXT DEFAULT NULL,
  topic_key TEXT DEFAULT NULL,
  prompt TEXT NOT NULL,
  expected_answer TEXT NOT NULL DEFAULT '',
  explanation TEXT NOT NULL DEFAULT '',
  source_ref TEXT DEFAULT '',
  source_entity_type TEXT DEFAULT NULL,
  source_entity_id UUID DEFAULT NULL,
  mock_id UUID REFERENCES public.mocks(id) ON DELETE CASCADE,
  question_log_id UUID REFERENCES public.question_logs(id) ON DELETE CASCADE,
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  interval_days INTEGER NOT NULL DEFAULT 1,
  ease_factor NUMERIC(4,2) NOT NULL DEFAULT 2.50,
  repetitions INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new','learning','review','relearning','withdrawn')),
  confidence TEXT NOT NULL DEFAULT 'low',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. REVISION REVIEWS (Recall History)
CREATE TABLE IF NOT EXISTS public.revision_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  revision_item_id UUID NOT NULL REFERENCES public.revision_items(id) ON DELETE CASCADE,
  review_date DATE NOT NULL DEFAULT CURRENT_DATE,
  recall_grade TEXT NOT NULL CHECK (recall_grade IN ('again','hard','good','easy')),
  time_seconds INTEGER DEFAULT NULL,
  was_correct BOOLEAN NOT NULL DEFAULT TRUE,
  prev_interval_days INTEGER NOT NULL DEFAULT 1,
  next_interval_days INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. PREPARATION PLANS (Daily Adaptive Plan)
CREATE TABLE IF NOT EXISTS public.preparation_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_date DATE NOT NULL DEFAULT CURRENT_DATE,
  available_minutes INTEGER NOT NULL DEFAULT 60,
  plan_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  is_rest_day BOOLEAN NOT NULL DEFAULT FALSE,
  explanation TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, plan_date)
);

-- 6. PREPARATION TASKS (Ranked Tasks Inside Daily Plan)
CREATE TABLE IF NOT EXISTS public.preparation_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.preparation_plans(id) ON DELETE CASCADE,
  task_type TEXT NOT NULL,
  section TEXT DEFAULT NULL,
  target_skill TEXT DEFAULT NULL,
  title TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  priority_score NUMERIC(6,2) NOT NULL DEFAULT 50.00,
  expected_minutes INTEGER NOT NULL DEFAULT 15,
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','skipped','swapped')),
  evidence_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. MOCK IMPORT JOBS (Answer-Sheet & Key Verification State)
CREATE TABLE IF NOT EXISTS public.mock_import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
  import_type TEXT NOT NULL DEFAULT 'csv',
  source_name TEXT DEFAULT '',
  parse_status TEXT NOT NULL DEFAULT 'draft' CHECK (parse_status IN ('draft','needs_review','committed','failed')),
  extraction_confidence NUMERIC(5,2) NOT NULL DEFAULT 100.00,
  total_rows INTEGER NOT NULL DEFAULT 0,
  verified_rows INTEGER NOT NULL DEFAULT 0,
  pending_rows INTEGER NOT NULL DEFAULT 0,
  parsed_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_details TEXT DEFAULT '',
  idempotency_token TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. LEARNING EVENTS (Immutable Canonical Event Stream)
CREATE TABLE IF NOT EXISTS public.learning_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  source_entity_type TEXT DEFAULT NULL,
  source_entity_id TEXT DEFAULT NULL,
  provenance TEXT NOT NULL DEFAULT 'user',
  idempotency_key TEXT DEFAULT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  event_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. STUDY MATERIALS (Private Study Library / Personal Vault)
CREATE TABLE IF NOT EXISTS public.study_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  material_type TEXT NOT NULL DEFAULT 'notes',
  section TEXT DEFAULT 'general',
  source_filename TEXT DEFAULT '',
  processing_status TEXT NOT NULL DEFAULT 'ready',
  page_count INTEGER NOT NULL DEFAULT 1,
  content_text TEXT NOT NULL DEFAULT '',
  chunks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. CURRENT AFFAIRS ITEMS (Sourced CLAT GK Command Centre)
CREATE TABLE IF NOT EXISTS public.current_affairs_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'National',
  headline TEXT NOT NULL,
  event_date DATE DEFAULT NULL,
  published_date DATE NOT NULL DEFAULT CURRENT_DATE,
  what_happened TEXT NOT NULL DEFAULT '',
  why_it_matters TEXT NOT NULL DEFAULT '',
  background TEXT NOT NULL DEFAULT '',
  important_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
  connected_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  recall_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_updated BOOLEAN NOT NULL DEFAULT FALSE,
  first_exposed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  recall_attempts INTEGER NOT NULL DEFAULT 0,
  recall_correct INTEGER NOT NULL DEFAULT 0,
  revision_due_date DATE DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. AI PREPARATION RUNS (Reproducible Audit Trail for V9 Preparation-AI Roles — Zero Secrets)
CREATE TABLE IF NOT EXISTS public.ai_prep_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role_name TEXT NOT NULL,
  prompt_version TEXT NOT NULL DEFAULT 'v9.1-hardened',
  model_name TEXT NOT NULL DEFAULT 'nvidia/nemotron-3-ultra-550b-a55b:free',
  key_slot INTEGER DEFAULT NULL,
  output_status TEXT NOT NULL DEFAULT 'ok',
  healed BOOLEAN NOT NULL DEFAULT FALSE,
  fallback_used BOOLEAN NOT NULL DEFAULT FALSE,
  validation_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  latency_ms INTEGER DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- 12. PRACTICE FINGERPRINTS (Anti-Repetition Ledger — Never Repeat a Passage or Theme)
CREATE TABLE IF NOT EXISTS public.practice_fingerprints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  section TEXT NOT NULL,
  skill_key TEXT DEFAULT NULL,
  theme_topic TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  passage_hash TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0,
  created_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, passage_hash)
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_question_logs_user_mock ON public.question_logs(user_id, mock_id);
CREATE INDEX IF NOT EXISTS idx_question_logs_user_skill ON public.question_logs(user_id, skill_key);
CREATE INDEX IF NOT EXISTS idx_skill_mastery_user ON public.user_skill_mastery(user_id, section);
CREATE INDEX IF NOT EXISTS idx_revision_items_user_due ON public.revision_items(user_id, due_date, state);
CREATE INDEX IF NOT EXISTS idx_revision_reviews_item ON public.revision_reviews(user_id, revision_item_id);
CREATE INDEX IF NOT EXISTS idx_prep_plans_user_date ON public.preparation_plans(user_id, plan_date DESC);
CREATE INDEX IF NOT EXISTS idx_prep_tasks_plan ON public.preparation_tasks(user_id, plan_id);
CREATE INDEX IF NOT EXISTS idx_mock_import_jobs_mock ON public.mock_import_jobs(user_id, mock_id);
CREATE INDEX IF NOT EXISTS idx_learning_events_user_time ON public.learning_events(user_id, event_time DESC);
CREATE INDEX IF NOT EXISTS idx_study_materials_user ON public.study_materials(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_current_affairs_user ON public.current_affairs_items(user_id, published_date DESC);
CREATE INDEX IF NOT EXISTS idx_ai_prep_runs_user_time ON public.ai_prep_runs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_practice_fingerprints_user ON public.practice_fingerprints(user_id, created_at DESC);

-- RLS & EXPLICIT SERVER-ONLY service_role GRANTS (ZERO HTTP 403)
ALTER TABLE public.user_skill_mastery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revision_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revision_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preparation_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preparation_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.current_affairs_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_prep_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_fingerprints ENABLE ROW LEVEL SECURITY;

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

SELECT 'ArixCLAT V9 Finalized Hardened Schema installed successfully.' AS status;
