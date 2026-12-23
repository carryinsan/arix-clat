// ============================================================================
// ARIXCLAT V9 — ISOLATED PREPARATION-AI SERVICE ORCHESTRATOR
// Routes ALL new V9 roles strictly through the user's rotating OpenRouter keys
// (max 7 keys, model nvidia/nemotron-3-ultra-550b-a55b:free).
// NEVER touches api/_lib/groq.js or the user's Groq Analyst key.
// Silently heals malformed JSON / syntax glitches & logs non-secret audit rows.
// ============================================================================

import { callOpenRouterSmart, OPENROUTER_MODEL } from '../openrouter.js';
import { buildRoleSystemPrompt, PREP_AI_PROMPT_VERSION } from './prompts.js';
import { healJsonOutput, normalizeRoleOutput } from './healer.js';

export async function runPreparationAI({
  role,
  userMessage,
  openRouterKeys = [],
  userId = '',
  db = null,
  context = {},
  maxTokens = 1600,
  temperature = 0.25,
  timeoutMs = 24000,
  deadlineMs = null
}) {
  const startedAt = Date.now();
  const systemPrompt = buildRoleSystemPrompt(role);

  const validateResponse = role === 'practice_generator'
    ? (rawContent) => {
        const h = healJsonOutput(rawContent);
        const { normalized } = normalizeRoleOutput('practice_generator', h.data, h.rawText, context);
        return Boolean(normalized && normalized.passage && normalized.passage.length >= 60 && Array.isArray(normalized.items) && normalized.items.length >= 1);
      }
    : null;

  const orRes = await callOpenRouterSmart({
    keys: openRouterKeys,
    userId,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: String(userMessage || '') }
    ],
    maxTokens,
    temperature,
    timeoutMs,
    deadlineMs: deadlineMs || (Date.now() + timeoutMs),
    validateResponse
  });

  const latencyMs = Date.now() - startedAt;

  if (!orRes.ok) {
    // Non-blocking audit log (zero secrets)
    if (db) {
      db.insert('ai_prep_runs', {
        role_name: role,
        prompt_version: PREP_AI_PROMPT_VERSION,
        model_name: OPENROUTER_MODEL,
        key_slot: null,
        output_status: 'fallback',
        healed: false,
        fallback_used: true,
        validation_notes: [String(orRes.error || orRes.reason || 'openrouter_unavailable').slice(0, 120)],
        latency_ms: latencyMs
      }).catch(() => {});
    }
    return {
      ok: false,
      fallback: true,
      role,
      prompt_version: PREP_AI_PROMPT_VERSION,
      model: OPENROUTER_MODEL,
      key_slot: null,
      reason: orRes.error || orRes.reason || 'OpenRouter unavailable',
      data: null,
      markdown: '',
      healed: false,
      validation_notes: [orRes.error || orRes.reason || 'openrouter_unavailable'],
      latency_ms: latencyMs
    };
  }

  // Silent 7-stage JSON healing + schema/taxonomy normalization (never throws)
  const healed = healJsonOutput(orRes.content);
  const { normalized, markdown, notes } = normalizeRoleOutput(role, healed.data, healed.rawText, context);
  const allNotes = [...healed.repairNotes, ...notes];

  if (db) {
    db.insert('ai_prep_runs', {
      role_name: role,
      prompt_version: PREP_AI_PROMPT_VERSION,
      model_name: orRes.model || OPENROUTER_MODEL,
      key_slot: orRes.keySlot ?? orRes.key_slot ?? null,
      output_status: String(normalized?.status || (healed.ok ? 'ok' : 'healed_text')).slice(0, 48),
      healed: Boolean(healed.healed || notes.length > 0),
      fallback_used: false,
      validation_notes: allNotes.slice(0, 12),
      latency_ms: latencyMs
    }).catch(() => {});
  }

  return {
    ok: true,
    fallback: false,
    role,
    prompt_version: PREP_AI_PROMPT_VERSION,
    model: orRes.model || OPENROUTER_MODEL,
    key_slot: orRes.keySlot ?? orRes.key_slot ?? null,
    data: normalized,
    markdown,
    healed: Boolean(healed.healed || notes.length > 0),
    validation_notes: allNotes,
    latency_ms: latencyMs
  };
}
