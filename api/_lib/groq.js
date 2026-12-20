// 3-Key Rotating Groq AI Performance Analyst with Shared Execution Deadline (Vercel 10s Safe)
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

async function callGroqWithKey(apiKey, model, messages, timeoutMs = 4000, maxTokens = 850) {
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
        max_tokens: maxTokens
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const err = new Error(`Groq HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Empty AI response');
    return { content, model, usage: json?.usage || null };
  } finally {
    clearTimeout(timeout);
  }
}

export async function runAnalystQuery({ question, mode = 'qa', telemetry, deadlineMs = Date.now() + 7500 }) {
  const keys = CONFIG.groq.keys;
  if (!keys.length) {
    throw new Error('AI Analyst keys are not configured on the server.');
  }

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

  const startIndex = keyCursor % keys.length;
  keyCursor = (keyCursor + 1) % keys.length;

  let lastError = null;
  // Shared execution deadline: never exceed Vercel's 10s serverless budget across retries
  for (const model of [CONFIG.groq.primaryModel, CONFIG.groq.fallbackModel]) {
    for (let offset = 0; offset < keys.length; offset++) {
      const remaining = deadlineMs - Date.now();
      if (remaining < 1400) {
        lastError = lastError || new Error('Execution deadline reached before retry');
        break;
      }
      const perAttemptTimeout = Math.min(4200, remaining - 500);
      const idx = (startIndex + offset) % keys.length;
      try {
        const result = await callGroqWithKey(keys[idx], model, messages, perAttemptTimeout);
        return {
          ...result,
          keySlot: idx + 1,
          confidence: telemetry?.confidence?.level || 'Low'
        };
      } catch (err) {
        lastError = err;
      }
    }
    if (deadlineMs - Date.now() < 1400) break;
  }

  throw new Error(
    `AI Analyst temporarily unavailable within execution budget (${lastError?.message || 'timeout'}). Deterministic analytics remain 100% active.`
  );
}
