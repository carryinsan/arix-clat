// 3-Key Rotating Groq AI Performance Analyst + Built-In Deterministic Evidence Fallback (Zero 500s)
import { CONFIG } from './config.js';

let keyCursor = 0;

const ANALYST_SYSTEM_PROMPT = `You are the ArixCLAT AI Performance Analyst.
STRICT PRODUCT BOUNDARIES:
- You are NOT a tutor, teacher, coaching institute, or question generator. Never generate practice questions or teach subject lessons.
- You NEVER invent numbers, scores, dates, or trends that are not present in the deterministic telemetry JSON provided.
- You NEVER promise or guarantee a future CLAT All-India Rank (AIR) or admission.
- All records are self-reported by the aspirant. Always respect the Data Confidence level (Low / Developing / Strong).
- If data is insufficient (e.g., fewer than 3 comparable mocks or few error entries), state that explicitly rather than fabricating patterns.

MANDATORY 3-PART EVIDENCE STANDARD:
Structure every insight clearly using:
1. **Evidence** — Exact metrics, error codes, mock counts, or dates from the provided JSON.
2. **Interpretation** — Distinguish clearly between direct observations, plausible hypotheses, and confirmed recurring patterns.
3. **Suggested Action** — Concise, strategic next steps using the aspirant's own external books, mock providers, or review routines (never in-app exercises).

Tone: Direct, analytical, intellectually honest, concise, zero sugarcoating, zero motivational fluff.`;

function buildDeterministicAnalystReport({ question = '', mode = 'qa', telemetry = {}, fallbackReason = '' }) {
  const conf = telemetry.confidence || { level: 'Low', reason: 'Limited recorded data.' };
  const cons = telemetry.consistency || {};
  const dims = telemetry.dimensions || {};
  const mocks = Array.isArray(telemetry.recent_mocks) ? telemetry.recent_mocks : [];
  const topErrors = Array.isArray(telemetry.top_errors) ? telemetry.top_errors : [];
  const detectors = Array.isArray(telemetry.detectors) ? telemetry.detectors : [];
  const secBreak = dims.section_breakdown || {};
  const qLower = String(question || '').toLowerCase();

  const activeAlerts = detectors.filter((d) => ['alert', 'warning', 'watch'].includes(String(d.status || '').toLowerCase()));
  const secEntries = Object.entries(secBreak).map(([k, v]) => ({
    key: k,
    accuracy: Number(v?.accuracy ?? 0),
    questions: Number(v?.questions ?? v?.total_questions ?? 0)
  }));
  const weakestSec = secEntries
    .filter((s) => s.questions > 0)
    .sort((a, b) => a.accuracy - b.accuracy)[0];

  const evidenceLines = [
    `- Data Confidence: ${conf.level} (${conf.reason || 'based on self-reported records'}).`,
    `- Consistency: ${cons.active_days ?? 0} total active day(s), ${cons.weekly_pct ?? 0}% weekly rhythm, ${cons.monthly_pct ?? 0}% monthly rhythm, ${cons.streak ?? 0}-day rhythm streak.`,
    `- Practice & Mocks: ${dims.practice_volume ?? 0} logged practice question(s); ${mocks.length} recent mock(s)${mocks.length ? ` (latest: ${mocks[0].name} — ${mocks[0].score}, ${mocks[0].accuracy}% accuracy)` : ''}.`
  ];
  if (topErrors.length) {
    evidenceLines.push(`- Top Recorded Error Codes: ${topErrors.slice(0, 5).map(([c, n]) => `${c} (${n}x)`).join(', ')}.`);
  } else {
    evidenceLines.push('- Top Recorded Error Codes: None logged yet.');
  }
  if (weakestSec) {
    evidenceLines.push(`- Lowest Observed Section Accuracy: ${weakestSec.key.toUpperCase()} at ${weakestSec.accuracy}% across ${weakestSec.questions} question(s).`);
  }
  if (activeAlerts.length) {
    evidenceLines.push(`- Active Analytical Detectors: ${activeAlerts.slice(0, 3).map((a) => `${a.title} (${a.summary})`).join('; ')}.`);
  }

  let interp = '';
  let action = '';

  if (mode === 'weekly_briefing') {
    interp = `Direct observation: Across this week your rhythm stands at ${cons.weekly_pct ?? 0}% with ${mocks.length} recorded mock(s). ${
      topErrors.length
        ? `Your highest-frequency mistake pattern is ${topErrors[0][0]} (${topErrors[0][1]} occurrence(s)).`
        : 'No error patterns have been logged yet, so mistake intelligence is still uncalibrated.'
    }`;
    action = `1) Complete at least 5 active study days next week and log every session in Daily Pulse. 2) Review your top mistake code (${topErrors[0]?.[0] || 'log your next 5 errors first'}) in your external notebook/error register before your next full mock. 3) Run a full mock autopsy within 24 hours of taking your next paper.`;
  } else if (mode === 'monthly_debrief') {
    interp = `Direct observation: Monthly rhythm is ${cons.monthly_pct ?? 0}% across ${cons.active_days ?? 0} active day(s) with target score ${telemetry.target_score ?? 110}. ${
      mocks.length < 3
        ? 'Fewer than 3 comparable full mocks are recorded, so multi-week score velocity cannot yet be confirmed.'
        : `Velocity and accuracy signals are now developing across ${mocks.length} mock(s).`
    }`;
    action = `1) Stabilise weekly full-mock cadence (1 full mock per week under strict 120-minute conditions). 2) Target your weakest section (${weakestSec ? weakestSec.key.toUpperCase() : 'all 5 blueprint sections evenly'}) in external practice sets. 3) Close at least 3 recurring error codes with documented evidence.`;
  } else if (qLower.includes('qt') || qLower.includes('quant')) {
    const qt = secBreak.qt || {};
    interp = `Direct observation: Quantitative Techniques currently shows ${qt.questions ?? qt.total_questions ?? 0} logged question(s)${qt.accuracy ? ` at ${qt.accuracy}% accuracy` : ''}. ${
      (qt.questions ?? qt.total_questions ?? 0) < 30
        ? 'Volume is too low to confirm reliable QT readiness.'
        : 'QT volume is building steadily; compare accuracy against your target score gap.'
    }`;
    action = 'Schedule 2 short timed DI/QT sets (10–12 questions each) from your external CLAT books 3–4 days per week and log both question count and error codes (QT01–QT20).';
  } else if (qLower.includes('weak') || qLower.includes('mistake') || qLower.includes('error')) {
    interp = topErrors.length
      ? `Direct observation: ${topErrors[0][0]} leads your error log (${topErrors[0][1]}x)${weakestSec ? `, and ${weakestSec.key.toUpperCase()} has the lowest recorded accuracy (${weakestSec.accuracy}%)` : ''}. ${conf.level === 'Low' ? 'Treat this as an early hypothesis until more mocks are logged.' : 'This is a recurring pattern worth targeted correction.'}`
      : 'Insufficient error data: no errors are logged yet, so a primary weakness cannot be confirmed without fabricating claims.';
    action = topErrors.length
      ? `Before your next practice block, write a 3-line prevention rule for ${topErrors[0][0]} in your physical notebook and verify whether occurrences drop across your next 2 mocks.`
      : 'Log 5–10 real mistakes from your latest practice sets or mock test in the Error Vault using specific codes (EN/LR/LE/QT/GK) so patterns become measurable.';
  } else {
    interp = mocks.length < 2
      ? `Direct observation: With ${mocks.length} mock(s) and ${cons.active_days ?? 0} active day(s), Data Confidence is ${conf.level}. No long-term improvement trend can be confirmed yet.`
      : `Direct observation: Across ${mocks.length} mock(s) and ${cons.active_days ?? 0} active day(s), your latest mock is ${mocks[0].name} (${mocks[0].score}) with ${cons.weekly_pct ?? 0}% weekly consistency.`;
    action = `Prioritise consistent daily logging, take comparable full-length mocks on a regular cadence, and systematically close your top error code (${topErrors[0]?.[0] || 'log mistakes after each mock'}).`;
  }

  const note = fallbackReason
    ? `\n\n---\n*Generated by ArixCLAT Built-In Deterministic Analyst Engine (${fallbackReason}). Add a free personal Groq API key above to also enable GPT-OSS 120B / 20B prose synthesis.*`
    : '';

  return `1. **Evidence**\n${evidenceLines.join('\n')}\n\n2. **Interpretation**\n${interp}\n\n3. **Suggested Action**\n${action}${note}`;
}

let cachedDiscoveredModel = '';
const NON_CHAT_MODEL_RE = /(whisper|orpheus|tts|guard|safeguard|embed|vision-only)/i;

async function discoverActiveChatModel(apiKey, timeoutMs = 2000) {
  if (cachedDiscoveredModel) return cachedDiscoveredModel;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(1000, timeoutMs));
  try {
    const res = await fetch(CONFIG.groq.modelsUrl || 'https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal
    });
    if (!res.ok) return '';
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    const active = list
      .filter((m) => m && m.id && m.active !== false && !NON_CHAT_MODEL_RE.test(m.id))
      .map((m) => String(m.id));
    const preferred =
      active.find((id) => id === 'openai/gpt-oss-120b') ||
      active.find((id) => id === 'openai/gpt-oss-20b') ||
      active.find((id) => id.includes('gpt-oss')) ||
      active.find((id) => id.includes('qwen')) ||
      active[0] ||
      '';
    if (preferred) cachedDiscoveredModel = preferred;
    return preferred;
  } catch {
    return '';
  } finally {
    clearTimeout(timeout);
  }
}

async function callGroqWithKey(apiKey, model, messages, timeoutMs = 4500, maxTokens = 1400) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(1200, timeoutMs));
  try {
    const res = await fetch(CONFIG.groq.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.25,
        max_completion_tokens: maxTokens
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.error?.code || errJson?.error?.message || '';
      } catch {}
      const err = new Error(`Groq HTTP ${res.status}${detail ? ` (${detail})` : ''}`);
      err.status = res.status;
      err.code = detail;
      throw err;
    }
    const json = await res.json();
    const msg = json?.choices?.[0]?.message || {};
    const content = String(msg.content || '').trim();
    if (!content) throw new Error('Empty AI response');
    return { content, model, usage: json?.usage || null };
  } finally {
    clearTimeout(timeout);
  }
}

export async function runAnalystQuery({
  question,
  mode = 'qa',
  telemetry,
  customApiKey = '',
  deadlineMs = Date.now() + 7500
}) {
  const cleanCustom = String(customApiKey || '').trim();
  const keys = cleanCustom ? [cleanCustom, ...CONFIG.groq.keys] : [...CONFIG.groq.keys];

  const compactTelemetry = JSON.stringify(telemetry);
  let userPrompt = '';
  if (mode === 'weekly_briefing') {
    userPrompt = `Generate a concise Weekly AI Performance Briefing based strictly on this deterministic ArixCLAT telemetry JSON:\n${compactTelemetry}\n\nCover: (1) What happened this week (volume, mocks, consistency), (2) Top recurring mistake or root cause, (3) Strategic priorities for next week. Follow the Evidence / Interpretation / Suggested Action format.`;
  } else if (mode === 'monthly_debrief') {
    userPrompt = `Generate a structured Monthly AI Performance Debrief based strictly on this deterministic ArixCLAT telemetry JSON:\n${compactTelemetry}\n\nCover: Volume, Quality, Biggest Improvement, Most Persistent Weakness, Preparation Imbalance, and Next Month Strategy. Follow the Evidence / Interpretation / Suggested Action format.`;
  } else {
    userPrompt = `Aspirant Question: "${question}"\n\nDeterministic ArixCLAT Telemetry JSON:\n${compactTelemetry}\n\nAnswer directly using the mandatory 3-part Evidence Standard (Evidence, Interpretation, Suggested Action).`;
  }

  const messages = [
    { role: 'system', content: ANALYST_SYSTEM_PROMPT },
    { role: 'user', content: userPrompt }
  ];

  let lastError = null;
  if (keys.length > 0) {
    const startIndex = cleanCustom ? 0 : keyCursor % keys.length;
    if (!cleanCustom) keyCursor = (keyCursor + 1) % keys.length;

    const modelQueue = [
      ...(cachedDiscoveredModel ? [cachedDiscoveredModel] : []),
      CONFIG.groq.primaryModel,
      CONFIG.groq.fallbackModel,
      ...(Array.isArray(CONFIG.groq.extraFallbackModels) ? CONFIG.groq.extraFallbackModels : [])
    ].filter((m, i, arr) => m && arr.indexOf(m) === i);

    let sawModelNotFound = false;
    let workingKeyIdx = -1;

    for (const model of modelQueue) {
      let modelUnavailableOnAllKeys = true;
      for (let offset = 0; offset < keys.length; offset++) {
        const remaining = deadlineMs - Date.now();
        if (remaining < 1400) {
          lastError = lastError || new Error('Execution deadline reached');
          break;
        }
        const perAttemptTimeout = Math.min(4000, remaining - 400);
        const idx = (startIndex + offset) % keys.length;
        try {
          const result = await callGroqWithKey(keys[idx], model, messages, perAttemptTimeout);
          return {
            ...result,
            keySlot: cleanCustom && idx === 0 ? 'personal' : idx + 1,
            fallback: false,
            confidence: telemetry?.confidence?.level || 'Low'
          };
        } catch (err) {
          lastError = err;
          if (err.status === 404 || String(err.code || '').includes('model_not_found')) {
            sawModelNotFound = true;
            workingKeyIdx = idx;
            // Model does not exist on this Groq project — move straight to next model instead of spamming 404s
            break;
          }
          modelUnavailableOnAllKeys = false;
        }
      }
      if (deadlineMs - Date.now() < 1400) break;
      void modelUnavailableOnAllKeys;
    }

    // Self-healing: if configured models returned 404, auto-discover an active chat model from /v1/models
    if (sawModelNotFound && workingKeyIdx >= 0 && deadlineMs - Date.now() > 2200) {
      const discovered = await discoverActiveChatModel(keys[workingKeyIdx], 1800);
      if (discovered && !modelQueue.includes(discovered)) {
        try {
          const result = await callGroqWithKey(
            keys[workingKeyIdx],
            discovered,
            messages,
            Math.min(3500, deadlineMs - Date.now() - 300)
          );
          return {
            ...result,
            keySlot: cleanCustom && workingKeyIdx === 0 ? 'personal' : workingKeyIdx + 1,
            fallback: false,
            confidence: telemetry?.confidence?.level || 'Low'
          };
        } catch (err) {
          lastError = err;
        }
      }
    }
  }

  // Graceful Built-In Deterministic Analyst Fallback (NEVER returns HTTP 500!)
  return {
    content: buildDeterministicAnalystReport({
      question,
      mode,
      telemetry,
      fallbackReason: lastError?.message || 'Groq key inactive'
    }),
    model: 'Deterministic Analyst Engine',
    fallback: true,
    fallback_reason: lastError?.message || 'Groq key inactive',
    usage: null,
    confidence: telemetry?.confidence?.level || 'Low'
  };
}
