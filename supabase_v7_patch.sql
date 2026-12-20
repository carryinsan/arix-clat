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

SELECT 'ArixCLAT V7 Multi-User Isolation, 403 Fix & Atomic RPCs installed successfully.' AS status;
