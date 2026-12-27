-- ArixCLAT V11 Optional Performance Index Patch (Idempotent)
-- Note: All V11 features store user-isolated JSONB state inside existing public.app_state_store (namespace = 'v11')
-- and work immediately without requiring any schema migration. Run this optional patch for faster V11 lookups.

CREATE INDEX IF NOT EXISTS idx_app_state_store_v11_user_ns
  ON public.app_state_store (user_id, namespace, state_key);

CREATE INDEX IF NOT EXISTS idx_question_logs_mock_skill
  ON public.question_logs (user_id, mock_id, skill_key);

CREATE INDEX IF NOT EXISTS idx_revision_items_user_due
  ON public.revision_items (user_id, state, due_date);

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
