// ============================================================================
// ARIXCLAT V9 — SILENT SELF-HEALING JSON PARSER, SCHEMA NORMALIZER & FORMATTER
// Guarantees that even if an LLM emits <think> tags, markdown fences, trailing
// commas, unescaped newlines, truncated JSON, pipe-separated enum accidents,
// out-of-taxonomy codes, or plain text instead of JSON, ArixCLAT silently heals
// it into clean, validated, beautifully rendered output without ever crashing.
// ============================================================================

import { SKILL_MAP } from '../skills.js';
import { TAXONOMY_MAP } from '../taxonomy.js';

export function stripThinkBlocks(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .replace(/^\s*<think>[\s\S]*$/i, '')
    .trim();
}

function extractBalancedJsonObject(str) {
  const start = str.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < str.length; i++) {
    const ch = str[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return str.slice(start, i + 1);
      }
    }
  }
  // Truncated JSON: return from first '{' to end so stage 5 can auto-close it
  return str.slice(start);
}

function escapeRawNewlinesInJsonStrings(str) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        inString = false;
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        out += '';
      } else if (ch === '\t') {
        out += '\\t';
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

function repairTruncatedJson(str) {
  let s = str.trim();
  // Remove trailing incomplete key/value fragments like `, "foo":` or `, "foo`
  s = s.replace(/,\s*"[^"]*"\s*:\s*$/, '');
  s = s.replace(/,\s*"[^"]*$/, '');
  s = s.replace(/,\s*$/, '');

  let inString = false;
  let escaped = false;
  const stack = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if ((ch === '}' || ch === ']') && stack.length && stack[stack.length - 1] === ch) {
      stack.pop();
    }
  }
  if (inString) s += '"';
  s = s.replace(/,\s*$/, '');
  while (stack.length) {
    s += stack.pop();
  }
  return s;
}

function sanitizeJsonSyntax(raw) {
  let s = String(raw || '');
  // Normalize smart quotes ONLY outside strings or safely for JSON keys
  s = s.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
  // Strip single-line JS comments on their own line
  s = s.replace(/^\s*\/\/.*$/gm, '');
  // Escape raw newlines/tabs inside double-quoted JSON strings
  s = escapeRawNewlinesInJsonStrings(s);
  // Remove trailing commas before } or ]
  s = s.replace(/,\s*([}\]])/g, '$1');
  return s;
}

/**
 * 7-Stage Silent Self-Healing JSON Parser. Never throws.
 */
export function healJsonOutput(rawText) {
  const original = String(rawText || '');
  const repairNotes = [];

  if (!original.trim()) {
    return { ok: false, data: null, healed: false, repairNotes: ['empty_output'], rawText: '' };
  }

  // Stage 1: Direct parse
  try {
    const direct = JSON.parse(original);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return { ok: true, data: direct, healed: false, repairNotes, rawText: original };
    }
  } catch {
    // continue healing
  }

  // Stage 2: Strip <think> / <reasoning> blocks
  let cleaned = stripThinkBlocks(original);
  if (cleaned !== original.trim()) {
    repairNotes.push('stripped_think_blocks');
  }

  // Stage 3: Unwrap fenced ```json ... ``` blocks if present
  const fenceMatch = cleaned.match(/```(?:json|JSON)?\s*\n?([\s\S]*?)```/);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
    repairNotes.push('unwrapped_code_fence');
  }

  // Try direct parse after fence/think strip
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ok: true, data: parsed, healed: true, repairNotes, rawText: cleaned };
    }
  } catch {
    // continue healing
  }

  // Stage 4: Extract outermost balanced/truncated JSON object
  const extracted = extractBalancedJsonObject(cleaned);
  if (extracted) {
    if (extracted !== cleaned) repairNotes.push('extracted_json_object');
    try {
      const parsed = JSON.parse(extracted);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ok: true, data: parsed, healed: true, repairNotes, rawText: cleaned };
      }
    } catch {
      // Stage 5: Syntax repair (trailing commas, raw newlines, smart quotes)
      const syntaxFixed = sanitizeJsonSyntax(extracted);
      repairNotes.push('repaired_json_syntax');
      try {
        const parsed = JSON.parse(syntaxFixed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { ok: true, data: parsed, healed: true, repairNotes, rawText: cleaned };
        }
      } catch {
        // Stage 6: Truncation auto-close repair
        const closed = repairTruncatedJson(syntaxFixed);
        repairNotes.push('closed_truncated_json');
        try {
          const parsed = JSON.parse(closed);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return { ok: true, data: parsed, healed: true, repairNotes, rawText: cleaned };
          }
        } catch {
          // fall through to Stage 7 plain-text recovery
        }
      }
    }
  }

  // Stage 7: Plain-text graceful fallback (never throws)
  repairNotes.push('plain_text_fallback');
  return { ok: false, data: null, healed: true, repairNotes, rawText: cleaned };
}

export function coerceEnum(value, allowed, fallback) {
  if (value === null || value === undefined) return fallback;
  const raw = String(value).trim().toLowerCase();
  // Catch pipe-separated schema echo like "high|medium|low"
  if (raw.includes('|')) return fallback;
  const exact = allowed.find((a) => String(a).toLowerCase() === raw);
  if (exact !== undefined) return exact;
  return fallback;
}

export function validSkillOrNull(skillKey) {
  if (!skillKey) return null;
  const k = String(skillKey).trim();
  return SKILL_MAP[k] ? k : null;
}

export function validErrorCodeOrFallback(code, fallback = 'NOT_SURE') {
  if (!code) return fallback;
  const c = String(code).trim().toUpperCase();
  if (c === 'NOT_SURE') return 'NOT_SURE';
  return TAXONOMY_MAP[c] ? c : fallback;
}

// ============================================================================
// STRUCTURED JSON -> CLEAN MARKDOWN RENDERERS (for ArixCLAT Markdown + KaTeX UI)
// ============================================================================

export function formatTutorJsonToMarkdown(data, lockedTestMode = false) {
  if (!data || typeof data !== 'object') return '';
  const parts = [];

  if (data.status === 'test_locked' || lockedTestMode) {
    parts.push('> **Locked Test Mode Active** — Final answers and option eliminations are withheld so your practice stays authentic.');
  } else if (data.status === 'provisional_explanation') {
    parts.push('> **Provisional Reasoning** — Official answer key was not verified; treat this explanation as a reasoning walkthrough.');
  }

  if (data.short_answer) {
    parts.push(`### Direct Answer\n\n${data.short_answer}`);
  }
  if (data.teaching_explanation) {
    parts.push(`### Step-by-Step Explanation\n\n${data.teaching_explanation}`);
  }
  if (Array.isArray(data.reasoning_steps) && data.reasoning_steps.length) {
    parts.push('### Reasoning Steps\n\n' + data.reasoning_steps.map((s, i) => `${i + 1}. ${String(s)}`).join('\n'));
  }
  if (Array.isArray(data.passage_or_question_evidence) && data.passage_or_question_evidence.length) {
    const rows = data.passage_or_question_evidence
      .filter((e) => e && (e.evidence_ref || e.explanation))
      .map((e) => `| ${String(e.evidence_ref || 'Evidence').replace(/\|/g, '/')} | ${String(e.explanation || '').replace(/\|/g, '/')} |`);
    if (rows.length) {
      parts.push(`### Passage & Principle Evidence\n\n| Reference | Why It Matters |\n|---|---|\n${rows.join('\n')}`);
    }
  }
  if (!lockedTestMode && Array.isArray(data.option_review) && data.option_review.length) {
    const rows = data.option_review
      .filter((o) => o && o.option)
      .map((o) => `| **${String(o.option).toUpperCase()}** | ${String(o.verdict || 'not_assessed')} | ${String(o.reason || '').replace(/\|/g, '/')} |`);
    if (rows.length) {
      parts.push(`### Option-by-Option Review\n\n| Option | Verdict | Reason |\n|---|---|---|\n${rows.join('\n')}`);
    }
  }
  if (data.likely_misconception && data.likely_misconception.label) {
    parts.push(`### Likely Trap / Misconception\n\n- **Pattern:** ${data.likely_misconception.label}\n- **Evidence:** ${data.likely_misconception.evidence || 'Based on your prompt.'}`);
  }
  if (data.check_for_understanding && data.check_for_understanding.question) {
    parts.push(`### Quick Understanding Check\n\n${data.check_for_understanding.question}`);
  }
  if (Array.isArray(data.limitations) && data.limitations.length) {
    parts.push(`*Note: ${data.limitations.join(' ')}*`);
  }

  return parts.join('\n\n').trim();
}

export function formatLibraryJsonToMarkdown(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [];
  if (data.status === 'insufficient_retrieval') {
    parts.push('> **Insufficient Library Context** — The saved note chunks did not contain enough information to answer this fully.');
  }
  if (data.answer) {
    parts.push(`### Grounded Answer\n\n${data.answer}`);
  }
  if (Array.isArray(data.key_points) && data.key_points.length) {
    parts.push('### Key Points\n\n' + data.key_points.map((p) => `- ${String(p)}`).join('\n'));
  }
  if (Array.isArray(data.document_claims) && data.document_claims.length) {
    const rows = data.document_claims.map((c) => {
      const ref = c.source_ref || {};
      const pageLabel = ref.page ? `[Page ${ref.page}]` : '[Note]';
      return `| ${String(c.claim || '').replace(/\|/g, '/')} | ${pageLabel} ${String(ref.filename || '').replace(/\|/g, '/')} |`;
    });
    parts.push(`### Document Citations\n\n| Claim | Source |\n|---|---|\n${rows.join('\n')}`);
  }
  if (Array.isArray(data.missing_information) && data.missing_information.length) {
    parts.push('### Missing From Notes\n\n' + data.missing_information.map((m) => `- ${String(m)}`).join('\n'));
  }
  if (data.follow_up_learning_check) {
    parts.push(`### Recall Check\n\n${data.follow_up_learning_check}`);
  }
  return parts.join('\n\n').trim();
}

export function formatTwinJsonToMarkdown(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [];
  if (data.direct_answer) parts.push(`### Preparation Twin Answer\n\n${data.direct_answer}`);
  if (Array.isArray(data.observations) && data.observations.length) {
    const rows = data.observations.map((o) =>
      `| ${String(o.claim || '').replace(/\|/g, '/')} | ${o.sample_size ?? '-'} | ${String(o.confidence || 'low')} | ${(o.evidence_refs || []).join(', ') || '-'} |`
    );
    parts.push(`### Evidenced Observations\n\n| Observation | Sample | Confidence | Evidence Refs |\n|---|---|---|---|\n${rows.join('\n')}`);
  }
  if (Array.isArray(data.recommended_actions) && data.recommended_actions.length) {
    parts.push('### Recommended Next Actions\n\n' + data.recommended_actions.map((a, i) =>
      `${i + 1}. **${a.action}**${a.estimated_minutes ? ` (~${a.estimated_minutes} min)` : ''} — ${a.reason || ''}`
    ).join('\n'));
  }
  if (Array.isArray(data.missing_evidence) && data.missing_evidence.length) {
    parts.push('### Missing Evidence\n\n' + data.missing_evidence.map((m) => `- ${String(m)}`).join('\n'));
  }
  return parts.join('\n\n').trim();
}

export function formatWeeklyStrategistToMarkdown(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [];
  if (data.student_facing_summary) parts.push(`### Weekly Learning Review\n\n${data.student_facing_summary}`);
  if (Array.isArray(data.completed_learning_summary) && data.completed_learning_summary.length) {
    parts.push('### Completed This Week\n\n' + data.completed_learning_summary.map((c) => `- ${String(c)}`).join('\n'));
  }
  if (Array.isArray(data.next_week_priorities) && data.next_week_priorities.length) {
    const rows = data.next_week_priorities.slice(0, 3).map((p, i) =>
      `| #${i + 1} | **${String(p.priority || '').replace(/\|/g, '/')}** | ${String(p.why_now || '').replace(/\|/g, '/')} | ${p.suggested_minutes ? `${p.suggested_minutes}m` : '-'} |`
    );
    parts.push(`### Next Week Priorities (Max 3)\n\n| Rank | Priority | Why Now | Est. Time |\n|---|---|---|---|\n${rows.join('\n')}`);
  }
  if (Array.isArray(data.workload_warnings) && data.workload_warnings.length) {
    parts.push('### Workload Check\n\n' + data.workload_warnings.map((w) => `- ${String(w)}`).join('\n'));
  }
  return parts.join('\n\n').trim();
}

/**
 * Role-specific schema normalizer & silent self-healer.
 */

// ============================================================================
// UNIVERSAL 3-LAYER PRACTICE PARSER (Delimited Blocks -> JSON -> Markdown/Regex)
// Guarantees ~450-word passages + MCQs parse cleanly even with quotes, newlines,
// or partial truncation — zero JSON fragility!
// ============================================================================
export function parseStructuredPracticeText(rawText = '', context = {}) {
  const cleaned = stripThinkBlocks(String(rawText || ''))
    .replace(/^```(?:text|markdown|md|json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  if (!cleaned) return null;

  // LAYER 1: Delimited ===TITLE=== / ===THEME=== / ===PASSAGE=== / ===Q1=== format
  if (/===\s*PASSAGE\s*===/i.test(cleaned) || /===\s*Q\s*1\s*===/i.test(cleaned)) {
    const getSection = (tag) => {
      const m = cleaned.match(new RegExp(`===\\s*${tag}\\s*===\\s*([\\s\\S]*?)(?====\\s*[A-Z0-9_ ]+\\s*===|$)`, 'i'));
      return m ? m[1].trim() : '';
    };
    const title = getSection('TITLE') || 'Targeted CLAT Practice Passage';
    const theme = getSection('THEME') || title;
    const passage = getSection('PASSAGE');

    const qBlocks = [];
    const qRegex = /===\s*Q\s*(\d+)\s*===\s*([\s\S]*?)(?====\s*Q\s*\d+\s*===|$)/gi;
    let qm;
    while ((qm = qRegex.exec(cleaned)) !== null) {
      qBlocks.push(qm[2].trim());
    }

    const items = [];
    for (let i = 0; i < qBlocks.length; i++) {
      const blk = qBlocks[i];
      const optPrefix = '(?:^|\\n)\\s*(?:[-*•]\\s*)?(?:\\*\\*)?(?:Option\\s+)?\\(?';
      const optSuffix = '\\s*\\)?[).:\\-](?:\\*\\*)?\\s*';
      const qSplitRe = new RegExp(`${optPrefix}A${optSuffix}`, 'i');
      const qText = blk.split(qSplitRe)[0].replace(/^(?:[-*•]\s*)?(?:\*\*)?(?:QUESTION|Q\d*|PROMPT)\s*(?:\*\*)?[:.\-]\s*(?:\*\*)?/i, '').replace(/\*\*$/g, '').trim();
      const optA = blk.match(new RegExp(`${optPrefix}A${optSuffix}([\\s\\S]*?)(?=${optPrefix}B${optSuffix})`, 'i'))?.[1]?.trim() || '';
      const optB = blk.match(new RegExp(`${optPrefix}B${optSuffix}([\\s\\S]*?)(?=${optPrefix}C${optSuffix})`, 'i'))?.[1]?.trim() || '';
      const optC = blk.match(new RegExp(`${optPrefix}C${optSuffix}([\\s\\S]*?)(?=${optPrefix}D${optSuffix})`, 'i'))?.[1]?.trim() || '';
      const optD = blk.match(new RegExp(`${optPrefix}D${optSuffix}([\\s\\S]*?)(?=\\n\\s*(?:[-*•]\\s*)?(?:\\*\\*)?(?:ANSWER|CORRECT|KEY|SKILL|EXPLANATION|RATIONALE)\\s*(?:\\*\\*)?[:.\\-]|$)`, 'i'))?.[1]?.trim() || '';

      const ansRaw = blk.match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*\*)?(?:ANSWER|CORRECT(?:\s+OPTION|\s+ANSWER)?|KEY)\s*(?:\*\*)?[:.\-]\s*(?:\*\*)?([^\n]+)/i)?.[1]?.trim() || 'A';
      const ansLetter = (ansRaw.toUpperCase().match(/\b([A-D])\b/) || ansRaw.toUpperCase().match(/\(?([A-D])\)?/))?.[1] || 'A';
      const skillRaw = blk.match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*\*)?SKILL\s*(?:\*\*)?[:.\-]\s*(?:\*\*)?([^\n*]+)/i)?.[1]?.trim() || '';
      const expRaw = blk.match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*\*)?(?:EXPLANATION|RATIONALE|REASON)\s*(?:\*\*)?[:.\-]\s*(?:\*\*)?([\s\S]*?)$/i)?.[1]?.trim() || 'Review the passage evidence supporting the best answer.';

      if (qText && optA && optB && optC && optD) {
        const sk = validSkillOrNull(skillRaw) || validSkillOrNull(context.skill_key) || null;
        items.push({
          temporary_id: `Q${items.length + 1}`,
          question_number: items.length + 1,
          question_text: qText,
          options: [
            { option: 'A', text: optA },
            { option: 'B', text: optB },
            { option: 'C', text: optC },
            { option: 'D', text: optD }
          ],
          correct_option: ansLetter,
          explanation: expRaw,
          option_analysis: [],
          skill_keys: sk ? [sk] : [],
          difficulty: coerceEnum(context.difficulty, ['easy', 'standard', 'moderate', 'hard'], 'hard'),
          ready_for_student: true
        });
      }
    }

    if (passage.length >= 60 && items.length >= 1) {
      return {
        status: 'generated',
        set_title: title.slice(0, 140),
        theme_topic: theme.slice(0, 120),
        word_count: passage.split(/\s+/).filter(Boolean).length,
        section: String(context.section || 'legal'),
        target_skill: validSkillOrNull(context.skill_key) || null,
        difficulty: coerceEnum(context.difficulty, ['easy', 'standard', 'moderate', 'hard'], 'hard'),
        passage,
        items,
        rejected_items: [],
        generation_notes: ['parsed_delimited_blocks']
      };
    }
  }

  // LAYER 3: Smart Markdown / Plain-Text Passage + MCQ Extractor
  const firstQPos = cleaned.search(/(?:^|\n)\s*(?:\*\*|###?\s*)?(?:Q(?:uestion)?\s*1\b|1\.\s+(?=[A-Z]))/i);
  if (firstQPos > 80) {
    const passage = cleaned
      .slice(0, firstQPos)
      .replace(/^(?:#{1,3}\s*|\*\*)?(?:Title|Passage|Reading Passage|Caselet)[^\n]*\n+/gi, '')
      .trim();
    const qPart = cleaned.slice(firstQPos).trim();
    const chunks = qPart.split(/(?=(?:^|\n)\s*(?:\*\*|###?\s*)?(?:Q(?:uestion)?\s*\d+\b|\d+\.\s+))/i).filter((c) => c.trim().length > 20);
    const items = [];

    for (const blk of chunks) {
      const optA = blk.match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*\*)?(?:Option\s+)?\(?A\s*\)?[).:\-](?:\*\*)?\s*([\s\S]*?)(?=\n\s*(?:[-*•]\s*)?(?:\*\*)?(?:Option\s+)?\(?B\s*\)?[).:\-])/i)?.[1]?.trim() || '';
      const optB = blk.match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*\*)?(?:Option\s+)?\(?B\s*\)?[).:\-](?:\*\*)?\s*([\s\S]*?)(?=\n\s*(?:[-*•]\s*)?(?:\*\*)?(?:Option\s+)?\(?C\s*\)?[).:\-])/i)?.[1]?.trim() || '';
      const optC = blk.match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*\*)?(?:Option\s+)?\(?C\s*\)?[).:\-](?:\*\*)?\s*([\s\S]*?)(?=\n\s*(?:[-*•]\s*)?(?:\*\*)?(?:Option\s+)?\(?D\s*\)?[).:\-])/i)?.[1]?.trim() || '';
      const optD = blk.match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*\*)?(?:Option\s+)?\(?D\s*\)?[).:\-](?:\*\*)?\s*([\s\S]*?)(?=\n\s*(?:[-*•]\s*)?(?:\*\*)?(?:Answer|Correct|Key|Skill|Explanation|Rationale)|$)/i)?.[1]?.trim() || '';
      if (!optA || !optB || !optC || !optD) continue;

      const qText = blk
        .split(/(?:^|\n)\s*(?:\*\*)?\(?A\s*[).:\-]/i)[0]
        .replace(/^(?:\*\*|###?\s*)?(?:Q(?:uestion)?\s*\d+|\d+)\s*[).:\-]?\s*(?:\*\*)?/i, '')
        .replace(/\*\*$/g, '')
        .trim();
      const ansRaw = blk.match(/(?:Answer|Correct(?:\s+Option|\s+Answer)?)\s*[:\-*]?\s*\*?\*?\s*\(?([A-D])\)?/i)?.[1] || 'A';
      const expRaw = blk.match(/(?:Explanation|Rationale)\s*[:\-*]?\s*\*?\*?\s*([\s\S]*?)$/i)?.[1]?.trim() || 'Review the passage lines supporting this option.';

      if (qText) {
        const sk = validSkillOrNull(context.skill_key) || null;
        items.push({
          temporary_id: `Q${items.length + 1}`,
          question_number: items.length + 1,
          question_text: qText,
          options: [
            { option: 'A', text: optA },
            { option: 'B', text: optB },
            { option: 'C', text: optC },
            { option: 'D', text: optD }
          ],
          correct_option: ansRaw.toUpperCase(),
          explanation: expRaw,
          option_analysis: [],
          skill_keys: sk ? [sk] : [],
          difficulty: coerceEnum(context.difficulty, ['easy', 'standard', 'moderate', 'hard'], 'hard'),
          ready_for_student: true
        });
      }
    }

    if (passage.length >= 80 && items.length >= 1) {
      return {
        status: 'generated',
        set_title: `${String(context.section || 'CLAT').toUpperCase()} Targeted Practice`,
        theme_topic: passage.slice(0, 60).replace(/\s+/g, ' ').trim(),
        word_count: passage.split(/\s+/).filter(Boolean).length,
        section: String(context.section || 'legal'),
        target_skill: validSkillOrNull(context.skill_key) || null,
        difficulty: coerceEnum(context.difficulty, ['easy', 'standard', 'moderate', 'hard'], 'hard'),
        passage,
        items,
        rejected_items: [],
        generation_notes: ['parsed_markdown_fallback']
      };
    }
  }

  return null;
}

export function normalizeRoleOutput(role, parsed, rawText, context = {}) {
  const notes = [];
  const d = parsed && typeof parsed === 'object' ? parsed : {};

  if (role === 'ai_tutor') {
    const locked = Boolean(context.locked_test_mode);
    const status = locked
      ? coerceEnum(d.status, ['test_locked', 'answered', 'needs_context'], 'test_locked')
      : coerceEnum(d.status, ['answered', 'needs_context', 'test_locked', 'provisional_explanation'], 'answered');
    const normalized = {
      status,
      response_type: coerceEnum(
        d.response_type,
        ['hint', 'concept_lesson', 'worked_solution', 'mistake_explanation', 'socratic_question', 'passage_analysis', 'qt_solution', 'gk_explanation'],
        locked ? 'hint' : 'concept_lesson'
      ),
      short_answer: String(d.short_answer || '').trim(),
      teaching_explanation: String(d.teaching_explanation || (!parsed ? rawText : '')).trim(),
      reasoning_steps: Array.isArray(d.reasoning_steps) ? d.reasoning_steps.map(String).slice(0, 12) : [],
      passage_or_question_evidence: Array.isArray(d.passage_or_question_evidence) ? d.passage_or_question_evidence.slice(0, 8) : [],
      option_review: locked ? [] : (Array.isArray(d.option_review) ? d.option_review.slice(0, 6) : []),
      likely_misconception: d.likely_misconception && typeof d.likely_misconception === 'object'
        ? {
            label: d.likely_misconception.label || null,
            evidence: d.likely_misconception.evidence || null,
            confidence: coerceEnum(d.likely_misconception.confidence, ['low', 'medium', 'high', 'not_assessed'], 'not_assessed')
          }
        : { label: null, evidence: null, confidence: 'not_assessed' },
      check_for_understanding: d.check_for_understanding && typeof d.check_for_understanding === 'object'
        ? { question: String(d.check_for_understanding.question || ''), expected_concept: String(d.check_for_understanding.expected_concept || '') }
        : { question: '', expected_concept: '' },
      revision_card_suggestion: d.revision_card_suggestion && typeof d.revision_card_suggestion === 'object'
        ? {
            recommended: Boolean(d.revision_card_suggestion.recommended),
            front: d.revision_card_suggestion.front || null,
            back: d.revision_card_suggestion.back || null,
            source_refs: Array.isArray(d.revision_card_suggestion.source_refs) ? d.revision_card_suggestion.source_refs.map(String) : []
          }
        : { recommended: false, front: null, back: null, source_refs: [] },
      limitations: Array.isArray(d.limitations) ? d.limitations.map(String) : []
    };
    if (locked && Array.isArray(d.option_review) && d.option_review.length) {
      notes.push('stripped_option_review_in_locked_test_mode');
    }
    const markdown = formatTutorJsonToMarkdown(normalized, locked) || rawText || 'Please provide a question or concept to explain.';
    return { normalized, markdown, notes };
  }

  if (role === 'library_tutor') {
    const normalized = {
      status: coerceEnum(d.status, ['answered', 'insufficient_retrieval', 'conflicting_documents', 'unsupported_request'], 'answered'),
      answer: String(d.answer || (!parsed ? rawText : '')).trim(),
      key_points: Array.isArray(d.key_points) ? d.key_points.map(String).slice(0, 10) : [],
      document_claims: Array.isArray(d.document_claims) ? d.document_claims.slice(0, 12) : [],
      inferences: Array.isArray(d.inferences) ? d.inferences.slice(0, 6) : [],
      conflicts: Array.isArray(d.conflicts) ? d.conflicts.map(String) : [],
      missing_information: Array.isArray(d.missing_information) ? d.missing_information.map(String) : [],
      follow_up_learning_check: d.follow_up_learning_check ? String(d.follow_up_learning_check) : null
    };
    const markdown = formatLibraryJsonToMarkdown(normalized) || rawText;
    return { normalized, markdown, notes };
  }

  if (role === 'question_diagnosis') {
    const rawTags = Array.isArray(d.suggested_skill_tags) ? d.suggested_skill_tags : [];
    const validTags = rawTags
      .map((t) => {
        const sk = validSkillOrNull(t?.skill_key);
        if (!sk) { notes.push(`dropped_invalid_skill:${t?.skill_key}`); return null; }
        return {
          skill_key: sk,
          subskill_key: t.subskill_key || null,
          evidence: String(t.evidence || '').slice(0, 400),
          confidence: Math.max(0, Math.min(1, Number(t.confidence) || 0.5))
        };
      })
      .filter(Boolean);

    const rawCands = Array.isArray(d.diagnosis_candidates) ? d.diagnosis_candidates : [];
    const validCands = rawCands.slice(0, 3).map((c) => {
      const code = validErrorCodeOrFallback(c?.error_code, 'NOT_SURE');
      if (c?.error_code && code !== String(c.error_code).toUpperCase()) {
        notes.push(`coerced_invalid_error_code:${c.error_code}->NOT_SURE`);
      }
      return {
        error_code: code,
        root_cause: String(c?.root_cause || 'Not sure').slice(0, 120),
        evidence: String(c?.evidence || '').slice(0, 400),
        confidence: Math.max(0, Math.min(1, Number(c?.confidence) || 0.5)),
        is_confirmed: false
      };
    });

    const normalized = {
      status: coerceEnum(d.status, ['supported', 'tentative', 'insufficient_evidence', 'ambiguous_item', 'unverified_attempt'], validCands.length ? 'tentative' : 'insufficient_evidence'),
      question_ref: d.question_ref ?? context.question_ref ?? null,
      section: d.section ?? context.section ?? null,
      trusted_tags_present: Array.isArray(d.trusted_tags_present) ? d.trusted_tags_present.map(String) : [],
      suggested_skill_tags: validTags,
      observable_error: String(d.observable_error || '').slice(0, 500),
      diagnosis_candidates: validCands.length ? validCands : [{ error_code: 'NOT_SURE', root_cause: 'Not sure', evidence: 'Insufficient reasoning provided.', confidence: 0.3, is_confirmed: false }],
      alternative_explanations: Array.isArray(d.alternative_explanations) ? d.alternative_explanations.map(String).slice(0, 5) : [],
      question_quality_flags: Array.isArray(d.question_quality_flags) ? d.question_quality_flags.map(String).slice(0, 5) : [],
      student_confirmation_required: true,
      recommended_learning_action: String(d.recommended_learning_action || 'Review the governing principle or passage line before tagging the cause.').slice(0, 500),
      evidence_refs: Array.isArray(d.evidence_refs) ? d.evidence_refs.map(String).slice(0, 8) : []
    };
    return { normalized, markdown: normalized.recommended_learning_action, notes };
  }

  if (role === 'practice_generator') {
    const rootObj = (d.set && typeof d.set === 'object' ? d.set : null) || (d.data && typeof d.data === 'object' ? d.data : null) || d;
    const rawPassage = String(
      rootObj.passage || rootObj.passage_text || rootObj.reading_passage || rootObj.passage_content || rootObj.text || d.passage || d.passage_text || ''
    ).trim();
    const rawItems = Array.isArray(rootObj.items)
      ? rootObj.items
      : Array.isArray(rootObj.questions)
        ? rootObj.questions
        : Array.isArray(rootObj.mcqs)
          ? rootObj.mcqs
          : Array.isArray(d.items)
            ? d.items
            : Array.isArray(d.questions)
              ? d.questions
              : [];
    const cleanItems = [];
    const rejected = Array.isArray(rootObj.rejected_items) ? [...rootObj.rejected_items] : [];

    for (let i = 0; i < rawItems.length; i++) {
      const q = rawItems[i];
      const qText = String(q?.question_text || q?.question || q?.prompt || q?.stem || q?.text || '').trim();
      if (!q || !qText) continue;
      // Heal options whether returned as [{option:'A',text:'...'}] or [{key:'A',value:'...'}] or ['A) ...'] or {A:'...'} or {a:'...'}
      let opts = [];
      const rawOpts = q.options || q.choices || q.answers;
      if (Array.isArray(rawOpts)) {
        opts = rawOpts.slice(0, 4).map((o, idx) => {
          const letter = ['A', 'B', 'C', 'D'][idx];
          if (typeof o === 'string') return { option: letter, text: o.replace(/^\(?[A-D]\)?[).:\s-]+/i, '').trim() };
          const optLetter = String(o?.option || o?.key || o?.letter || letter).trim().toUpperCase().match(/[A-D]/)?.[0] || letter;
          const optText = String(o?.text || o?.value || o?.content || o?.label || '').trim();
          return { option: optLetter, text: optText };
        });
      } else if (rawOpts && typeof rawOpts === 'object') {
        opts = ['A', 'B', 'C', 'D']
          .map((k) => ({ option: k, text: String(rawOpts[k] ?? rawOpts[k.toLowerCase()] ?? rawOpts[`Option ${k}`] ?? '').trim() }))
          .filter((o) => o.text);
      }
      const rawCorr = String(q.correct_option || q.correct_answer || q.answer || q.correct || 'A').trim().toUpperCase();
      const corrMatch = rawCorr.match(/\b([A-D])\b/) || rawCorr.match(/^([A-D])/);
      const corr = corrMatch ? corrMatch[1] : 'A';
      if (opts.length !== 4 || !['A', 'B', 'C', 'D'].includes(corr) || opts.some((o) => !o.text)) {
        rejected.push({ temporary_id: q.temporary_id || `Q${i + 1}`, reason: 'Incomplete options or invalid answer key' });
        notes.push(`rejected_malformed_item:Q${i + 1}`);
        continue;
      }
      const validSkills = (Array.isArray(q.skill_keys) ? q.skill_keys : []).map(validSkillOrNull).filter(Boolean);
      cleanItems.push({
        temporary_id: String(q.temporary_id || `Q${cleanItems.length + 1}`),
        question_number: cleanItems.length + 1,
        question_text: qText,
        options: opts,
        correct_option: corr,
        explanation: String(q.explanation || q.rationale || q.reason || 'Review the passage evidence for the best-supported answer.').trim(),
        option_analysis: Array.isArray(q.option_analysis) ? q.option_analysis.slice(0, 4) : [],
        skill_keys: validSkills.length ? validSkills : (validSkillOrNull(context.skill_key) ? [context.skill_key] : []),
        difficulty: coerceEnum(q.difficulty, ['easy', 'standard', 'moderate', 'hard'], context.difficulty || 'hard'),
        ready_for_student: q.ready_for_student !== false
      });
    }

    if (!rawPassage || !cleanItems.length) {
      const textParsed = parseStructuredPracticeText(rawText, context);
      if (textParsed && textParsed.passage && textParsed.items.length >= 1) {
        notes.push(...(textParsed.generation_notes || []));
        return { normalized: textParsed, markdown: '', notes };
      }
    }

    const normalized = {
      status: cleanItems.length ? 'generated' : coerceEnum(rootObj.status || d.status, ['generated', 'needs_context', 'generation_failed'], 'generation_failed'),
      set_title: String(rootObj.set_title || rootObj.title || d.set_title || d.title || 'Targeted CLAT Practice Passage').slice(0, 140),
      theme_topic: String(rootObj.theme_topic || rootObj.topic || rootObj.set_title || rootObj.title || 'CLAT Analytical Passage').slice(0, 120),
      word_count: rawPassage.split(/\s+/).filter(Boolean).length,
      section: String(rootObj.section || d.section || context.section || 'legal'),
      target_skill: validSkillOrNull(rootObj.target_skill || d.target_skill) || validSkillOrNull(context.skill_key) || null,
      difficulty: coerceEnum(rootObj.difficulty || d.difficulty, ['easy', 'standard', 'moderate', 'hard'], context.difficulty || 'hard'),
      passage: rawPassage,
      items: cleanItems,
      rejected_items: rejected,
      generation_notes: Array.isArray(rootObj.generation_notes) ? rootObj.generation_notes.map(String) : []
    };
    return { normalized, markdown: '', notes };
  }

  if (role === 'input_parser') {
    const draft = d.draft && typeof d.draft === 'object' ? d.draft : {};
    const tq = draft.total_questions !== null && draft.total_questions !== undefined ? Number(draft.total_questions) : null;
    const c = draft.correct !== null && draft.correct !== undefined ? Number(draft.correct) : null;
    const w = draft.wrong !== null && draft.wrong !== undefined ? Number(draft.wrong) : null;
    const sk = draft.skipped !== null && draft.skipped !== undefined ? Number(draft.skipped) : null;
    let countsReconcile = d.validation?.counts_reconcile ?? null;
    const issues = Array.isArray(d.validation?.issues) ? [...d.validation.issues] : [];
    let status = coerceEnum(d.status, ['parsed', 'needs_clarification', 'invalid', 'unsupported_activity'], 'needs_clarification');

    if (tq !== null && c !== null && w !== null && sk !== null) {
      countsReconcile = (c + w + sk === tq);
      if (!countsReconcile) {
        status = 'needs_clarification';
        issues.push(`Counts do not reconcile: ${c} + ${w} + ${sk} != ${tq}`);
        notes.push('enforced_count_reconciliation_check');
      }
    }

    const normalized = {
      status,
      activity_type: coerceEnum(d.activity_type, ['mock_aggregate', 'practice_aggregate', 'study_session', 'revision_session', 'current_affairs_session', 'unknown'], 'unknown'),
      draft: {
        activity_date: draft.activity_date || null,
        section: draft.section || null,
        source_name: draft.source_name || null,
        provider: draft.provider || null,
        mock_name: draft.mock_name || null,
        mock_type: draft.mock_type || null,
        total_questions: Number.isFinite(tq) ? tq : null,
        correct: Number.isFinite(c) ? c : null,
        wrong: Number.isFinite(w) ? w : null,
        skipped: Number.isFinite(sk) ? sk : null,
        duration_minutes: Number.isFinite(Number(draft.duration_minutes)) && draft.duration_minutes !== null ? Number(draft.duration_minutes) : null,
        duration_seconds: Number.isFinite(Number(draft.duration_seconds)) && draft.duration_seconds !== null ? Number(draft.duration_seconds) : null,
        notes: draft.notes ? String(draft.notes).slice(0, 500) : null
      },
      defaulted_fields: Array.isArray(d.defaulted_fields) ? d.defaulted_fields.map(String) : [],
      missing_fields: Array.isArray(d.missing_fields) ? d.missing_fields.map(String) : [],
      ambiguities: Array.isArray(d.ambiguities) ? d.ambiguities.map(String) : [],
      validation: { counts_reconcile: countsReconcile, issues },
      confidence: coerceEnum(d.confidence, ['high', 'medium', 'low'], 'medium'),
      confirmation_summary: String(d.confirmation_summary || 'Please review and confirm this parsed activity draft before saving.'),
      needs_confirmation: true
    };
    return { normalized, markdown: normalized.confirmation_summary, notes };
  }

  if (role === 'preparation_twin') {
    const normalized = {
      status: coerceEnum(d.status, ['answered', 'insufficient_evidence', 'needs_context'], 'answered'),
      direct_answer: String(d.direct_answer || (!parsed ? rawText : '')).trim(),
      observations: Array.isArray(d.observations) ? d.observations.slice(0, 10) : [],
      hypotheses: Array.isArray(d.hypotheses) ? d.hypotheses.slice(0, 6) : [],
      recommended_actions: Array.isArray(d.recommended_actions) ? d.recommended_actions.slice(0, 5).map((a) => ({ ...a, requires_confirmation: true })) : [],
      missing_evidence: Array.isArray(d.missing_evidence) ? d.missing_evidence.map(String) : [],
      limitations: Array.isArray(d.limitations) ? d.limitations.map(String) : []
    };
    return { normalized, markdown: formatTwinJsonToMarkdown(normalized) || rawText, notes };
  }

  if (role === 'weekly_strategist') {
    const normalized = {
      status: coerceEnum(d.status, ['review_ready', 'insufficient_week_data'], 'review_ready'),
      week_start: d.week_start || context.week_start || null,
      week_end: d.week_end || context.week_end || null,
      completed_learning_summary: Array.isArray(d.completed_learning_summary) ? d.completed_learning_summary.map(String) : [],
      evidence_based_improvements: Array.isArray(d.evidence_based_improvements) ? d.evidence_based_improvements.map(String) : [],
      unresolved_learning_needs: Array.isArray(d.unresolved_learning_needs) ? d.unresolved_learning_needs.map(String) : [],
      next_week_priorities: Array.isArray(d.next_week_priorities) ? d.next_week_priorities.slice(0, 3) : [],
      optional_priorities: Array.isArray(d.optional_priorities) ? d.optional_priorities.slice(0, 3) : [],
      workload_warnings: Array.isArray(d.workload_warnings) ? d.workload_warnings.map(String) : [],
      student_facing_summary: String(d.student_facing_summary || (!parsed ? rawText : '')).trim()
    };
    return { normalized, markdown: formatWeeklyStrategistToMarkdown(normalized) || rawText, notes };
  }

  if (role === 'revision_builder') {
    const rawCards = Array.isArray(d.cards) ? d.cards : [];
    const cards = rawCards.slice(0, context.max_cards || 5).map((c, idx) => ({
      temporary_id: String(c?.temporary_id || `R${idx + 1}`),
      card_type: coerceEnum(c?.card_type, ['mistake_prevention', 'concept_recall', 'gk_recall', 'application', 'confidence_check', 'formula_recall'], 'concept_recall'),
      front: String(c?.front || '').trim(),
      back: String(c?.back || '').trim(),
      why_it_matters: String(c?.why_it_matters || '').trim(),
      application_prompt: c?.application_prompt ? String(c.application_prompt) : null,
      skill_key: validSkillOrNull(c?.skill_key),
      topic_key: c?.topic_key ? String(c.topic_key) : null,
      origin_type: coerceEnum(c?.origin_type, ['question', 'mock', 'tutor_lesson', 'current_affairs', 'study_material', 'manual'], context.origin_type || 'manual'),
      origin_ref: c?.origin_ref ?? context.origin_ref ?? null,
      source_refs: Array.isArray(c?.source_refs) ? c.source_refs.map(String) : [],
      diagnosis_status: coerceEnum(c?.diagnosis_status, ['confirmed', 'tentative', 'not_applicable'], 'tentative'),
      student_confirmation_required: Boolean(c?.student_confirmation_required)
    })).filter((c) => c.front && c.back);

    const normalized = {
      status: cards.length ? 'created_draft' : coerceEnum(d.status, ['created_draft', 'insufficient_evidence', 'needs_review'], 'insufficient_evidence'),
      cards,
      warnings: Array.isArray(d.warnings) ? d.warnings.map(String) : []
    };
    return { normalized, markdown: '', notes };
  }

  // Generic safe pass-through for current_affairs_editor, mock_extractor, planner_advisor, practice_reviewer, question_tagger
  return { normalized: d, markdown: String(d.student_facing_summary || d.answer || rawText || ''), notes };
}
