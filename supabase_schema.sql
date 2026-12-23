-- ============================================================================
-- ARIXCLAT: THE APEX PROJECT — COMPLETE ALL-IN-ONE SUPABASE SQL SCHEMA
-- Paste this ENTIRE script ONCE into Supabase SQL Editor and click RUN.
-- 100% Idempotent (safe to re-run). Covers all 21 architecture tables,
-- RLS lockdown (server-secret only), indexes, 132 error codes, 8 realms,
-- 5 weekly boss missions, and 90 achievements.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILE
CREATE TABLE IF NOT EXISTS public.profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aspirant_name TEXT NOT NULL DEFAULT 'CLAT 2028 Aspirant',
  target_exam TEXT NOT NULL DEFAULT 'CLAT UG 2028',
  target_nlu TEXT NOT NULL DEFAULT 'GNLU — B.Sc. LL.B. (All-India General)',
  target_score NUMERIC(6,2) NOT NULL DEFAULT 110.00,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  rest_days_per_week INTEGER NOT NULL DEFAULT 1 CHECK (rest_days_per_week BETWEEN 0 AND 4),
  preferred_entry_mode TEXT NOT NULL DEFAULT 'express' CHECK (preferred_entry_mode IN ('express','standard','detailed')),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 10),
  arix_shards INTEGER NOT NULL DEFAULT 25 CHECK (arix_shards >= 0),
  mastery_points INTEGER NOT NULL DEFAULT 0 CHECK (mastery_points >= 0),
  active_theme TEXT NOT NULL DEFAULT 'THEME_CYBER_NAVY',
  active_avatar TEXT NOT NULL DEFAULT 'AVATAR_INITIATE',
  active_title TEXT NOT NULL DEFAULT 'Initiate',
  reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
  low_power_mode BOOLEAN NOT NULL DEFAULT FALSE,
  simple_dashboard BOOLEAN NOT NULL DEFAULT FALSE,
  campaign_paused BOOLEAN NOT NULL DEFAULT FALSE,
  prestige_style TEXT NOT NULL DEFAULT 'prestige' CHECK (prestige_style IN ('classic','prestige','mythic')),
  next_offline_task TEXT NOT NULL DEFAULT 'Review 1 Legal Reasoning passage & 10 QT questions from your practice book',
  showcase_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  pin_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. EXAM BLUEPRINTS (Configurable for CLAT 2028 pattern updates)
CREATE TABLE IF NOT EXISTS public.exam_blueprints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_key TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  total_questions INTEGER NOT NULL DEFAULT 120,
  duration_minutes INTEGER NOT NULL DEFAULT 120,
  positive_mark NUMERIC(5,2) NOT NULL DEFAULT 1.00,
  negative_mark NUMERIC(5,2) NOT NULL DEFAULT 0.25,
  sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. DAILY LOGS (Aggregated daily totals across multiple sessions)
CREATE TABLE IF NOT EXISTS public.daily_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  log_date DATE UNIQUE NOT NULL,
  section_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_questions INTEGER NOT NULL DEFAULT 0 CHECK (total_questions >= 0),
  duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  session_count INTEGER NOT NULL DEFAULT 0,
  self_reported BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. STUDY SESSIONS (Granular Morning/Afternoon/Evening/Custom sessions)
CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  log_date DATE NOT NULL,
  entry_mode TEXT NOT NULL DEFAULT 'express' CHECK (entry_mode IN ('express','standard','detailed')),
  session_label TEXT NOT NULL DEFAULT 'Custom',
  count_unit TEXT NOT NULL DEFAULT 'questions_attempted' CHECK (count_unit IN ('questions_attempted','sets_completed')),
  section_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_questions INTEGER NOT NULL DEFAULT 0 CHECK (total_questions >= 0),
  duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  source_provider TEXT DEFAULT '',
  topic TEXT DEFAULT '',
  correct_count INTEGER,
  wrong_count INTEGER,
  difficulty INTEGER CHECK (difficulty IS NULL OR difficulty BETWEEN 1 AND 5),
  notes TEXT DEFAULT '',
  self_reported BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. SECTION PERFORMANCE (Section-wise longitudinal rollups)
CREATE TABLE IF NOT EXISTS public.section_performance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_date DATE NOT NULL,
  section_key TEXT NOT NULL,
  attempted INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  accuracy NUMERIC(6,2) NOT NULL DEFAULT 0,
  duration_minutes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (period_date, section_key)
);

-- 6. MOCKS (Sectional, Mini-Mock & Full-Length metadata)
CREATE TABLE IF NOT EXISTS public.mocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'Self / Unspecified',
  mock_date DATE NOT NULL,
  mock_type TEXT NOT NULL DEFAULT 'full' CHECK (mock_type IN ('sectional','mini','full')),
  blueprint_id TEXT NOT NULL DEFAULT 'clat-standard-120',
  total_questions INTEGER NOT NULL DEFAULT 120,
  duration_minutes INTEGER NOT NULL DEFAULT 120,
  time_taken_minutes INTEGER,
  max_marks NUMERIC(7,2) NOT NULL DEFAULT 120.00,
  positive_mark NUMERIC(5,2) NOT NULL DEFAULT 1.00,
  negative_mark NUMERIC(5,2) NOT NULL DEFAULT 0.25,
  total_attempted INTEGER NOT NULL DEFAULT 0,
  total_correct INTEGER NOT NULL DEFAULT 0,
  total_wrong INTEGER NOT NULL DEFAULT 0,
  total_unattempted INTEGER NOT NULL DEFAULT 0,
  net_score NUMERIC(7,2) NOT NULL DEFAULT 0.00,
  negative_marks NUMERIC(7,2) NOT NULL DEFAULT 0.00,
  accuracy NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  attempt_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  difficulty INTEGER CHECK (difficulty IS NULL OR difficulty BETWEEN 1 AND 5),
  cohort_percentile NUMERIC(6,2),
  cohort_rank INTEGER,
  notes TEXT DEFAULT '',
  autopsy_completed BOOLEAN NOT NULL DEFAULT FALSE,
  self_reported BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. MOCK RESULTS (Section-wise breakdown per mock)
CREATE TABLE IF NOT EXISTS public.mock_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
  section_key TEXT NOT NULL,
  section_label TEXT NOT NULL,
  total_questions INTEGER NOT NULL DEFAULT 0,
  attempted INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  unattempted INTEGER NOT NULL DEFAULT 0,
  time_minutes INTEGER,
  marks NUMERIC(7,2) NOT NULL DEFAULT 0.00,
  max_marks NUMERIC(7,2) NOT NULL DEFAULT 0.00,
  accuracy NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  attempt_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  attempt_order INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. ERROR TAXONOMY (Predefined 132 hierarchical codes)
CREATE TABLE IF NOT EXISTS public.error_taxonomy (
  code TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  section TEXT NOT NULL,
  label TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 9. ERROR LOGS (Searchable Personal Mistake Database)
CREATE TABLE IF NOT EXISTS public.error_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section TEXT NOT NULL,
  source_name TEXT NOT NULL DEFAULT 'Daily Practice',
  mock_id UUID REFERENCES public.mocks(id) ON DELETE SET NULL,
  question_ref TEXT DEFAULT '',
  outcome TEXT NOT NULL DEFAULT 'Wrong' CHECK (outcome IN ('Wrong','Skipped','Correct-by-Luck')),
  primary_error_code TEXT NOT NULL REFERENCES public.error_taxonomy(code),
  secondary_error_code TEXT REFERENCES public.error_taxonomy(code),
  root_cause TEXT NOT NULL DEFAULT 'Not sure',
  confidence TEXT NOT NULL DEFAULT 'Medium' CHECK (confidence IN ('High','Medium','Low')),
  is_repeated BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New','Under Investigation','Action Taken','Monitoring','Resolved','Reopened')),
  occurrence_count INTEGER NOT NULL DEFAULT 1 CHECK (occurrence_count >= 1),
  error_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. ERROR OCCURRENCES (Timeline of repeated occurrences)
CREATE TABLE IF NOT EXISTS public.error_occurrences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  error_log_id UUID NOT NULL REFERENCES public.error_logs(id) ON DELETE CASCADE,
  occurred_on DATE NOT NULL DEFAULT CURRENT_DATE,
  source_name TEXT DEFAULT '',
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. PERFORMANCE METRICS (Periodic deterministic snapshots)
CREATE TABLE IF NOT EXISTS public.performance_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,
  metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence_level TEXT NOT NULL DEFAULT 'Low',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. WEEKLY REPORTS
CREATE TABLE IF NOT EXISTS public.weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start DATE NOT NULL,
  summary_markdown TEXT NOT NULL DEFAULT '',
  metrics_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. MONTHLY REPORTS
CREATE TABLE IF NOT EXISTS public.monthly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_month TEXT NOT NULL,
  summary_markdown TEXT NOT NULL DEFAULT '',
  metrics_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. GOALS
CREATE TABLE IF NOT EXISTS public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  metric_type TEXT NOT NULL DEFAULT 'net_score',
  target_value NUMERIC(10,2) NOT NULL,
  current_value NUMERIC(10,2) NOT NULL DEFAULT 0,
  target_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. MISSIONS (Weekly Boss Encounters & Campaign Commitments)
CREATE TABLE IF NOT EXISTS public.missions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_key TEXT UNIQUE NOT NULL,
  mission_type TEXT NOT NULL DEFAULT 'weekly_boss',
  title TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT 'General',
  requirement TEXT NOT NULL,
  reward_shards INTEGER NOT NULL DEFAULT 30,
  reward_mastery INTEGER NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'active',
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. XP TRANSACTIONS (Auditable XP & Shard ledger with daily cap enforcement)
CREATE TABLE IF NOT EXISTS public.xp_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tx_date DATE NOT NULL DEFAULT CURRENT_DATE,
  activity_type TEXT NOT NULL,
  xp_amount INTEGER NOT NULL DEFAULT 0,
  shards_amount INTEGER NOT NULL DEFAULT 0,
  reference_id TEXT,
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. MASTERY RECORDS (Evidence-based academic progression ledger)
CREATE TABLE IF NOT EXISTS public.mastery_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recorded_date DATE NOT NULL DEFAULT CURRENT_DATE,
  mastery_points INTEGER NOT NULL DEFAULT 0,
  evidence_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. REWARDS (Unlocked collectibles, trophies, themes, avatars, titles)
CREATE TABLE IF NOT EXISTS public.rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reward_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  reward_type TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK (rarity IN ('Common','Rare','Epic','Legendary','Mythic')),
  equipped BOOLEAN NOT NULL DEFAULT FALSE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. ACHIEVEMENTS (90 milestone definitions & unlock timestamps)
CREATE TABLE IF NOT EXISTS public.achievements (
  code TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK (rarity IN ('Common','Rare','Epic','Legendary','Mythic')),
  shards_reward INTEGER NOT NULL DEFAULT 15,
  unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  unlocked_at TIMESTAMPTZ
);

-- 20. WORLD PROGRESS (8 Campaign Realms: April to November 2027)
CREATE TABLE IF NOT EXISTS public.world_progress (
  realm_key TEXT PRIMARY KEY,
  month_order INTEGER UNIQUE NOT NULL,
  month_name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  represents TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  visual_unlock TEXT NOT NULL,
  deliverable TEXT NOT NULL,
  milestone_rule TEXT NOT NULL,
  unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  unlocked_at TIMESTAMPTZ
);

-- 21. AUDIT RECORDS (Immutable retrospective edit & correction history)
CREATE TABLE IF NOT EXISTS public.audit_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  diff JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. FUTURE-PROOF EXTENSION STORE (Run-Once-Forever Guarantee: zero future SQL migrations needed!)
CREATE TABLE IF NOT EXISTS public.app_state_store (
  namespace TEXT NOT NULL,
  state_key TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (namespace, state_key)
);

-- Future-proof metadata JSONB columns on core tables (idempotent)
ALTER TABLE public.daily_logs ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.study_sessions ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.mocks ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.error_logs ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.goals ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.rewards ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.achievements ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ============================================================================
-- PERFORMANCE INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_daily_logs_date ON public.daily_logs(log_date DESC);
CREATE INDEX IF NOT EXISTS idx_study_sessions_date ON public.study_sessions(log_date DESC);
CREATE INDEX IF NOT EXISTS idx_mocks_date ON public.mocks(mock_date DESC);
CREATE INDEX IF NOT EXISTS idx_mock_results_mock_id ON public.mock_results(mock_id);
CREATE INDEX IF NOT EXISTS idx_error_logs_date ON public.error_logs(error_date DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_code ON public.error_logs(primary_error_code);
CREATE INDEX IF NOT EXISTS idx_error_logs_section ON public.error_logs(section);
CREATE INDEX IF NOT EXISTS idx_xp_tx_date ON public.xp_transactions(tx_date DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created ON public.audit_records(created_at DESC);

-- ============================================================================
-- ROW LEVEL SECURITY (LOCKDOWN: ZERO ANON ACCESS, SERVER SECRET KEY ONLY)
-- ============================================================================
ALTER TABLE public.profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_blueprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_performance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.error_taxonomy ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.error_occurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mastery_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.world_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_state_store ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SEED DATA (IDEMPOTENT)
-- ============================================================================

-- Default Profile (only inserts if table is empty)
INSERT INTO public.profile (
  aspirant_name, target_exam, target_nlu, target_score, timezone,
  rest_days_per_week, preferred_entry_mode, xp, level, arix_shards, mastery_points
)
SELECT
  'CLAT 2028 Aspirant', 'CLAT UG 2028', 'GNLU — B.Sc. LL.B. (All-India General)',
  110.00, 'Asia/Kolkata', 1, 'express', 0, 1, 25, 0
WHERE NOT EXISTS (SELECT 1 FROM public.profile);

-- Default Configurable CLAT 2028 Blueprint
INSERT INTO public.exam_blueprints (
  blueprint_key, name, total_questions, duration_minutes, positive_mark, negative_mark, is_active, sections
) VALUES (
  'clat-standard-120',
  'CLAT Standard Blueprint (Configurable for CLAT 2028)',
  120, 120, 1.00, 0.25, TRUE,
  '[
    {"key":"english","label":"English Language","questions":24,"enabled":true},
    {"key":"legal","label":"Legal Reasoning","questions":32,"enabled":true},
    {"key":"logical","label":"Logical Reasoning","questions":24,"enabled":true},
    {"key":"qt","label":"Quantitative Techniques","questions":12,"enabled":true},
    {"key":"gk","label":"Current Affairs & GK","questions":28,"enabled":true}
  ]'::jsonb
) ON CONFLICT (blueprint_key) DO NOTHING;

-- Starter Unlocked Rewards (Default Avatar & Theme)
INSERT INTO public.rewards (reward_code, name, reward_type, rarity, equipped) VALUES
  ('AVATAR_INITIATE', 'Sanctuary Crest Avatar', 'Signature Avatar', 'Common', TRUE),
  ('THEME_CYBER_NAVY', 'Arix Command Navy', 'Command Center Theme', 'Common', TRUE)
ON CONFLICT (reward_code) DO NOTHING;

-- All 132 Predefined Error Taxonomy Codes
INSERT INTO public.error_taxonomy (code, family, section, label) VALUES
  ('EN01', 'EN', 'english', 'Missed the central idea'),
  ('EN02', 'EN', 'english', 'Misinterpreted the author''s argument'),
  ('EN03', 'EN', 'english', 'Incorrect inference'),
  ('EN04', 'EN', 'english', 'Unsupported inference'),
  ('EN05', 'EN', 'english', 'Over-inference'),
  ('EN06', 'EN', 'english', 'Missed an explicit detail'),
  ('EN07', 'EN', 'english', 'Misread a qualifier'),
  ('EN08', 'EN', 'english', 'Ignored a negative statement'),
  ('EN09', 'EN', 'english', 'Confused main idea with supporting detail'),
  ('EN10', 'EN', 'english', 'Misunderstood vocabulary in context'),
  ('EN11', 'EN', 'english', 'Misidentified tone'),
  ('EN12', 'EN', 'english', 'Misidentified author''s intention'),
  ('EN13', 'EN', 'english', 'Missed a contrast'),
  ('EN14', 'EN', 'english', 'Confused two viewpoints'),
  ('EN15', 'EN', 'english', 'Misunderstood paragraph relationships'),
  ('EN16', 'EN', 'english', 'Incorrect summary'),
  ('EN17', 'EN', 'english', 'Missed implied meaning'),
  ('EN18', 'EN', 'english', 'Misinterpreted reference or pronoun'),
  ('EN19', 'EN', 'english', 'Failed to distinguish fact and opinion'),
  ('EN20', 'EN', 'english', 'Rushed passage reading'),
  ('LR01', 'LR', 'logical', 'Misidentified the conclusion'),
  ('LR02', 'LR', 'logical', 'Misidentified premises'),
  ('LR03', 'LR', 'logical', 'Assumption not identified'),
  ('LR04', 'LR', 'logical', 'Incorrect assumption'),
  ('LR05', 'LR', 'logical', 'Confused assumption and inference'),
  ('LR06', 'LR', 'logical', 'Incorrect inference'),
  ('LR07', 'LR', 'logical', 'Weak strengthen analysis'),
  ('LR08', 'LR', 'logical', 'Weak weaken analysis'),
  ('LR09', 'LR', 'logical', 'Misidentified logical flaw'),
  ('LR10', 'LR', 'logical', 'Confused correlation and causation'),
  ('LR11', 'LR', 'logical', 'Ignored an alternative explanation'),
  ('LR12', 'LR', 'logical', 'Incorrect conditional reasoning'),
  ('LR13', 'LR', 'logical', 'Misinterpreted quantifiers'),
  ('LR14', 'LR', 'logical', 'Contradiction overlooked'),
  ('LR15', 'LR', 'logical', 'False analogy'),
  ('LR16', 'LR', 'logical', 'Scope shift'),
  ('LR17', 'LR', 'logical', 'Irrelevant evidence accepted'),
  ('LR18', 'LR', 'logical', 'Necessary and sufficient conditions confused'),
  ('LR19', 'LR', 'logical', 'Reversed cause and effect'),
  ('LR20', 'LR', 'logical', 'Conclusion unsupported by premises'),
  ('LE01', 'LE', 'legal', 'Misread the legal principle'),
  ('LE02', 'LE', 'legal', 'Missed an essential element'),
  ('LE03', 'LE', 'legal', 'Principle-to-fact misapplication'),
  ('LE04', 'LE', 'legal', 'Incorrect exception handling'),
  ('LE05', 'LE', 'legal', 'Ignored a qualifying condition'),
  ('LE06', 'LE', 'legal', 'Applied external legal knowledge unnecessarily'),
  ('LE07', 'LE', 'legal', 'Overgeneralised a principle'),
  ('LE08', 'LE', 'legal', 'Incorrect interpretation of facts'),
  ('LE09', 'LE', 'legal', 'Failed to distinguish similar situations'),
  ('LE10', 'LE', 'legal', 'Ignored a changed fact'),
  ('LE11', 'LE', 'legal', 'Confused rule and illustration'),
  ('LE12', 'LE', 'legal', 'Misunderstood a legal term'),
  ('LE13', 'LE', 'legal', 'Applied the correct rule to the wrong issue'),
  ('LE14', 'LE', 'legal', 'Missed a causal or factual connection'),
  ('LE15', 'LE', 'legal', 'Failed to handle multiple legal conditions'),
  ('LE16', 'LE', 'legal', 'Chose an answer based on personal opinion'),
  ('LE17', 'LE', 'legal', 'Ignored the scope of the question'),
  ('LE18', 'LE', 'legal', 'Misapplied chronology'),
  ('LE19', 'LE', 'legal', 'Failed to follow the stated principle strictly'),
  ('LE20', 'LE', 'legal', 'Incorrectly interpreted an exception or limitation'),
  ('QT01', 'QT', 'qt', 'Formula or concept not known'),
  ('QT02', 'QT', 'qt', 'Wrong formula selected'),
  ('QT03', 'QT', 'qt', 'Formula applied incorrectly'),
  ('QT04', 'QT', 'qt', 'Calculation error'),
  ('QT05', 'QT', 'qt', 'Decimal/fraction error'),
  ('QT06', 'QT', 'qt', 'Percentage-base error'),
  ('QT07', 'QT', 'qt', 'Ratio inversion'),
  ('QT08', 'QT', 'qt', 'Incorrect unit conversion'),
  ('QT09', 'QT', 'qt', 'Data misread'),
  ('QT10', 'QT', 'qt', 'Wrong row or column selected'),
  ('QT11', 'QT', 'qt', 'Misinterpreted a graph'),
  ('QT12', 'QT', 'qt', 'Failed to establish the correct equation'),
  ('QT13', 'QT', 'qt', 'Multi-step calculation error'),
  ('QT14', 'QT', 'qt', 'Approximation error'),
  ('QT15', 'QT', 'qt', 'Calculation took too long'),
  ('QT16', 'QT', 'qt', 'Used unnecessarily complicated steps'),
  ('QT17', 'QT', 'qt', 'Failed to recognise a shortcut'),
  ('QT18', 'QT', 'qt', 'Misinterpreted what was being asked'),
  ('QT19', 'QT', 'qt', 'Arithmetic sign error'),
  ('QT20', 'QT', 'qt', 'Transcription error'),
  ('GK01', 'GK', 'gk', 'Fact not remembered'),
  ('GK02', 'GK', 'gk', 'Confused similar personalities'),
  ('GK03', 'GK', 'gk', 'Confused organisations'),
  ('GK04', 'GK', 'gk', 'Incorrect date or year'),
  ('GK05', 'GK', 'gk', 'Misremembered chronology'),
  ('GK06', 'GK', 'gk', 'Incorrect location'),
  ('GK07', 'GK', 'gk', 'Incorrect designation or title'),
  ('GK08', 'GK', 'gk', 'Confused an event''s cause'),
  ('GK09', 'GK', 'gk', 'Confused an event''s consequence'),
  ('GK10', 'GK', 'gk', 'Background context missing'),
  ('GK11', 'GK', 'gk', 'Current development not updated'),
  ('GK12', 'GK', 'gk', 'Incorrect institution-function association'),
  ('GK13', 'GK', 'gk', 'Incorrect legal or constitutional fact'),
  ('GK14', 'GK', 'gk', 'Confused related international agreements'),
  ('GK15', 'GK', 'gk', 'Forgot a static GK connection'),
  ('GK16', 'GK', 'gk', 'Recognised the information but could not retrieve it'),
  ('GK17', 'GK', 'gk', 'Confused proposed, passed and enacted developments'),
  ('GK18', 'GK', 'gk', 'Incomplete knowledge of the event'),
  ('EX01', 'EX', 'universal', 'Question misread'),
  ('EX02', 'EX', 'universal', 'Answer options misread'),
  ('EX03', 'EX', 'universal', 'Missed a key word'),
  ('EX04', 'EX', 'universal', 'Rushed answer'),
  ('EX05', 'EX', 'universal', 'Incorrect time allocation'),
  ('EX06', 'EX', 'universal', 'Spent excessive time on one question'),
  ('EX07', 'EX', 'universal', 'Selected the wrong question to attempt'),
  ('EX08', 'EX', 'universal', 'Missed an easier question'),
  ('EX09', 'EX', 'universal', 'Changed a correct answer unnecessarily'),
  ('EX10', 'EX', 'universal', 'Changed an answer incorrectly'),
  ('EX11', 'EX', 'universal', 'Guessed without sufficient analysis'),
  ('EX12', 'EX', 'universal', 'Avoidable omission'),
  ('EX13', 'EX', 'universal', 'Lost focus'),
  ('EX14', 'EX', 'universal', 'Fatigue-related decline'),
  ('EX15', 'EX', 'universal', 'Poor passage selection'),
  ('EX16', 'EX', 'universal', 'Could not finish the paper'),
  ('EX17', 'EX', 'universal', 'Failed to review flagged questions'),
  ('EX18', 'EX', 'universal', 'Marking or bubbling error'),
  ('EX19', 'EX', 'universal', 'Poor question sequencing'),
  ('EX20', 'EX', 'universal', 'Mismanaged the final minutes'),
  ('PR01', 'PR', 'preparation', 'Concept not learned'),
  ('PR02', 'PR', 'preparation', 'Concept forgotten'),
  ('PR03', 'PR', 'preparation', 'Insufficient revision'),
  ('PR04', 'PR', 'preparation', 'Superficial understanding'),
  ('PR05', 'PR', 'preparation', 'Weak retention'),
  ('PR06', 'PR', 'preparation', 'Inconsistent practice'),
  ('PR07', 'PR', 'preparation', 'Delayed error review'),
  ('PR08', 'PR', 'preparation', 'Repeated unresolved mistake'),
  ('PR09', 'PR', 'preparation', 'Preparation imbalance'),
  ('PR10', 'PR', 'preparation', 'Inadequate mock analysis'),
  ('PR11', 'PR', 'preparation', 'Unrealistic workload'),
  ('PR12', 'PR', 'preparation', 'Incomplete preparation material'),
  ('NOT_SURE', 'META', 'universal', 'Not sure yet (needs review)'),
  ('OTHER', 'META', 'universal', 'Other (specified in notes)')
ON CONFLICT (code) DO NOTHING;

-- All 8 Explorable Living World Locations & Campaign Realms (April — November 2027)
INSERT INTO public.world_progress (realm_key, month_order, month_name, location, represents, title, subtitle, visual_unlock, deliverable, milestone_rule, unlocked) VALUES
  ('awakening', 1, 'April 2027', 'Origin Sanctuary', 'Beginning the journey', 'The Awakening', 'Baseline Establishment', 'Illuminated central sanctuary & crystal arch', 'Baseline Intelligence Report', 'Log 5 active days, 1 mock, and 5 classified errors', TRUE),
  ('foundation', 2, 'May 2027', 'Knowledge Gardens', 'Preparation consistency', 'The Foundation', 'Consistency Development', 'Luminous terraced gardens & cyan aqueducts', 'First Meaningful Monthly Trend Report', 'Log 14 active days, 3 mocks, and 60%+ weekly consistency', FALSE),
  ('forge', 3, 'June 2027', 'Crystal Forge', 'Error correction', 'The Forge', 'Error Intelligence', 'Molten amber forge spire & error-refining rings', 'Deep Error Intelligence Report', 'Log 25 errors, resolve 3+ recurring mistakes, 5 mocks', FALSE),
  ('ascendant', 4, 'July 2027', 'Observatory', 'Performance intelligence', 'The Ascendant', 'Competitive Pattern Awareness', 'Celestial dome & sky-bridge constellations', 'Pattern and Strategy Intelligence Report', 'Complete 8 mocks across 2+ providers and 1,500+ total questions', FALSE),
  ('observatory', 5, 'August 2027', 'Strategy Tower', 'Mock analysis', 'The Observatory', 'Advanced Trend Analysis', 'Twin tactical spires & orbital radar rings', 'Comprehensive Five-Month Performance Audit', 'Complete 12 mocks, 45 active days, and 3,000+ total questions', FALSE),
  ('citadel', 6, 'September 2027', 'Hall of Champions', 'Achievements', 'The Citadel', 'Execution Consistency', 'Grand colonnade & floating trophy monuments', 'Competitive Performance Review', 'Complete 18 mocks, 70%+ accuracy average, and 65 active days', FALSE),
  ('summit', 7, 'October 2027', 'Celestial Citadel', 'Long-term milestones', 'The Summit', 'Performance Optimisation', 'Golden citadel rings & elevated crown towers', 'Final Optimisation Report', 'Complete 25 mocks, resolve 15+ errors, and 90 active days', FALSE),
  ('apex', 8, 'November 2027', 'Apex Summit', 'Final campaign completion', 'The Apex', 'Final Readiness & Consolidation', 'Fully illuminated Arix Universe & Apex Halo', 'The ArixCLAT Grand Performance Report', 'Complete 35 mocks, 120 active days, and 8,000+ total questions', FALSE)
ON CONFLICT (realm_key) DO NOTHING;

-- All 3 Weekly Quests (Study First Protocol: Max 3 Active Weekly Missions)
INSERT INTO public.missions (mission_key, mission_type, title, domain, requirement, reward_shards, reward_mastery) VALUES
  ('precision_mission', 'weekly_quest', 'The Precision Mission', 'Rare', 'Record and classify at least 3 mistakes from your completed practice or mocks this week.', 30, 10),
  ('consistency_mission', 'weekly_quest', 'The Consistency Mission', 'Rare', 'Complete at least 75% of your realistic planned study days this week.', 35, 10),
  ('intelligence_mission', 'weekly_quest', 'The Intelligence Mission', 'Epic', 'Complete a full/sectional mock or generate your Weekly AI Performance Briefing.', 50, 10)
ON CONFLICT (mission_key) DO NOTHING;

-- All 5 Weekly Boss Encounters
INSERT INTO public.missions (mission_key, mission_type, title, domain, requirement, reward_shards, reward_mastery) VALUES
  ('precision_guardian', 'weekly_boss', 'Precision Guardian', 'Accuracy', 'Achieve >= 80% accuracy on a mock this week (min 20 attempted)', 40, 15),
  ('consistency_guardian', 'weekly_boss', 'Consistency Guardian', 'Rhythm', 'Meet >= 80% of your planned study days this week', 35, 10),
  ('error_guardian', 'weekly_boss', 'Error Guardian', 'Error Intelligence', 'Move at least 2 logged errors to Action Taken / Monitoring / Resolved this week', 40, 15),
  ('endurance_guardian', 'weekly_boss', 'Endurance Guardian', 'Full Simulation', 'Complete and log a full-length mock this week', 45, 15),
  ('recovery_guardian', 'weekly_boss', 'Recovery Guardian', 'Resilience', 'Improve net score over your previous comparable mock or complete a comeback session', 35, 12)
ON CONFLICT (mission_key) DO NOTHING;

-- All 90 Achievements across Consistency, Mocks, Errors, Performance, Campaign
INSERT INTO public.achievements (code, category, name, description, rarity, shards_reward) VALUES
  ('CON_DAYS_1', 'Consistency', 'First Log', 'Record your very first preparation entry', 'Common', 10),
  ('CON_DAYS_3', 'Consistency', 'Three-Day Spark', 'Log meaningful preparation on 3 distinct days', 'Common', 15),
  ('CON_DAYS_7', 'Consistency', 'Seven-Day Rhythm', 'Accumulate 7 active preparation days', 'Common', 20),
  ('CON_DAYS_14', 'Consistency', 'Fortnight Cadence', 'Accumulate 14 active preparation days', 'Rare', 30),
  ('CON_DAYS_21', 'Consistency', 'Habit Architect', 'Accumulate 21 active preparation days', 'Rare', 35),
  ('CON_DAYS_30', 'Consistency', 'Thirty-Day Discipline', 'Accumulate 30 active preparation days', 'Rare', 45),
  ('CON_DAYS_45', 'Consistency', 'Mid-Quarter Anchor', 'Accumulate 45 active preparation days', 'Epic', 60),
  ('CON_DAYS_60', 'Consistency', 'Sixty-Day Sentinel', 'Accumulate 60 active preparation days', 'Epic', 75),
  ('CON_DAYS_90', 'Consistency', 'Quartermaster', 'Accumulate 90 active preparation days', 'Epic', 100),
  ('CON_DAYS_120', 'Consistency', 'The Unshaken', 'Maintain 120 active preparation days across the campaign', 'Legendary', 140),
  ('CON_DAYS_150', 'Consistency', 'Iron Rhythm', 'Accumulate 150 active preparation days', 'Legendary', 175),
  ('CON_DAYS_180', 'Consistency', 'Six-Month Pillar', 'Accumulate 180 active preparation days', 'Legendary', 220),
  ('CON_DAYS_210', 'Consistency', 'Unbroken Momentum', 'Accumulate 210 active preparation days', 'Mythic', 300),
  ('CON_STREAK_7', 'Consistency', 'Weekly Rhythm Lock', 'Reach a 7-day flexible rhythm streak', 'Rare', 30),
  ('CON_STREAK_21', 'Consistency', 'Tri-Week Flow', 'Reach a 21-day flexible rhythm streak', 'Epic', 70),
  ('CON_STREAK_50', 'Consistency', 'Fifty-Day Pulse', 'Reach a 50-day flexible rhythm streak', 'Legendary', 150),
  ('CON_WEEK_100', 'Consistency', 'Perfect Week', 'Hit 100% weekly planned consistency', 'Rare', 35),
  ('CON_MONTH_85', 'Consistency', 'Monthly Commitment Medal', 'Sustain 85%+ 30-day preparation rhythm', 'Epic', 80),
  ('CON_COMEBACK', 'Consistency', 'Return to Ascent', 'Re-establish practice after a 3+ day interruption', 'Rare', 35),
  ('CON_MULTI_SESS', 'Consistency', 'Split-Session Tactician', 'Log 2+ study sessions in a single day', 'Common', 15),
  ('MCK_CNT_1', 'Mocks', 'First Mock', 'Record your first mock result', 'Common', 15),
  ('MCK_CNT_3', 'Mocks', 'Early Calibrator', 'Record 3 mock results', 'Common', 25),
  ('MCK_CNT_5', 'Mocks', 'Five-Mock Baseline', 'Record 5 mock results', 'Rare', 40),
  ('MCK_CNT_10', 'Mocks', 'Ten-Mock Veteran', 'Record 10 mock results', 'Rare', 65),
  ('MCK_CNT_15', 'Mocks', 'Fifteen-Mock Tactician', 'Record 15 mock results', 'Epic', 85),
  ('MCK_CNT_20', 'Mocks', 'Twenty-Mock Commander', 'Record 20 mock results', 'Epic', 110),
  ('MCK_CNT_30', 'Mocks', 'Legendary Mock Analyst', 'Record 30 mock results with structured analysis', 'Legendary', 160),
  ('MCK_CNT_40', 'Mocks', 'Forty-Mock Titan', 'Record 40 mock results', 'Legendary', 200),
  ('MCK_CNT_50', 'Mocks', 'Fifty-Mock Milestone', 'Record 50 mock results', 'Mythic', 300),
  ('MCK_FULL_1', 'Mocks', 'First Full Simulation', 'Complete and log 1 full-length mock', 'Common', 20),
  ('MCK_FULL_5', 'Mocks', 'Full-Simulation Regular', 'Complete 5 full-length mocks', 'Rare', 50),
  ('MCK_FULL_10', 'Mocks', 'Full-Simulation Veteran', 'Complete 10 full-length mocks', 'Epic', 90),
  ('MCK_FULL_20', 'Mocks', 'Endurance Specialist', 'Complete 20 full-length mocks', 'Legendary', 160),
  ('MCK_FULL_35', 'Mocks', 'Apex Simulator', 'Complete 35 full-length mocks', 'Mythic', 260),
  ('MCK_PROV_2', 'Mocks', 'Dual-Source Calibrator', 'Log mocks from 2 distinct providers', 'Rare', 35),
  ('MCK_PROV_3', 'Mocks', 'Multi-Provider Analyst', 'Log mocks from 3+ distinct providers', 'Epic', 70),
  ('MCK_AUTOPSY_1', 'Mocks', 'First Mock Autopsy', 'Complete a detailed mock autopsy', 'Common', 20),
  ('MCK_AUTOPSY_10', 'Mocks', 'Forensic Examiner', 'Complete 10 mock autopsies', 'Epic', 80),
  ('MCK_CONSISTENT', 'Mocks', 'Consistency Over Perfection', 'Keep score SD <= 5 across 4+ full mocks', 'Legendary', 150),
  ('MCK_TIMED', 'Mocks', 'Time Ledger Keeper', 'Log section-wise timings across 5+ mocks', 'Rare', 40),
  ('ERR_LOG_1', 'Errors', 'First Error Investigation', 'Classify your first mistake in the Error Vault', 'Common', 10),
  ('ERR_LOG_10', 'Errors', 'Error Hunter', 'Classify 10 mistakes with taxonomy codes', 'Common', 20),
  ('ERR_LOG_25', 'Errors', 'Pattern Seeker', 'Classify 25 mistakes in the Error Vault', 'Rare', 40),
  ('ERR_LOG_50', 'Errors', 'Taxonomy Specialist', 'Classify 50 mistakes across sections', 'Epic', 75),
  ('ERR_LOG_100', 'Errors', 'Error Vault Master', 'Classify 100 structured error entries', 'Legendary', 140),
  ('ERR_LOG_200', 'Errors', 'Grand Archivist', 'Classify 200 structured error entries', 'Mythic', 240),
  ('ERR_RES_1', 'Errors', 'First Correction', 'Resolve 1 tracked error through evidence', 'Common', 20),
  ('ERR_RES_3', 'Errors', 'Error Breaker', 'Resolve 3 recurring tracked errors', 'Epic', 65),
  ('ERR_RES_10', 'Errors', 'Weakness Forger', 'Resolve 10 tracked errors', 'Epic', 95),
  ('ERR_RES_25', 'Errors', 'Zero-Leak Tactician', 'Resolve 25 tracked errors', 'Legendary', 180),
  ('ERR_RES_50', 'Errors', 'Flaw Annihilator', 'Resolve 50 tracked errors', 'Mythic', 300),
  ('ERR_ROOT_5', 'Errors', 'Root Cause Detective', 'Tag specific root causes on 5+ mistakes', 'Common', 20),
  ('ERR_ROOT_25', 'Errors', 'Convergence Hunter', 'Tag specific root causes on 25+ mistakes', 'Rare', 50),
  ('ERR_ALL_SEC', 'Errors', 'Full-Spectrum Audit', 'Classify errors across all 5 CLAT sections', 'Rare', 40),
  ('ERR_EN_CLEAN', 'Errors', 'English Diagnostic', 'Investigate 5+ English errors', 'Common', 20),
  ('ERR_LE_CLEAN', 'Errors', 'Legal Diagnostic', 'Investigate 5+ Legal Reasoning errors', 'Common', 20),
  ('ERR_LR_CLEAN', 'Errors', 'Logical Diagnostic', 'Investigate 5+ Logical Reasoning errors', 'Common', 20),
  ('ERR_QT_CLEAN', 'Errors', 'QT Diagnostic', 'Investigate 5+ Quantitative Techniques errors', 'Common', 20),
  ('PRF_VOL_100', 'Performance', 'First Century', 'Log 100 practice questions', 'Common', 15),
  ('PRF_VOL_500', 'Performance', 'Five Hundred Strong', 'Log 500 practice questions', 'Common', 30),
  ('PRF_VOL_1000', 'Performance', 'Thousand-Question Mark', 'Log 1,000 practice questions', 'Rare', 50),
  ('PRF_VOL_2500', 'Performance', 'Volume Architect', 'Log 2,500 practice questions', 'Epic', 85),
  ('PRF_VOL_5000', 'Performance', 'Five-Thousand Forge', 'Log 5,000 practice questions', 'Legendary', 150),
  ('PRF_VOL_10000', 'Performance', 'Ten-Thousand Apex', 'Log 10,000 practice questions', 'Mythic', 280),
  ('PRF_ACC_75', 'Performance', 'Accuracy Breakthrough', 'Sustain >= 75% accuracy across 3+ mocks', 'Rare', 50),
  ('PRF_ACC_82', 'Performance', 'Precision Vanguard', 'Sustain >= 82% accuracy across 5+ mocks', 'Epic', 100),
  ('PRF_ACC_88', 'Performance', 'Surgical Accuracy', 'Sustain >= 88% accuracy across 8+ mocks', 'Legendary', 200),
  ('PRF_PB_85', 'Performance', 'Personal Best: 85+', 'Score 85+ net marks in a full mock', 'Rare', 45),
  ('PRF_PB_95', 'Performance', 'Personal Best: 95+', 'Score 95+ net marks in a full mock', 'Epic', 85),
  ('PRF_PB_100', 'Performance', 'Centurion', 'Break 100+ net marks in a full mock', 'Legendary', 150),
  ('PRF_PB_105', 'Performance', 'Elite 105+ Threshold', 'Score 105+ net marks in a full mock', 'Legendary', 220),
  ('PRF_PB_110', 'Performance', 'Apex 110+ Breakthrough', 'Score 110+ net marks in a full mock', 'Mythic', 350),
  ('PRF_BAL_80', 'Performance', 'Balanced Performance', 'Achieve 80%+ section balance with 500+ questions', 'Rare', 45),
  ('PRF_QT_250', 'Performance', 'QT Relentless', 'Log 250+ Quantitative Techniques questions', 'Rare', 45),
  ('PRF_QT_750', 'Performance', 'QT Mastery Builder', 'Log 750+ Quantitative Techniques questions', 'Epic', 95),
  ('PRF_LR_500', 'Performance', 'Logical Fortress', 'Log 500+ Logical Reasoning questions', 'Rare', 45),
  ('PRF_LE_500', 'Performance', 'Legal Counsel', 'Log 500+ Legal Reasoning questions', 'Rare', 45),
  ('PRF_RECOVER', 'Performance', 'Section Recovery', 'Improve net score over your previous full mock', 'Common', 25),
  ('CMP_AWAKENING', 'Campaign', 'The Awakening Unlocked', 'Complete milestones for April 2027: Origin Sanctuary', 'Rare', 35),
  ('CMP_FOUNDATION', 'Campaign', 'The Foundation Unlocked', 'Complete milestones for May 2027: Knowledge Gardens', 'Rare', 70),
  ('CMP_FORGE', 'Campaign', 'The Forge Unlocked', 'Complete milestones for June 2027: Crystal Forge', 'Epic', 105),
  ('CMP_ASCENDANT', 'Campaign', 'The Ascendant Unlocked', 'Complete milestones for July 2027: Observatory', 'Epic', 140),
  ('CMP_OBSERVATORY', 'Campaign', 'The Observatory Unlocked', 'Complete milestones for August 2027: Strategy Tower', 'Epic', 175),
  ('CMP_CITADEL', 'Campaign', 'The Citadel Unlocked', 'Complete milestones for September 2027: Hall of Champions', 'Legendary', 210),
  ('CMP_SUMMIT', 'Campaign', 'The Summit Unlocked', 'Complete milestones for October 2027: Celestial Citadel', 'Legendary', 245),
  ('CMP_APEX', 'Campaign', 'The Complete Ascent', 'Complete milestones for November 2027: Apex Summit', 'Mythic', 280),
  ('CMP_MASTERY_100', 'Campaign', 'Mastery Initiate', 'Earn 100 evidence-based Mastery Points', 'Rare', 40),
  ('CMP_MASTERY_300', 'Campaign', 'Mastery Strategist', 'Earn 300 evidence-based Mastery Points', 'Epic', 90),
  ('CMP_MASTERY_600', 'Campaign', 'Mastery Sovereign', 'Earn 600 evidence-based Mastery Points', 'Legendary', 180),
  ('CMP_BOSS_3', 'Campaign', 'Guardian Slayer', 'Defeat 3+ Weekly Boss Encounters in one week', 'Epic', 85)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- ARIXCLAT V7 — COMPLETE SUPABASE UPGRADE PATCH (IDEMPOTENT)
-- 1. Fixes HTTP 403 ("permission denied for table profile") from Supabase's
--    Oct 30, 2026 default-grant policy change (explicit service_role grants).
-- 2. Adds Email + Password Multi-User Accounts (`public.users`) and strict
--    per-user `user_id` isolation across every data table.
-- 3. Installs atomic PostgreSQL RPCs (`arix_credit_ledger`, `arix_claim_reward`)
--    with unique per-user transaction references for financial-grade accounting.
-- Paste this ENTIRE script ONCE into Supabase SQL Editor and click RUN.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USERS TABLE (Email + Password, instant signup, no email verification required)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  aspirant_name TEXT NOT NULL DEFAULT 'CLAT 2028 Aspirant',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- 2. ADD user_id COLUMN TO ALL USER-OWNED TABLES (100% IDEMPOTENT)
ALTER TABLE public.profile ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.exam_blueprints ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.daily_logs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.study_sessions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.section_performance ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.mocks ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.mock_results ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.error_logs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.error_occurrences ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.performance_metrics ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.weekly_reports ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.monthly_reports ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.goals ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.missions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.xp_transactions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.mastery_records ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.mastery_records ADD COLUMN IF NOT EXISTS reference_id TEXT;
ALTER TABLE public.rewards ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.audit_records ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.app_state_store ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;

-- 3. REPLACE SINGLE-USER UNIQUE CONSTRAINTS WITH PER-USER SCOPED UNIQUE CONSTRAINTS
ALTER TABLE public.exam_blueprints DROP CONSTRAINT IF EXISTS exam_blueprints_blueprint_key_key;
ALTER TABLE public.daily_logs DROP CONSTRAINT IF EXISTS daily_logs_log_date_key;
ALTER TABLE public.section_performance DROP CONSTRAINT IF EXISTS section_performance_period_date_section_key_key;
ALTER TABLE public.missions DROP CONSTRAINT IF EXISTS missions_mission_key_key;
ALTER TABLE public.rewards DROP CONSTRAINT IF EXISTS rewards_reward_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profile_user_unique ON public.profile(user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_blueprints_user_key_unique ON public.exam_blueprints(user_id, blueprint_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_logs_user_date_unique ON public.daily_logs(user_id, log_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sec_perf_user_date_sec_unique ON public.section_performance(user_id, period_date, section_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_missions_user_key_unique ON public.missions(user_id, mission_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_rewards_user_code_unique ON public.rewards(user_id, reward_code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_tx_user_ref_unique ON public.xp_transactions(user_id, reference_id) WHERE reference_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_mastery_user_ref_unique ON public.mastery_records(user_id, reference_id) WHERE reference_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_study_sessions_user_date ON public.study_sessions(user_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_mocks_user_date ON public.mocks(user_id, mock_date DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_user_date ON public.error_logs(user_id, error_date DESC);
CREATE INDEX IF NOT EXISTS idx_goals_user ON public.goals(user_id);
CREATE INDEX IF NOT EXISTS idx_xp_tx_user_date ON public.xp_transactions(user_id, tx_date DESC);
CREATE INDEX IF NOT EXISTS idx_mastery_user_date ON public.mastery_records(user_id, recorded_date DESC);

-- 4. EXPLICIT SERVER-ONLY GRANTS FOR service_role (FIXES 403 permission denied for table profile!)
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

-- 5. ATOMIC POSTGRESQL LEDGER CREDIT FUNCTION (PER-USER, TRANSACTIONAL, IDEMPOTENT)
CREATE OR REPLACE FUNCTION public.arix_credit_ledger(
  p_user_id UUID,
  p_tx_date DATE,
  p_activity_type TEXT,
  p_xp_amount INTEGER DEFAULT 0,
  p_shards_amount INTEGER DEFAULT 0,
  p_mastery_points INTEGER DEFAULT 0,
  p_reference_id TEXT DEFAULT NULL,
  p_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profile%ROWTYPE;
BEGIN
  SELECT * INTO v_profile FROM public.profile WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found for user_id %', p_user_id;
  END IF;

  IF p_reference_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.xp_transactions WHERE user_id = p_user_id AND reference_id = p_reference_id
  ) THEN
    RETURN jsonb_build_object(
      'duplicate', TRUE,
      'xp', v_profile.xp,
      'arix_shards', v_profile.arix_shards,
      'mastery_points', v_profile.mastery_points
    );
  END IF;

  IF p_xp_amount <> 0 OR p_shards_amount <> 0 THEN
    INSERT INTO public.xp_transactions (user_id, tx_date, activity_type, xp_amount, shards_amount, reference_id, note)
    VALUES (p_user_id, COALESCE(p_tx_date, CURRENT_DATE), p_activity_type, p_xp_amount, p_shards_amount, p_reference_id, COALESCE(p_note, ''));
  END IF;

  IF p_mastery_points > 0 THEN
    INSERT INTO public.mastery_records (user_id, recorded_date, mastery_points, evidence_summary, reference_id)
    VALUES (p_user_id, COALESCE(p_tx_date, CURRENT_DATE), p_mastery_points, COALESCE(NULLIF(p_note, ''), p_activity_type), p_reference_id)
    ON CONFLICT (user_id, reference_id) WHERE reference_id IS NOT NULL DO NOTHING;
  END IF;

  UPDATE public.profile
  SET
    xp = GREATEST(0, xp + p_xp_amount),
    arix_shards = GREATEST(0, arix_shards + p_shards_amount),
    mastery_points = GREATEST(0, mastery_points + GREATEST(0, p_mastery_points)),
    updated_at = NOW()
  WHERE id = v_profile.id
  RETURNING * INTO v_profile;

  RETURN jsonb_build_object(
    'duplicate', FALSE,
    'xp', v_profile.xp,
    'arix_shards', v_profile.arix_shards,
    'mastery_points', v_profile.mastery_points
  );
END;
$$;

-- 6. ATOMIC POSTGRESQL REWARD CLAIM FUNCTION (PER-USER, ROW-LOCKED, TRANSACTIONAL)
CREATE OR REPLACE FUNCTION public.arix_claim_reward(
  p_user_id UUID,
  p_reward_code TEXT,
  p_name TEXT,
  p_reward_type TEXT,
  p_rarity TEXT,
  p_cost_shards INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profile%ROWTYPE;
BEGIN
  SELECT * INTO v_profile FROM public.profile WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found for user_id %', p_user_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.rewards WHERE user_id = p_user_id AND reward_code = p_reward_code) THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 409, 'error', 'Reward already unlocked.');
  END IF;

  IF v_profile.arix_shards < p_cost_shards THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'status', 400,
      'error', format('Insufficient Arix Shards (%s available, %s required).', v_profile.arix_shards, p_cost_shards)
    );
  END IF;

  INSERT INTO public.rewards (user_id, reward_code, name, reward_type, rarity, equipped)
  VALUES (p_user_id, p_reward_code, p_name, p_reward_type, p_rarity, FALSE);

  IF p_cost_shards > 0 THEN
    INSERT INTO public.xp_transactions (user_id, tx_date, activity_type, xp_amount, shards_amount, reference_id, note)
    VALUES (p_user_id, CURRENT_DATE, 'reward_unlock', 0, -p_cost_shards, 'reward:' || p_reward_code, 'Unlocked ' || p_name);

    UPDATE public.profile
    SET arix_shards = arix_shards - p_cost_shards, updated_at = NOW()
    WHERE id = v_profile.id
    RETURNING * INTO v_profile;
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'reward_code', p_reward_code,
    'remaining_shards', v_profile.arix_shards
  );
END;
$$;

REVOKE ALL ON FUNCTION public.arix_credit_ledger(UUID, DATE, TEXT, INTEGER, INTEGER, INTEGER, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.arix_claim_reward(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arix_credit_ledger(UUID, DATE, TEXT, INTEGER, INTEGER, INTEGER, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.arix_claim_reward(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER) TO service_role;


-- Verification summary query
SELECT
  (SELECT COUNT(*) FROM public.error_taxonomy) AS taxonomy_codes,
  (SELECT COUNT(*) FROM public.world_progress) AS campaign_realms,
  (SELECT COUNT(*) FROM public.achievements) AS total_achievements,
  (SELECT COUNT(*) FROM public.missions) AS weekly_bosses,
  (SELECT COUNT(*) FROM public.exam_blueprints) AS active_blueprints;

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

-- ============================================================================

-- ============================================================================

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
