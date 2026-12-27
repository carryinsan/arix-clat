// V9 Complete Adaptive AI Preparation System Route Handler
// Strict separation: OpenRouter (up to 7 smart-rotated keys, nvidia/nemotron-3-ultra-550b-a55b:free) handles
// AI Tutor, Practice Lab Generation, Current Affairs, Study Library & Mock Diagnosis.
// Groq is NEVER called here (strictly reserved for AI Analyst).

import crypto from 'node:crypto';
import { SKILL_TAXONOMY, SKILL_MAP, CURRENT_AFFAIRS_THEMES, normalizeSectionKey } from './skills.js';
import { callOpenRouterSmart } from './openrouter.js';
import { runPreparationAI } from './preparation-ai/service.js';
import {
  resolveMarkingScheme,
  scoreQuestionBundle,
  computeSkillMasteryMap,
  computeNextRevisionSchedule,
  buildAdaptiveDailyPlan,
  computeV9AdvancedAnalytics
} from './v9engine.js';
import { cleanText, clampInt } from './validator.js';
import { getLocalIsoDate } from './time.js';

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCsvAnswerRows(csvText = '') {
  const lines = String(csvText || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
  const hasHeader = firstCols.some((h) => ['q_no', 'question_number', 'question', 'section', 'outcome', 'selected', 'selected_option'].includes(h));
  const headerMap = {};
  if (hasHeader) {
    firstCols.forEach((h, idx) => { headerMap[h] = idx; });
  }
  const pick = (cols, aliases, fallbackIdx = -1) => {
    if (hasHeader) {
      for (const a of aliases) {
        if (headerMap[a] !== undefined) return cols[headerMap[a]] ?? '';
      }
      return '';
    }
    return fallbackIdx >= 0 ? (cols[fallbackIdx] ?? '') : '';
  };

  const rows = [];
  const startIdx = hasHeader ? 1 : 0;

  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 2) continue;
    const qNo = Number(pick(cols, ['question_number', 'q_no', 'q', 'question', 'num'], 0)) || rows.length + 1;
    const section = normalizeSectionKey(pick(cols, ['section', 'sec'], 1) || 'general');
    const selected = String(pick(cols, ['selected_option', 'selected', 'your_option', 'marked'], 2) || '').trim().toUpperCase();
    const correct = String(pick(cols, ['correct_option', 'correct', 'answer_key', 'key'], 3) || '').trim().toUpperCase();
    const rawOutcome = String(pick(cols, ['outcome', 'result', 'status'], -1) || '').trim().toLowerCase();
    const normOutcome = rawOutcome === 'right' || rawOutcome === 'correct' ? 'correct'
      : rawOutcome === 'wrong' || rawOutcome === 'incorrect' ? 'wrong'
      : rawOutcome === 'skip' || rawOutcome === 'skipped' || rawOutcome === 'unattempted' ? 'skipped'
      : '';
    const timeRaw = pick(cols, ['time_seconds', 'time_sec', 'seconds', 'time'], 4);
    const timeSec = timeRaw !== undefined && timeRaw !== '' ? Math.max(0, Math.round(Number(timeRaw) || 0)) : null;
    const rawSkill = String(pick(cols, ['skill_key', 'skill'], 5) || '').trim();
    const skillKey = rawSkill && SKILL_MAP[rawSkill] ? rawSkill : null;
    const rawConf = String(pick(cols, ['confidence_level', 'confidence', 'conf'], 6) || '').trim().toLowerCase();
    const confidence = ['high', 'medium', 'low'].includes(rawConf) ? rawConf : null;
    const rawDiff = String(pick(cols, ['difficulty_level', 'difficulty', 'diff'], 7) || '').trim().toLowerCase();
    const difficulty = rawDiff === 'hard' ? 'advanced' : rawDiff === 'medium' ? 'standard' : ['easy', 'standard', 'advanced'].includes(rawDiff) ? rawDiff : null;
    const passageRef = String(pick(cols, ['passage_ref', 'passage', 'passage_id'], 8) || '').trim().slice(0, 80) || null;
    const primaryErr = String(pick(cols, ['primary_error_code', 'primary_error', 'error_code', 'primary'], 9) || '').trim().toUpperCase() || null;
    const secondaryErr = String(pick(cols, ['secondary_error_code', 'secondary_error', 'secondary'], 10) || '').trim().toUpperCase() || null;
    const rootCause = String(pick(cols, ['root_cause', 'cause'], 11) || '').trim().slice(0, 100) || null;
    const topicKey = String(pick(cols, ['topic_key', 'topic'], 12) || '').trim().slice(0, 80) || null;
    const notes = String(pick(cols, ['notes', 'note', 'comment'], 13) || '').trim().slice(0, 500);
    const rawKeyStatus = String(pick(cols, ['answer_key_status', 'key_status'], -1) || '').trim().toLowerCase();
    const validKey = ['A', 'B', 'C', 'D'].includes(correct);
    rows.push({
      question_number: qNo,
      section,
      selected_option: ['A', 'B', 'C', 'D'].includes(selected) ? selected : '',
      correct_option: validKey ? correct : '',
      outcome: normOutcome || undefined,
      answer_key_status: rawKeyStatus || (validKey ? 'verified' : (normOutcome ? 'self_reported' : 'pending')),
      time_seconds: timeSec,
      skill_key: skillKey,
      difficulty_level: difficulty,
      passage_ref: passageRef,
      confidence_level: confidence,
      primary_error_code: primaryErr,
      secondary_error_code: secondaryErr,
      root_cause: rootCause,
      topic_key: topicKey,
      notes
    });
  }
  return rows;
}

function splitIntoPageChunks(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return [];
  // Respect explicit page markers like "--- Page 2 ---" or form-feed, else chunk ~1400 chars per page
  const explicit = raw.split(/\f|---+\s*page\s*\d+\s*---+/i).map((p) => p.trim()).filter(Boolean);
  if (explicit.length > 1) {
    return explicit.slice(0, 60).map((content, idx) => ({ page: idx + 1, content: content.slice(0, 2200) }));
  }
  const chunks = [];
  const step = 1400;
  for (let i = 0; i < raw.length && chunks.length < 60; i += step) {
    chunks.push({ page: chunks.length + 1, content: raw.slice(i, i + step) });
  }
  return chunks;
}

function extractJsonObject(text = '') {
  const raw = String(text || '');
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function syncSkillMasteryTable(db, questionLogs = []) {
  const map = computeSkillMasteryMap(questionLogs);
  const active = map.filter((s) => s.evidence_count > 0);
  const nowIso = new Date().toISOString();
  for (const s of active) {
    try {
      await db.upsert(
        'user_skill_mastery',
        {
          section: s.section,
          skill_key: s.skill_key,
          skill_label: s.skill_label,
          estimate_pct: s.estimate_pct,
          evidence_count: s.evidence_count,
          distinct_dates: s.distinct_dates,
          correct_count: s.correct_count,
          wrong_count: s.wrong_count,
          skipped_count: s.skipped_count,
          evidence_tier: s.evidence_tier,
          confidence_interval: s.confidence_interval,
          trend: s.trend,
          last_tested_date: s.last_tested_date,
          updated_at: nowIso
        },
        'skill_key'
      );
    } catch {}
  }
  return active.length;
}

export async function rebuildTodayPlanPersisted({ db, auth, tz, availableMinutesOverride = null }) {
  const todayIso = getLocalIsoDate(tz);
  const meta = auth.profile?.metadata || {};
  const availableMinutes = availableMinutesOverride ?? Number(meta.daily_study_minutes || 60);
  const restDays = Array.isArray(meta.rest_days) ? meta.rest_days : ['Sunday'];

  const [questionLogs, revisionItems, currentAffairs, errorLogs, mocks, dailyLogs] = await Promise.all([
    db.select('question_logs', 'order=created_at.desc&limit=1000').catch(() => []),
    db.select('revision_items', 'order=due_date.asc&limit=400').catch(() => []),
    db.select('current_affairs_items', 'order=published_date.desc&limit=100').catch(() => []),
    db.select('error_logs', 'order=error_date.desc&limit=500').catch(() => []),
    db.select('mocks', 'order=mock_date.desc&limit=50').catch(() => []),
    db.select('daily_logs', 'order=log_date.desc&limit=30').catch(() => [])
  ]);

  const skillMap = computeSkillMasteryMap(questionLogs);
  const planData = buildAdaptiveDailyPlan({
    todayIso,
    availableMinutes,
    restDays,
    skillMap,
    revisionItems,
    currentAffairs,
    errorLogs,
    mocks,
    dailyLogs
  });

  let planRow = null;
  let persistedTasks = planData.tasks;
  try {
    const existing = await db.select('preparation_plans', `plan_date=eq.${todayIso}&limit=1`);
    const nextVer = Number(existing?.[0]?.plan_version || 0) + 1;
    const upserted = await db.upsert(
      'preparation_plans',
      {
        plan_date: todayIso,
        available_minutes: planData.available_minutes,
        plan_version: nextVer,
        status: 'active',
        is_rest_day: planData.is_rest_day,
        explanation: planData.explanation,
        metadata: {
          used_minutes: planData.used_minutes,
          next_mock_recommendation: planData.next_mock_recommendation,
          due_revision_count: planData.due_revision_count,
          due_ca_count: planData.due_ca_count
        },
        updated_at: new Date().toISOString()
      },
      'plan_date'
    );
    planRow = Array.isArray(upserted) ? upserted[0] : upserted;

    if (planRow?.id) {
      await db.remove('preparation_tasks', `plan_id=eq.${planRow.id}&status=eq.pending`).catch(() => {});
      const createdTasks = [];
      for (const t of planData.tasks) {
        const ins = await db.insert('preparation_tasks', {
          plan_id: planRow.id,
          task_type: t.task_type,
          section: t.section,
          target_skill: t.target_skill,
          title: t.title,
          reason: t.reason,
          priority_score: t.priority_score,
          expected_minutes: t.expected_minutes,
          due_date: todayIso,
          status: 'pending',
          evidence_refs: t.evidence_refs || []
        });
        createdTasks.push(Array.isArray(ins) ? ins[0] : ins);
      }
      const existingDone = await db.select('preparation_tasks', `plan_id=eq.${planRow.id}&status=neq.pending`).catch(() => []);
      persistedTasks = [...createdTasks, ...(existingDone || [])];
    }
  } catch {
    // Graceful fallback if V9 SQL patch hasn't been applied yet
  }

  return {
    ...planData,
    id: planRow?.id || null,
    plan_version: planRow?.plan_version || 1,
    tasks: persistedTasks
  };
}

export async function handleV9Routes({
  req,
  res,
  pathname,
  method,
  db,
  redis,
  auth,
  tz,
  parseBody,
  sendJson,
  logAudit,
  getActiveBlueprint,
  awardXpAndShards,
  recomputeDailyLog,
  requestDeadlineMs
}) {
  const openRouterKeys = Array.isArray(auth.profile?.metadata?.openrouter_keys)
    ? auth.profile.metadata.openrouter_keys
    : [];
  const todayIso = getLocalIsoDate(tz);

  // =========================================================================
  // 1. MOCK ANSWER-SHEET IMPORT, COMMIT & QUESTION CORRECTION
  // =========================================================================
  const mockImportMatch = pathname.match(/^\/api\/mocks\/([^/]+)\/import$/);
  if (mockImportMatch && method === 'POST') {
    const mockId = decodeURIComponent(mockImportMatch[1]);
    const mocks = await db.select('mocks', `id=eq.${encodeURIComponent(mockId)}&limit=1`);
    if (!mocks.length) return sendJson(res, 404, { error: 'Mock not found.' });

    const body = await parseBody(req);
    const importType = cleanText(body.import_type || 'csv', 30) || 'csv';
    let parsedRows = [];
    if (Array.isArray(body.rows) && body.rows.length) {
      parsedRows = body.rows.slice(0, 200).map((r, idx) => {
        const correct = String(r.correct_option || '').trim().toUpperCase();
        const selected = String(r.selected_option || '').trim().toUpperCase();
        const keyOk = ['A', 'B', 'C', 'D'].includes(correct) && r.answer_key_status !== 'pending';
        return {
          question_number: Number(r.question_number ?? r.q_no ?? idx + 1),
          section: normalizeSectionKey(r.section || 'general'),
          selected_option: ['A', 'B', 'C', 'D'].includes(selected) ? selected : '',
          correct_option: ['A', 'B', 'C', 'D'].includes(correct) ? correct : '',
          answer_key_status: keyOk ? 'verified' : 'pending',
          time_seconds: r.time_seconds ? Math.max(0, Math.round(Number(r.time_seconds))) : null,
          skill_key: r.skill_key && SKILL_MAP[r.skill_key] ? r.skill_key : null,
          confidence_level: ['high', 'medium', 'low'].includes(String(r.confidence_level || '').toLowerCase())
            ? String(r.confidence_level).toLowerCase()
            : null,
          notes: cleanText(r.notes || '', 300)
        };
      });
    } else if (typeof body.csv_text === 'string' && body.csv_text.trim()) {
      parsedRows = parseCsvAnswerRows(body.csv_text);
    }

    if (!parsedRows.length) {
      return sendJson(res, 400, { error: 'Provide CSV text or answer rows (q_no, section, selected, correct).' });
    }

    const verifiedCount = parsedRows.filter((r) => r.answer_key_status === 'verified').length;
    const pendingCount = parsedRows.length - verifiedCount;
    const parseStatus = pendingCount > 0 ? 'needs_review' : 'draft';
    const confPct = Number(((verifiedCount / parsedRows.length) * 100).toFixed(1));

    const inserted = await db.insert('mock_import_jobs', {
      mock_id: mockId,
      import_type: importType,
      source_name: cleanText(body.source_name || `${mocks[0].name} Answer Sheet`, 140),
      parse_status: parseStatus,
      extraction_confidence: confPct,
      total_rows: parsedRows.length,
      verified_rows: verifiedCount,
      pending_rows: pendingCount,
      parsed_rows: parsedRows,
      idempotency_token: cleanText(body.idempotency_token || '', 120) || null
    });
    const job = Array.isArray(inserted) ? inserted[0] : inserted;
    return sendJson(res, 201, { job, needs_review: pendingCount > 0 });
  }

  const mockImportGetMatch = pathname.match(/^\/api\/mocks\/([^/]+)\/import\/([^/]+)$/);
  if (mockImportGetMatch && method === 'GET') {
    const [, mockId, jobId] = mockImportGetMatch.map(decodeURIComponent);
    const jobs = await db.select('mock_import_jobs', `id=eq.${encodeURIComponent(jobId)}&mock_id=eq.${encodeURIComponent(mockId)}&limit=1`);
    if (!jobs.length) return sendJson(res, 404, { error: 'Import job not found.' });
    return sendJson(res, 200, { job: jobs[0] });
  }

  const mockCommitMatch = pathname.match(/^\/api\/mocks\/([^/]+)\/commit-answers$/);
  if (mockCommitMatch && method === 'POST') {
    const mockId = decodeURIComponent(mockCommitMatch[1]);
    const mocks = await db.select('mocks', `id=eq.${encodeURIComponent(mockId)}&limit=1`);
    if (!mocks.length) return sendJson(res, 404, { error: 'Mock not found.' });
    const mock = mocks[0];

    const body = await parseBody(req);
    const idemKey = cleanText(body.idempotency_key || `mock_commit:${mockId}:${Date.now()}`, 120);

    // Idempotency guard: never duplicate mock answers, mistakes, revision cards, or XP!
    const existingEvent = await db.select('learning_events', `idempotency_key=eq.${encodeURIComponent(idemKey)}&limit=1`).catch(() => []);
    if (existingEvent.length) {
      return sendJson(res, 200, {
        duplicate_prevented: true,
        receipt: existingEvent[0].payload?.receipt || { mock_id: mockId, message: 'Already committed.' }
      });
    }

    let rawRows = Array.isArray(body.rows) ? body.rows : (Array.isArray(body.questions) ? body.questions : []);
    if (!rawRows.length && body.import_job_id) {
      const jobs = await db.select('mock_import_jobs', `id=eq.${encodeURIComponent(body.import_job_id)}&mock_id=eq.${encodeURIComponent(mockId)}&limit=1`);
      if (jobs[0] && Array.isArray(jobs[0].parsed_rows)) rawRows = jobs[0].parsed_rows;
    }
    if (!rawRows.length && typeof body.json_text === 'string' && body.json_text.trim()) {
      try {
        const parsedJson = JSON.parse(body.json_text);
        rawRows = Array.isArray(parsedJson) ? parsedJson : (Array.isArray(parsedJson?.questions) ? parsedJson.questions : (Array.isArray(parsedJson?.rows) ? parsedJson.rows : []));
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON syntax in mock answer import.' });
      }
    }
    if (!rawRows.length && typeof body.csv_text === 'string') {
      rawRows = parseCsvAnswerRows(body.csv_text);
    }
    if (!rawRows.length) {
      return sendJson(res, 400, { error: 'No answer rows provided to commit.' });
    }

    const bp = await getActiveBlueprint();
    const marking = resolveMarkingScheme(bp, mock);
    const scored = scoreQuestionBundle(rawRows, marking);

    // Replace any prior question_logs / error_logs / auto-generated revision cards for this mock so re-import is clean
    await db.remove('question_logs', `mock_id=eq.${encodeURIComponent(mockId)}`).catch(() => {});
    await db.remove('error_logs', `mock_id=eq.${encodeURIComponent(mockId)}`).catch(() => {});
    await db.remove('revision_items', `mock_id=eq.${encodeURIComponent(mockId)}`).catch(() => {});

    let mistakesAdded = 0;
    let revisionCreated = 0;
    const mockDate = mock.mock_date || todayIso;

    for (const r of scored.rows) {
      const outcomeForDb = r.outcome === 'pending' ? 'skipped' : r.outcome;
      const qIns = await db.insert('question_logs', {
        mock_id: mockId,
        logged_date: mockDate,
        section: r.section,
        source_name: mock.name,
        question_number: r.question_number,
        outcome: outcomeForDb,
        selected_option: r.selected_option,
        correct_option: r.correct_option,
        answer_key_status: r.answer_key_status,
        source_question_ref: r.source_question_ref,
        passage_ref: r.passage_ref,
        topic_key: r.topic_key,
        skill_key: r.skill_key,
        topic_key: r.topic_key,
        passage_ref: r.passage_ref || null,
        passage_word_count: r.passage_word_count,
        passage_read_seconds: r.passage_read_seconds,
        response_order: r.response_order,
        first_selected_option: r.first_selected_option,
        difficulty_level: r.difficulty_level,
        confidence_level: r.confidence_level,
        time_seconds: r.time_seconds,
        primary_error_code: r.primary_error_code,
        secondary_error_code: r.secondary_error_code,
        root_cause: r.root_cause,
        notes: r.notes,
        answer_key_source: cleanText(body.answer_key_source || 'Verified Answer Key', 80),
        response_source: cleanText(body.response_source || 'answer_sheet', 40),
        import_job_id: body.import_job_id || null,
        diagnosis_status: r.primary_error_code && r.primary_error_code !== 'NOT_SURE' ? 'student_confirmed' : 'needs_diagnosis',
        idempotency_key: `${idemKey}:q${r.question_number}`
      });
      const qRow = Array.isArray(qIns) ? qIns[0] : qIns;

      // Auto-link error_logs + revision_items ONLY for verified wrong outcomes
      if (r.outcome === 'wrong') {
        const errIns = await db.insert('error_logs', {
          error_date: mockDate,
          section: r.section,
          mock_id: mockId,
          question_ref: `Q${r.question_number}`,
          outcome: 'Wrong',
          primary_error_code: r.primary_error_code || 'NOT_SURE',
          secondary_error_code: r.secondary_error_code || null,
          root_cause: r.root_cause || 'Not sure',
          confidence: r.confidence_level === 'high' ? 'High' : r.confidence_level === 'low' ? 'Low' : 'Medium',
          occurrence_count: 1,
          status: 'New',
          notes: r.notes || `${mock.name} Q${r.question_number} (Selected ${r.selected_option || '-'}, Key ${r.correct_option || '-'})`,
          question_log_id: qRow?.id || null,
          question_number: r.question_number,
          source_name: mock.name
        });
        const errRow = Array.isArray(errIns) ? errIns[0] : errIns;
        if (errRow?.id && qRow?.id) {
          await db.update('question_logs', `id=eq.${qRow.id}`, { error_log_id: errRow.id }).catch(() => {});
        }
        mistakesAdded++;

        // Create spaced-repetition card
        await db.insert('revision_items', {
          item_type: 'mock_mistake',
          section: r.section,
          skill_key: r.skill_key,
          topic_key: r.topic_key,
          prompt: `${mock.name} · Q${r.question_number} (${r.section.toUpperCase()}): You selected ${r.selected_option || 'none'}. Why is ${r.correct_option} correct?`,
          expected_answer: `Correct option: ${r.correct_option}`,
          explanation: r.notes || `Review ${mock.name} Q${r.question_number} in your mock solution sheet and identify the mistake trigger (${r.primary_error_code || 'NOT_SURE'}).`,
          source_ref: `${mock.name} Q${r.question_number}`,
          source_entity_type: 'mock_question',
          source_entity_id: qRow?.id || null,
          mock_id: mockId,
          question_log_id: qRow?.id || null,
          due_date: todayIso,
          interval_days: 1,
          state: 'new',
          confidence: r.confidence_level
        });
        revisionCreated++;
      } else if (r.outcome === 'correct' && r.confidence_level === 'low') {
        // Guessed-correct enters confidence-review revision queue WITHOUT being labelled wrong!
        await db.insert('revision_items', {
          item_type: 'confidence_review',
          section: r.section,
          skill_key: r.skill_key,
          topic_key: r.topic_key,
          prompt: `${mock.name} · Q${r.question_number} (Low-Confidence Correct): Confirm why option ${r.correct_option} is right without guessing.`,
          expected_answer: `Verified option: ${r.correct_option}`,
          explanation: r.notes || 'Marked correct with low confidence — reinforce the underlying reasoning.',
          source_ref: `${mock.name} Q${r.question_number}`,
          source_entity_type: 'mock_question',
          source_entity_id: qRow?.id || null,
          mock_id: mockId,
          question_log_id: qRow?.id || null,
          due_date: todayIso,
          interval_days: 1,
          state: 'new',
          confidence: 'low'
        });
        revisionCreated++;
      }
    }

    // Update mock & mock_results deterministically using exact Postgres schema columns
    await db.update('mocks', `id=eq.${encodeURIComponent(mockId)}`, {
      total_questions: scored.summary.total_questions,
      total_attempted: scored.summary.attempted,
      total_correct: scored.summary.correct,
      total_wrong: scored.summary.wrong,
      total_unattempted: scored.summary.skipped,
      negative_marks: Number((scored.summary.wrong * Number(marking.wrong || 0.25)).toFixed(2)),
      net_score: scored.summary.net_score,
      max_marks: scored.summary.max_marks,
      accuracy: scored.summary.accuracy,
      attempt_rate: scored.summary.attempt_rate,
      updated_at: new Date().toISOString()
    });

    await db.remove('mock_results', `mock_id=eq.${encodeURIComponent(mockId)}`).catch(() => {});
    for (const s of scored.sections) {
      await db.insert('mock_results', {
        mock_id: mockId,
        section_key: s.section_key,
        section_label: s.section_key.toUpperCase(),
        total_questions: s.total_questions,
        attempted: s.attempted,
        correct: s.correct,
        wrong: s.wrong,
        unattempted: s.skipped,
        marks: s.net_score,
        max_marks: s.max_marks,
        accuracy: s.accuracy,
        attempt_rate: s.total_questions > 0 ? Number(((s.attempted / s.total_questions) * 100).toFixed(1)) : 0,
        time_minutes: s.time_minutes
      });
    }

    if (body.import_job_id) {
      await db.update('mock_import_jobs', `id=eq.${encodeURIComponent(body.import_job_id)}`, {
        parse_status: 'committed',
        updated_at: new Date().toISOString()
      }).catch(() => {});
    }

    const allQLogs = await db.select('question_logs', 'order=created_at.desc&limit=1000').catch(() => []);
    const skillsUpdated = await syncSkillMasteryTable(db, allQLogs);
    const updatedPlan = await rebuildTodayPlanPersisted({ db, auth, tz });

    const receipt = {
      mock_id: mockId,
      mock_name: mock.name,
      answers_checked: scored.summary.verified_questions,
      pending_unverified: scored.summary.pending_questions,
      net_score: scored.summary.net_score,
      max_marks: scored.summary.max_marks,
      accuracy: scored.summary.accuracy,
      mistakes_added: mistakesAdded,
      revision_items_scheduled: revisionCreated,
      skills_updated: skillsUpdated,
      plan_adjusted: true,
      summary_line: `Mock saved · ${scored.summary.verified_questions} answers checked · ${mistakesAdded} mistakes added · ${revisionCreated} revision items scheduled · ${skillsUpdated} skills updated · Today's plan adjusted.`
    };

    await db.insert('learning_events', {
      event_type: 'mock_answers_committed',
      source_entity_type: 'mock',
      source_entity_id: mockId,
      provenance: 'answer_sheet',
      idempotency_key: idemKey,
      payload: { receipt, summary: scored.summary }
    }).catch(() => {});

    await logAudit('mock_answers', mockId, 'commit', receipt.summary_line);
    await redis.invalidateAnalyticsCache();

    return sendJson(res, 200, { receipt, summary: scored.summary, sections: scored.sections, plan: updatedPlan });
  }

  // PATCH single question inside a mock -> recalculates ONLY affected mock totals & dependent error/revision!
  const mockQPatchMatch = pathname.match(/^\/api\/mocks\/([^/]+)\/questions\/([^/]+)$/);
  if (mockQPatchMatch && method === 'PATCH') {
    const [, mockId, qId] = mockQPatchMatch.map(decodeURIComponent);
    const rows = await db.select('question_logs', `id=eq.${encodeURIComponent(qId)}&mock_id=eq.${encodeURIComponent(mockId)}&limit=1`);
    if (!rows.length) return sendJson(res, 404, { error: 'Mock question log not found.' });
    const existing = rows[0];
    const body = await parseBody(req);

    const selected = body.selected_option !== undefined ? String(body.selected_option || '').trim().toUpperCase() || null : existing.selected_option;
    const correct = body.correct_option !== undefined ? String(body.correct_option || '').trim().toUpperCase() || null : existing.correct_option;
    const explicitOutcome = body.outcome !== undefined ? String(body.outcome || '').trim().toLowerCase() : '';
    let keyStatus = correct ? (existing.answer_key_status && existing.answer_key_status !== 'unverified_pending' ? existing.answer_key_status : 'verified') : (['correct', 'wrong', 'skipped'].includes(explicitOutcome) ? 'self_reported' : (existing.answer_key_status || 'pending'));
    let outcome = existing.outcome;
    if (correct) {
      outcome = !selected ? 'skipped' : selected === correct ? 'correct' : 'wrong';
    } else if (['correct', 'wrong', 'skipped'].includes(explicitOutcome)) {
      outcome = explicitOutcome;
    }

    const rawDiff = body.difficulty_level !== undefined ? String(body.difficulty_level || '').trim().toLowerCase() : null;
    const normDiff = rawDiff === null
      ? existing.difficulty_level
      : rawDiff === 'hard' ? 'advanced'
      : rawDiff === 'medium' ? 'standard'
      : ['easy', 'standard', 'advanced'].includes(rawDiff) ? rawDiff : null;

    const patch = {
      selected_option: selected,
      correct_option: correct,
      answer_key_status: keyStatus,
      outcome,
      skill_key: body.skill_key !== undefined ? (SKILL_MAP[body.skill_key] ? body.skill_key : null) : existing.skill_key,
      difficulty_level: normDiff,
      passage_ref: body.passage_ref !== undefined ? (cleanText(body.passage_ref, 80) || null) : existing.passage_ref,
      ...(body.passage_text !== undefined ? { passage_text: cleanText(body.passage_text, 8000) } : {}),
      ...(body.question_text !== undefined ? { question_text: cleanText(body.question_text, 2000) } : {}),
      ...(body.time_seconds !== undefined ? { time_seconds: body.time_seconds !== '' && body.time_seconds !== null ? Math.max(0, Math.round(Number(body.time_seconds) || 0)) : null } : {}),
      ...(body.topic_key !== undefined ? { topic_key: cleanText(body.topic_key, 80) || null } : {}),
      confidence_level: body.confidence_level !== undefined ? (['high', 'medium', 'low'].includes(String(body.confidence_level || '').toLowerCase()) ? String(body.confidence_level).toLowerCase() : null) : (existing.confidence_level ?? null),
      primary_error_code: outcome === 'wrong' ? (cleanText(body.primary_error_code || existing.primary_error_code || 'NOT_SURE', 32).toUpperCase() || 'NOT_SURE') : null,
      secondary_error_code: outcome === 'wrong' ? (body.secondary_error_code !== undefined ? (cleanText(body.secondary_error_code, 32).toUpperCase() || null) : (existing.secondary_error_code ?? null)) : null,
      root_cause: outcome === 'wrong' ? (cleanText(body.root_cause || existing.root_cause || 'Not sure', 100) || 'Not sure') : null,
      diagnosis_status: body.diagnosis_status || 'student_confirmed',
      notes: body.notes !== undefined ? cleanText(body.notes, 500) : existing.notes,
      updated_at: new Date().toISOString()
    };
    const updated = await db.update('question_logs', `id=eq.${encodeURIComponent(qId)}`, patch);

    // Sync linked error_log & revision_item if question flipped between wrong and correct
    if (outcome !== 'wrong') {
      if (existing.error_log_id) {
        await db.remove('error_logs', `id=eq.${existing.error_log_id}`).catch(() => {});
        await db.update('question_logs', `id=eq.${encodeURIComponent(qId)}`, { error_log_id: null }).catch(() => {});
      }
      await db.update('revision_items', `question_log_id=eq.${encodeURIComponent(qId)}`, { state: 'withdrawn', updated_at: new Date().toISOString() }).catch(() => {});
    } else {
      if (existing.error_log_id) {
        await db.update('error_logs', `id=eq.${existing.error_log_id}`, {
          primary_error_code: patch.primary_error_code,
          secondary_error_code: patch.secondary_error_code,
          root_cause: patch.root_cause,
          notes: patch.notes || existing.notes || '',
          updated_at: new Date().toISOString()
        }).catch(() => {});
      } else {
        const errIns = await db.insert('error_logs', {
          error_date: existing.logged_date || todayIso,
          section: existing.section,
          mock_id: mockId,
          question_ref: `Q${existing.question_number}`,
          outcome: 'Wrong',
          primary_error_code: patch.primary_error_code || 'NOT_SURE',
          secondary_error_code: patch.secondary_error_code || null,
          root_cause: patch.root_cause || 'Not sure',
          confidence: patch.confidence_level === 'high' ? 'High' : patch.confidence_level === 'low' ? 'Low' : 'Medium',
          occurrence_count: 1,
          status: 'New',
          notes: patch.notes || `${existing.source_name || 'Mock'} Q${existing.question_number}`,
          question_log_id: qId,
          question_number: existing.question_number,
          source_name: existing.source_name || 'Mock'
        }).catch(() => null);
        const errRow = Array.isArray(errIns) ? errIns[0] : errIns;
        if (errRow?.id) {
          await db.update('question_logs', `id=eq.${encodeURIComponent(qId)}`, { error_log_id: errRow.id }).catch(() => {});
        }
      }
    }

    // Recompute mock totals strictly from this mock's question_logs
    const mockRows = await db.select('mocks', `id=eq.${encodeURIComponent(mockId)}&limit=1`);
    const bp = await getActiveBlueprint();
    const marking = resolveMarkingScheme(bp, mockRows[0]);
    const allMockQs = await db.select('question_logs', `mock_id=eq.${encodeURIComponent(mockId)}&limit=300`);
    const rescored = scoreQuestionBundle(allMockQs, marking);

    await db.update('mocks', `id=eq.${encodeURIComponent(mockId)}`, {
      total_questions: rescored.summary.total_questions,
      total_attempted: rescored.summary.attempted,
      total_correct: rescored.summary.correct,
      total_wrong: rescored.summary.wrong,
      total_unattempted: rescored.summary.skipped,
      negative_marks: Number((rescored.summary.wrong * Number(marking.wrong || 0.25)).toFixed(2)),
      net_score: rescored.summary.net_score,
      max_marks: rescored.summary.max_marks,
      accuracy: rescored.summary.accuracy,
      attempt_rate: rescored.summary.attempt_rate,
      updated_at: new Date().toISOString()
    });

    await db.remove('mock_results', `mock_id=eq.${encodeURIComponent(mockId)}`).catch(() => {});
    for (const s of rescored.sections) {
      await db.insert('mock_results', {
        mock_id: mockId,
        section_key: s.section_key,
        section_label: s.section_key.toUpperCase(),
        total_questions: s.total_questions,
        attempted: s.attempted,
        correct: s.correct,
        wrong: s.wrong,
        unattempted: s.skipped,
        marks: s.net_score,
        max_marks: s.max_marks,
        accuracy: s.accuracy,
        attempt_rate: s.total_questions > 0 ? Number(((s.attempted / s.total_questions) * 100).toFixed(1)) : 0,
        time_minutes: s.time_minutes
      });
    }

    const allQLogs = await db.select('question_logs', 'order=created_at.desc&limit=1000').catch(() => []);
    await syncSkillMasteryTable(db, allQLogs);
    await redis.invalidateAnalyticsCache();

    return sendJson(res, 200, {
      question: Array.isArray(updated) ? updated[0] : updated,
      recalculated_mock: rescored.summary
    });
  }

  // =========================================================================
  // 2. PRACTICE LAB (100% Live Weakness-Targeted ~450-Word Generator + Submit)
  // =========================================================================
  async function loadWeaknessAndAntiRepeatContext() {
    const [qLogs, eLogs, fpRows, recentEvents] = await Promise.all([
      db.select('question_logs', 'order=created_at.desc&limit=500').catch(() => []),
      db.select('error_logs', 'order=error_date.desc&limit=200').catch(() => []),
      db.select('practice_fingerprints', 'order=created_at.desc&limit=40').catch(() => []),
      db.select('learning_events', 'event_type=eq.practice_generated&order=created_at.desc&limit=40').catch(() => [])
    ]);

    const skillMap = computeSkillMasteryMap(qLogs || []);
    const weakSkills = skillMap
      .filter((s) => s.evidence_count >= 2 && s.estimate_pct < 78)
      .sort((a, b) => a.estimate_pct - b.estimate_pct)
      .slice(0, 6);

    const errCounts = {};
    for (const e of eLogs || []) {
      if (e.status === 'Resolved') continue;
      const key = `${normalizeSectionKey(e.section || 'general')}::${e.primary_error_code || 'NOT_SURE'}`;
      errCounts[key] = (errCounts[key] || 0) + Number(e.occurrence_count || 1);
    }
    const topMistakes = Object.entries(errCounts)
      .map(([k, count]) => {
        const [sec, code] = k.split('::');
        return { section: sec, error_code: code, count };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const seenThemes = new Set();
    const seenHashes = new Set();
    for (const fp of fpRows || []) {
      if (fp.theme_topic) seenThemes.add(String(fp.theme_topic).trim());
      if (fp.title) seenThemes.add(String(fp.title).trim());
      if (fp.passage_hash) seenHashes.add(String(fp.passage_hash).trim());
    }
    for (const ev of recentEvents || []) {
      if (ev.payload?.theme_topic) seenThemes.add(String(ev.payload.theme_topic).trim());
      if (ev.payload?.set_title) seenThemes.add(String(ev.payload.set_title).trim());
      if (ev.payload?.passage_hash) seenHashes.add(String(ev.payload.passage_hash).trim());
    }

    return {
      weakSkills,
      topMistakes,
      seenThemes: [...seenThemes].slice(0, 35),
      seenHashes
    };
  }

  if (pathname === '/api/practice/sets' && method === 'GET') {
    const ctx = await loadWeaknessAndAntiRepeatContext();
    return sendJson(res, 200, {
      sets: [],
      live_only: true,
      weakness_targets: ctx.weakSkills,
      top_mistakes: ctx.topMistakes,
      recent_themes: ctx.seenThemes.slice(0, 12),
      skill_taxonomy: SKILL_TAXONOMY
    });
  }

  if (pathname === '/api/practice/generate' && method === 'POST') {
    const body = await parseBody(req);
    const liveCtx = await loadWeaknessAndAntiRepeatContext();

    let section = body.section ? normalizeSectionKey(body.section) : '';
    let skillKey = body.skill_key && SKILL_MAP[body.skill_key] ? body.skill_key : null;

    // Auto-select weakest skill & section if requested or unspecified
    if (!section || body.auto_target) {
      if (liveCtx.weakSkills.length > 0 && !section) {
        section = liveCtx.weakSkills[0].section;
        skillKey = skillKey || liveCtx.weakSkills[0].skill_key;
      } else if (liveCtx.weakSkills.length > 0 && !skillKey) {
        const matchSec = liveCtx.weakSkills.find((w) => w.section === section);
        if (matchSec) skillKey = matchSec.skill_key;
      }
    }
    if (!section || section === 'general') section = 'legal';

    const rawDiff = String(body.difficulty || 'hard').toLowerCase();
    const difficulty = ['easy', 'standard', 'hard', 'advanced'].includes(rawDiff) ? rawDiff : 'hard';
    const isReadingSection = ['english', 'legal', 'logical'].includes(section);
    const count = clampInt(body.count ?? 5, 3, 6);
    const sectionSkills = SKILL_TAXONOMY.filter((s) => s.section === section);
    const targetSkill = skillKey ? SKILL_MAP[skillKey] : sectionSkills[0];

    const passageRule = isReadingSection
      ? 'STRICT WORD COUNT: 420 to 480 words (aim right around 450 words). Authentic CLAT UG reading passage depth with 4-5 clear paragraphs, real nuance, competing viewpoints/principles, and zero fluff.'
      : section === 'qt'
        ? 'Self-contained Quantitative Techniques caselet (140-220 words) with realistic multi-variable tabular/percentage/ratio data and clean multi-step calculations.'
        : 'Self-contained Current Affairs & GK passage (260-340 words) grounded in verifiable constitutional/institutional/public-policy context with zero fabricated statistics.';

    const weaknessSummary = [
      liveCtx.weakSkills.length
        ? `Student weak skills: ${liveCtx.weakSkills.map((w) => `${w.skill_label} (${w.estimate_pct}%)`).join(', ')}`
        : 'Student is building baseline performance — test core CLAT reasoning rigor.',
      liveCtx.topMistakes.length
        ? `Recurring mistake patterns: ${liveCtx.topMistakes.map((m) => `${m.section.toUpperCase()} ${m.error_code} (${m.count}x)`).join(', ')}`
        : '',
      body.focus_note ? `Today's timetable focus: ${cleanText(body.focus_note, 220)}` : ''
    ].filter(Boolean).join(' | ');

    const userMsg = [
      `SECTION: ${section}`,
      `SKILL_AND_SUBSKILL: ${targetSkill?.key || section} (${targetSkill?.label || section})`,
      `DIFFICULTY: ${difficulty === 'hard' ? 'hard (CLAT top-ranker level)' : difficulty}`,
      `QUESTION_COUNT: ${count}`,
      `LIVE_WEAKNESS_PROFILE: ${weaknessSummary}`,
      `PASSAGE_CONSTRAINTS: ${passageRule}`,
      `OPTION_RIGOR_CONSTRAINTS: Make all 4 options (A, B, C, D) genuinely close, plausible, and reasoning-tough using real CLAT traps (scope shift, partial truth, extreme qualifier, missing condition, reversed cause-effect). NEVER use obscure dictionary words or cheap trick wording — test deep comprehension and sharp elimination.`,
      `ANTI_REPETITION_LIST (NEVER repeat or closely echo any of these previous themes/titles): ${JSON.stringify(liveCtx.seenThemes)}`,
      `UNIQUENESS_SEED: ${todayIso}-${Date.now().toString(36)}`,
      `ALLOWED_SKILL_TAXONOMY: ${JSON.stringify(sectionSkills.map((s) => ({ key: s.key, label: s.label })))}`
    ].join('\n');

    const aiRes = await runPreparationAI({
      role: 'practice_generator',
      userMessage: userMsg,
      openRouterKeys,
      userId: auth.userId || auth.profile?.user_id || '',
      db,
      context: { section, skill_key: targetSkill?.key || null, difficulty },
      maxTokens: 2400,
      temperature: 0.45,
      timeoutMs: 80000,
      deadlineMs: requestDeadlineMs
    });

    if (aiRes.ok && aiRes.data && aiRes.data.passage && Array.isArray(aiRes.data.items) && aiRes.data.items.length >= 1) {
      const validQs = aiRes.data.items.filter((q) => q.ready_for_student !== false);
      if (validQs.length >= 1) {
        const passageText = String(aiRes.data.passage).trim();
        const wordCount = passageText.split(/\s+/).filter(Boolean).length;
        const passageHash = crypto.createHash('sha256').update(passageText.toLowerCase().replace(/\s+/g, ' ')).digest('hex');
        const setTitle = cleanText(aiRes.data.set_title || `${section.toUpperCase()} Targeted Practice`, 120);
        const themeTopic = cleanText(aiRes.data.theme_topic || setTitle, 140);

        // Save fingerprint to prevent future repeats
        await db.insert('practice_fingerprints', {
          section,
          skill_key: targetSkill?.key || null,
          theme_topic: themeTopic,
          title: setTitle,
          passage_hash: passageHash,
          word_count: wordCount,
          created_date: todayIso
        }).catch(() => {});

        await db.insert('learning_events', {
          event_type: 'practice_generated',
          source_entity_type: 'practice_set',
          provenance: 'practice_lab',
          payload: { section, skill_key: targetSkill?.key || null, theme_topic: themeTopic, set_title: setTitle, passage_hash: passageHash, word_count: wordCount }
        }).catch(() => {});

        return sendJson(res, 200, {
          generated: true,
          healed: aiRes.healed,
          set: {
            id: `live_${Date.now()}`,
            title: setTitle,
            theme_topic: themeTopic,
            section,
            difficulty,
            word_count: wordCount,
            suggested_minutes: Math.max(6, Math.round(validQs.length * 1.6 + (isReadingSection ? 3 : 1))),
            targeted_skill: targetSkill?.label || section.toUpperCase(),
            passage: passageText,
            questions: validQs.map((q, i) => {
              const optsObj = {};
              for (const o of q.options || []) {
                optsObj[o.option] = o.text;
              }
              return {
                q_no: i + 1,
                skill_key: (q.skill_keys && q.skill_keys[0]) || targetSkill?.key || null,
                difficulty: q.difficulty || difficulty,
                prompt: q.question_text,
                options: {
                  A: optsObj.A || '',
                  B: optsObj.B || '',
                  C: optsObj.C || '',
                  D: optsObj.D || ''
                },
                correct_option: q.correct_option,
                explanation: q.explanation
              };
            })
          }
        });
      }
    }

    const rawReason = String(aiRes?.reason || '');
    let friendlyReason = 'Study AI could not complete the passage right now. Tap Generate again to retry.';
    if (!openRouterKeys.length) {
      friendlyReason = 'Add your free Study AI keys in Settings to generate live 450-word passages.';
    } else if (/HTTP 401|HTTP 403|invalid api key|unauthorized/i.test(rawReason)) {
      friendlyReason = 'Your saved Study AI key was rejected (401/403). Please verify or re-paste your key in Settings.';
    } else if (/HTTP 404|data policy|privacy|Free model publication/i.test(rawReason)) {
      friendlyReason = 'Your free key account needs "Free model publication" enabled at openrouter.ai/settings/privacy so free models can respond.';
    } else if (/HTTP 429|rate limit|quota/i.test(rawReason)) {
      friendlyReason = 'Free-tier rate limit reached on your active keys (HTTP 429). Add another free key in Settings or wait ~60 seconds and tap Generate again.';
    } else if (/Timeout|AbortError|budget/i.test(rawReason)) {
      friendlyReason = 'The passage took too long to finish on the current free queue. Tap Generate again for an instant retry on the next fast model.';
    } else if (rawReason) {
      friendlyReason = `Study AI could not finish this set (${rawReason.replace(/\bsk-[^\s]+/gi, '[key]').slice(0, 120)}). Tap Generate again.`;
    }

    return sendJson(res, 200, {
      generated: false,
      fallback_reason: friendlyReason,
      set: null
    });
  }

  if (pathname === '/api/practice/submit' && method === 'POST') {
    const body = await parseBody(req);
    const rows = Array.isArray(body.answers) ? body.answers : [];
    if (!rows.length) return sendJson(res, 400, { error: 'Submit at least one question answer.' });

    const idemKey = cleanText(body.idempotency_key || `practice:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`, 120);
    const existingEvent = await db.select('learning_events', `idempotency_key=eq.${encodeURIComponent(idemKey)}&limit=1`).catch(() => []);
    if (existingEvent.length) {
      return sendJson(res, 200, { duplicate_prevented: true, receipt: existingEvent[0].payload?.receipt });
    }

    const bp = await getActiveBlueprint();
    const marking = resolveMarkingScheme(bp);
    const scored = scoreQuestionBundle(rows, marking);
    const setTitle = cleanText(body.set_title || 'Practice Lab Set', 120);
    const section = normalizeSectionKey(body.section || scored.rows[0]?.section || 'general');
    const durationMin = Math.max(1, Math.round((Number(body.total_time_seconds || scored.summary.total_time_seconds || 300)) / 60));

    // Create study session using exact Postgres schema columns
    const sIns = await db.insert('study_sessions', {
      log_date: todayIso,
      entry_mode: 'standard',
      session_label: setTitle,
      count_unit: 'questions_attempted',
      section_counts: { [section]: scored.summary.verified_questions },
      total_questions: scored.summary.verified_questions,
      correct_count: scored.summary.correct,
      wrong_count: scored.summary.wrong,
      duration_minutes: durationMin,
      source_provider: 'Practice Lab',
      topic: cleanText(body.skill_key || section, 120),
      difficulty: cleanText(body.difficulty || 'hard', 20),
      notes: `Accuracy: ${scored.summary.accuracy}% · Net: ${scored.summary.net_score}/${scored.summary.max_marks}`,
      self_reported: false
    });
    const sessionRow = Array.isArray(sIns) ? sIns[0] : sIns;

    let mistakesAdded = 0;
    let revisionCreated = 0;

    for (const r of scored.rows) {
      const qIns = await db.insert('question_logs', {
        session_id: sessionRow?.id || null,
        logged_date: todayIso,
        section: r.section,
        source_name: setTitle,
        question_number: r.question_number,
        outcome: r.outcome === 'pending' ? 'skipped' : r.outcome,
        selected_option: r.selected_option,
        correct_option: r.correct_option,
        answer_key_status: r.answer_key_status,
        skill_key: r.skill_key,
        topic_key: r.topic_key || null,
        passage_ref: r.passage_ref || null,
        passage_word_count: r.passage_word_count ?? null,
        passage_read_seconds: r.passage_read_seconds ?? null,
        response_order: r.response_order ?? null,
        first_selected_option: r.first_selected_option || null,
        difficulty_level: r.difficulty_level,
        confidence_level: r.confidence_level,
        time_seconds: r.time_seconds,
        primary_error_code: r.primary_error_code,
        root_cause: r.root_cause,
        notes: r.notes,
        response_source: 'practice_lab'
      });
      const qRow = Array.isArray(qIns) ? qIns[0] : qIns;

      if (r.outcome === 'wrong') {
        await db.insert('error_logs', {
          error_date: todayIso,
          section: r.section,
          question_ref: `Q${r.question_number}`,
          outcome: 'Wrong',
          primary_error_code: r.primary_error_code || 'NOT_SURE',
          root_cause: r.root_cause || 'Not sure',
          occurrence_count: 1,
          status: 'New',
          notes: r.notes || `${setTitle} Q${r.question_number}`,
          session_id: sessionRow?.id || null,
          question_log_id: qRow?.id || null,
          question_number: r.question_number,
          source_name: setTitle
        });
        mistakesAdded++;

        const matchingRaw = rows[r.question_number - 1] || {};
        await db.insert('revision_items', {
          item_type: 'practice_mistake',
          section: r.section,
          skill_key: r.skill_key,
          prompt: cleanText(matchingRaw.prompt || `${setTitle} Q${r.question_number}`, 500),
          expected_answer: `Option ${r.correct_option}`,
          explanation: cleanText(matchingRaw.explanation || r.notes || 'Review why this option is supported by the passage.', 800),
          source_ref: `${setTitle} Q${r.question_number}`,
          source_entity_type: 'practice_question',
          source_entity_id: qRow?.id || null,
          question_log_id: qRow?.id || null,
          due_date: todayIso,
          interval_days: 1,
          state: 'new',
          confidence: r.confidence_level
        });
        revisionCreated++;
      } else if (r.outcome === 'correct' && r.confidence_level === 'low') {
        const matchingRaw = rows[r.question_number - 1] || {};
        await db.insert('revision_items', {
          item_type: 'confidence_review',
          section: r.section,
          skill_key: r.skill_key,
          prompt: cleanText(matchingRaw.prompt || `${setTitle} Q${r.question_number} (Guessed Correct)`, 500),
          expected_answer: `Option ${r.correct_option}`,
          explanation: cleanText(matchingRaw.explanation || 'You got this right with low confidence — review the proof.', 800),
          source_ref: `${setTitle} Q${r.question_number}`,
          source_entity_type: 'practice_question',
          source_entity_id: qRow?.id || null,
          question_log_id: qRow?.id || null,
          due_date: todayIso,
          interval_days: 1,
          state: 'new',
          confidence: 'low'
        });
        revisionCreated++;
      }
    }

    const allQLogs = await db.select('question_logs', 'order=created_at.desc&limit=1000').catch(() => []);
    const skillsUpdated = await syncSkillMasteryTable(db, allQLogs);
    const plan = await rebuildTodayPlanPersisted({ db, auth, tz });

    const reward = await awardXpAndShards({
      profile: auth.profile,
      activityType: 'daily_practice',
      baseXp: Math.min(35, Math.max(10, scored.summary.verified_questions * 4)),
      baseShards: 10,
      referenceId: idemKey,
      note: `Completed Practice Lab: ${setTitle}`,
      uniquePerReference: true
    }).catch(() => null);

    const receipt = {
      session_id: sessionRow?.id || null,
      set_title: setTitle,
      answers_checked: scored.summary.verified_questions,
      correct: scored.summary.correct,
      wrong: scored.summary.wrong,
      skipped: scored.summary.skipped,
      net_score: scored.summary.net_score,
      max_marks: scored.summary.max_marks,
      accuracy: scored.summary.accuracy,
      mistakes_added: mistakesAdded,
      revision_items_scheduled: revisionCreated,
      skills_updated: skillsUpdated,
      summary_line: `Practice saved · ${scored.summary.correct}/${scored.summary.verified_questions} right · ${mistakesAdded} mistakes logged · ${revisionCreated} revision card(s) created · ${skillsUpdated} skills updated.`
    };

    await db.insert('learning_events', {
      event_type: 'practice_completed',
      source_entity_type: 'study_session',
      source_entity_id: sessionRow?.id || null,
      provenance: 'practice_lab',
      idempotency_key: idemKey,
      payload: { receipt }
    }).catch(() => {});

    if (typeof recomputeDailyLog === 'function') {
      await recomputeDailyLog(todayIso).catch(() => {});
    }
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, { receipt, reward, plan });
  }

  // =========================================================================
  // 3. AI TUTOR (Strictly OpenRouter 7-Key Rotation — NEVER Groq!)
  // =========================================================================
  if (pathname === '/api/tutor/session' && method === 'POST') {
    const body = await parseBody(req);
    const prompt = cleanText(body.prompt, 1500);
    if (!prompt) return sendJson(res, 400, { error: 'Enter a concept, passage, or question for the AI Tutor.' });

    const mode = ['explain', 'passage', 'option_analysis', 'hint', 'socratic', 'changed_fact', 'transfer'].includes(body.mode)
      ? body.mode
      : 'explain';
    const depth = ['beginner', 'standard', 'advanced'].includes(body.depth) ? body.depth : 'standard';
    const section = normalizeSectionKey(body.section || 'general');
    const lockedTestMode = Boolean(body.locked_test_mode);

    let materialContext = '';
    let citedSource = null;
    if (body.material_id) {
      const mats = await db.select('study_materials', `id=eq.${encodeURIComponent(body.material_id)}&limit=1`).catch(() => []);
      if (mats[0]) {
        citedSource = { id: mats[0].id, title: mats[0].title };
        const chunks = Array.isArray(mats[0].chunks_json) ? mats[0].chunks_json : [];
        const qWords = prompt.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
        const ranked = chunks
          .map((c) => {
            const lower = String(c.content || '').toLowerCase();
            const hits = qWords.reduce((s, w) => s + (lower.includes(w) ? 1 : 0), 0);
            return { ...c, hits };
          })
          .sort((a, b) => b.hits - a.hits)
          .slice(0, 3);
        materialContext = ranked.map((c) => `[Source: ${mats[0].title}, Page ${c.page}]\n${c.content}`).join('\n\n');
      }
    }

    const helpModeMap = {
      explain: 'concept_lesson',
      passage: 'passage_analysis',
      option_analysis: 'full_explanation',
      hint: 'hint',
      socratic: 'socratic',
      changed_fact: 'full_explanation',
      transfer: 'full_explanation'
    };
    const userMsg = [
      `HELP_MODE: ${helpModeMap[mode] || 'concept_lesson'}`,
      `DEPTH: ${depth === 'beginner' ? 'simple' : depth}`,
      `TEST_STATE: ${lockedTestMode ? 'locked' : 'practice'}`,
      `ALLOWED_DURING_TEST: ${lockedTestMode ? 'true' : 'false'}`,
      `SECTION_AND_SKILL: ${JSON.stringify({ section, mode })}`,
      `QUESTION_OR_CONCEPT:\n${prompt}`,
      body.passage ? `PASSAGE_AND_OPTIONS:\n${cleanText(body.passage, 3500)}` : 'PASSAGE_AND_OPTIONS: null',
      materialContext ? `TRUSTED_CONTEXT:\n${materialContext}` : 'TRUSTED_CONTEXT: none'
    ].join('\n\n');

    const aiRes = await runPreparationAI({
      role: 'ai_tutor',
      userMessage: userMsg,
      openRouterKeys,
      userId: auth.userId || auth.profile?.user_id || '',
      db,
      context: { locked_test_mode: lockedTestMode, section, mode },
      maxTokens: 1500,
      temperature: 0.3,
      timeoutMs: 36000,
      deadlineMs: requestDeadlineMs
    });

    const orRes = { ok: aiRes.ok, model: aiRes.model, keySlot: aiRes.key_slot, error: aiRes.reason };
    const content = aiRes.ok
      ? aiRes.markdown
      : `### Study Helper (Quick Guide)\n\n**Your Question:** ${prompt}\n\n**Step-by-Step Approach:**\n1. Find the exact rule, main idea, or numbers stated directly in the passage.\n2. Separate facts given in the passage from outside assumptions.\n3. Eliminate options that are too extreme, only half-true, or flip cause and effect.\n\n> *Note: ${openRouterKeys.length ? 'Live Study AI was temporarily busy. Try again in a few seconds.' : 'Add your free Study AI keys in Settings to unlock full live explanations.'}*`;

    const entry = {
      id: `tutor_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      mode,
      depth,
      section,
      locked_test_mode: lockedTestMode,
      prompt,
      response: content,
      model: orRes.ok ? 'Live Study AI' : 'Quick Guide',
      key_slot: orRes.keySlot || null,
      cited_source: citedSource,
      created_at: new Date().toISOString()
    };

    let history = [entry];
    try {
      const existing = await db.select('app_state_store', 'namespace=eq.ai_tutor&state_key=eq.chat_history&limit=1');
      const prev = Array.isArray(existing?.[0]?.data?.items) ? existing[0].data.items : [];
      history = [entry, ...prev].slice(0, 40);
      await db.upsert(
        'app_state_store',
        { namespace: 'ai_tutor', state_key: 'chat_history', data: { items: history }, updated_at: new Date().toISOString() },
        'namespace,state_key'
      );
      await db.insert('learning_events', {
        event_type: 'tutor_session',
        source_entity_type: 'ai_tutor',
        source_entity_id: entry.id,
        provenance: 'openrouter',
        payload: { mode, depth, section, locked_test_mode: lockedTestMode }
      }).catch(() => {});
      await redis.invalidateAnalyticsCache();
    } catch {}

    return sendJson(res, 200, { entry, tutor_history: history, fallback: !orRes.ok });
  }

  if (pathname === '/api/tutor/history' && method === 'DELETE') {
    await db.upsert(
      'app_state_store',
      { namespace: 'ai_tutor', state_key: 'chat_history', data: { items: [] }, updated_at: new Date().toISOString() },
      'namespace,state_key'
    ).catch(() => {});
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { cleared: true, items: [] });
  }

  // =========================================================================
  // 4. SPACED REPETITION & REVISION ENGINE
  // =========================================================================
  if (pathname === '/api/revision' && method === 'GET') {
    const items = await db.select('revision_items', 'state=neq.withdrawn&order=due_date.asc&limit=300').catch(() => []);
    return sendJson(res, 200, { items, today: todayIso });
  }

  if (pathname === '/api/revision/items' && method === 'POST') {
    const body = await parseBody(req);
    const prompt = cleanText(body.prompt, 600);
    if (!prompt) return sendJson(res, 400, { error: 'Revision card prompt is required.' });
    const ins = await db.insert('revision_items', {
      item_type: cleanText(body.item_type || 'manual_card', 40),
      section: normalizeSectionKey(body.section || 'general'),
      skill_key: body.skill_key && SKILL_MAP[body.skill_key] ? body.skill_key : null,
      topic_key: cleanText(body.topic_key || '', 80) || null,
      prompt,
      expected_answer: cleanText(body.expected_answer || '', 600),
      explanation: cleanText(body.explanation || '', 1500),
      source_ref: cleanText(body.source_ref || 'Personal Note', 120),
      due_date: body.due_date || todayIso,
      interval_days: 1,
      state: 'new',
      confidence: 'low'
    });
    await rebuildTodayPlanPersisted({ db, auth, tz });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, { item: Array.isArray(ins) ? ins[0] : ins });
  }

  const revReviewMatch = pathname.match(/^\/api\/revision\/([^/]+)\/review$/);
  if (revReviewMatch && method === 'POST') {
    const itemId = decodeURIComponent(revReviewMatch[1]);
    const rows = await db.select('revision_items', `id=eq.${encodeURIComponent(itemId)}&limit=1`);
    if (!rows.length) return sendJson(res, 404, { error: 'Revision item not found.' });
    const item = rows[0];
    const body = await parseBody(req);
    const grade = ['again', 'hard', 'good', 'easy'].includes(body.recall_grade) ? body.recall_grade : 'good';
    const next = computeNextRevisionSchedule(item, grade, todayIso);

    const updated = await db.update('revision_items', `id=eq.${encodeURIComponent(itemId)}`, {
      due_date: next.due_date,
      interval_days: next.interval_days,
      ease_factor: next.ease_factor,
      repetitions: next.repetitions,
      lapses: next.lapses,
      state: next.state,
      confidence: next.confidence,
      version: Number(item.version || 1) + 1,
      updated_at: new Date().toISOString()
    });

    await db.insert('revision_reviews', {
      revision_item_id: itemId,
      review_date: todayIso,
      recall_grade: grade,
      time_seconds: body.time_seconds ? clampInt(body.time_seconds, 1, 3600) : null,
      was_correct: next.was_correct,
      prev_interval_days: Number(item.interval_days || 1),
      next_interval_days: next.interval_days
    }).catch(() => {});

    await db.insert('learning_events', {
      event_type: 'revision_reviewed',
      source_entity_type: 'revision_item',
      source_entity_id: itemId,
      provenance: 'revision_engine',
      payload: { recall_grade: grade, next_due_date: next.due_date, next_interval_days: next.interval_days }
    }).catch(() => {});

    await rebuildTodayPlanPersisted({ db, auth, tz });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { item: Array.isArray(updated) ? updated[0] : updated, schedule: next });
  }

  const revDelMatch = pathname.match(/^\/api\/revision\/([^/]+)$/);
  if (revDelMatch && method === 'DELETE') {
    const itemId = decodeURIComponent(revDelMatch[1]);
    await db.remove('revision_items', `id=eq.${encodeURIComponent(itemId)}`);
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { deleted: itemId });
  }

  // =========================================================================
  // 5. CURRENT AFFAIRS COMMAND CENTRE
  // =========================================================================
  if (pathname === '/api/current-affairs' && method === 'GET') {
    const items = await db.select('current_affairs_items', 'order=published_date.desc,created_at.desc&limit=100').catch(() => []);
    return sendJson(res, 200, { items, themes: CURRENT_AFFAIRS_THEMES });
  }

  if (pathname === '/api/current-affairs' && method === 'POST') {
    const body = await parseBody(req);
    const headline = cleanText(body.headline || body.title, 240);
    if (!headline) return sendJson(res, 400, { error: 'Headline is required.' });

    const ins = await db.insert('current_affairs_items', {
      theme: CURRENT_AFFAIRS_THEMES.includes(body.theme) ? body.theme : 'National',
      headline,
      event_date: body.event_date || null,
      published_date: body.published_date || todayIso,
      what_happened: cleanText(body.what_happened || body.summary || '', 1500),
      why_it_matters: cleanText(body.why_it_matters || '', 1000),
      background: cleanText(body.background || '', 1500),
      important_facts: Array.isArray(body.important_facts) ? body.important_facts.slice(0, 12) : [],
      connected_topics: Array.isArray(body.connected_topics) ? body.connected_topics.slice(0, 10) : [],
      source_links: Array.isArray(body.source_links) ? body.source_links.slice(0, 5) : [],
      recall_questions: Array.isArray(body.recall_questions) ? body.recall_questions.slice(0, 6) : [],
      is_updated: Boolean(body.is_updated),
      revision_due_date: todayIso
    });
    await rebuildTodayPlanPersisted({ db, auth, tz });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, { item: Array.isArray(ins) ? ins[0] : ins });
  }

  if (pathname === '/api/current-affairs/generate' && method === 'POST') {
    const body = await parseBody(req);
    const topic = cleanText(body.topic, 200);
    const theme = CURRENT_AFFAIRS_THEMES.includes(body.theme) ? body.theme : 'National';
    const sourceUrl = cleanText(body.source_url || '', 300);
    if (!topic) return sendJson(res, 400, { error: 'Enter a news topic or paste article notes.' });

    const sys = `You are a CLAT UG Current Affairs & GK briefing organizer.
Do NOT invent unverified headlines or fake URLs. Structure the user's topic clearly for CLAT exam prep.
Return ONLY valid JSON:
{
  "headline": "string",
  "what_happened": "string",
  "why_it_matters": "string (CLAT exam relevance)",
  "background": "string (static GK / constitutional / institutional context)",
  "important_facts": ["fact 1", "fact 2", "fact 3"],
  "connected_topics": ["topic 1", "topic 2"],
  "recall_questions": [{ "q": "question", "a": "short answer" }]
}`;

    const orRes = await callOpenRouterSmart({
      keys: openRouterKeys,
      redis,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: `Theme: ${theme}\nTopic / Notes: ${topic}${sourceUrl ? `\nSource URL: ${sourceUrl}` : ''}` }
      ],
      temperature: 0.3,
      maxTokens: 1200,
      deadlineMs: requestDeadlineMs
    });

    const parsed = orRes.ok ? extractJsonObject(orRes.content) : null;
    const payload = {
      theme,
      headline: cleanText(parsed?.headline || topic, 240),
      event_date: body.event_date || todayIso,
      published_date: todayIso,
      what_happened: cleanText(parsed?.what_happened || topic, 1500),
      why_it_matters: cleanText(parsed?.why_it_matters || 'Review constitutional, institutional, and chronological links for CLAT GK.', 1000),
      background: cleanText(parsed?.background || '', 1500),
      important_facts: Array.isArray(parsed?.important_facts) ? parsed.important_facts.slice(0, 8) : [],
      connected_topics: Array.isArray(parsed?.connected_topics) ? parsed.connected_topics.slice(0, 6) : [theme],
      source_links: sourceUrl ? [sourceUrl] : [],
      recall_questions: Array.isArray(parsed?.recall_questions) ? parsed.recall_questions.slice(0, 4) : [],
      revision_due_date: todayIso
    };

    const ins = await db.insert('current_affairs_items', payload);
    await rebuildTodayPlanPersisted({ db, auth, tz });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, {
      item: Array.isArray(ins) ? ins[0] : ins,
      ai_used: Boolean(parsed),
      model: orRes.ok ? orRes.model : 'Structured Manual Template'
    });
  }

  const caToRevMatch = pathname.match(/^\/api\/current-affairs\/([^/]+)\/to-revision$/);
  if (caToRevMatch && method === 'POST') {
    const id = decodeURIComponent(caToRevMatch[1]);
    const rows = await db.select('current_affairs_items', `id=eq.${encodeURIComponent(id)}&limit=1`);
    if (!rows.length) return sendJson(res, 404, { error: 'Current affairs item not found.' });
    const ca = rows[0];
    const firstQ = Array.isArray(ca.recall_questions) && ca.recall_questions[0] ? ca.recall_questions[0] : null;
    const ins = await db.insert('revision_items', {
      item_type: 'current_affairs',
      section: 'gk',
      skill_key: 'gk_event_recall',
      topic_key: ca.theme,
      prompt: firstQ?.q || `CLAT GK Recall (${ca.theme}): ${ca.headline} — what happened and why does it matter?`,
      expected_answer: firstQ?.a || ca.why_it_matters || ca.what_happened,
      explanation: [ca.what_happened, ca.background].filter(Boolean).join('\n\n'),
      source_ref: `CA · ${ca.headline}`,
      source_entity_type: 'current_affairs',
      source_entity_id: ca.id,
      due_date: todayIso,
      interval_days: 1,
      state: 'new',
      confidence: 'medium'
    });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, { item: Array.isArray(ins) ? ins[0] : ins });
  }

  const caDelMatch = pathname.match(/^\/api\/current-affairs\/([^/]+)$/);
  if (caDelMatch && method === 'DELETE') {
    const id = decodeURIComponent(caDelMatch[1]);
    await db.remove('current_affairs_items', `id=eq.${encodeURIComponent(id)}`);
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { deleted: id });
  }

  // =========================================================================
  // 6. STUDY LIBRARY / PERSONAL VAULT (Grounded Citations via OpenRouter)
  // =========================================================================
  if (pathname === '/api/materials' && method === 'GET') {
    const items = await db.select('study_materials', 'order=created_at.desc&limit=60').catch(() => []);
    return sendJson(res, 200, { items });
  }

  if (pathname === '/api/materials' && method === 'POST') {
    const body = await parseBody(req);
    const title = cleanText(body.title, 180);
    const contentText = String(body.content_text || '').trim().slice(0, 80000);
    if (!title || !contentText) return sendJson(res, 400, { error: 'Document title and content text are required.' });

    const chunks = splitIntoPageChunks(contentText);
    const ins = await db.insert('study_materials', {
      title,
      material_type: cleanText(body.material_type || 'notes', 40),
      section: normalizeSectionKey(body.section || 'general'),
      source_filename: cleanText(body.source_filename || '', 160),
      processing_status: 'ready',
      page_count: Math.max(1, chunks.length),
      content_text: contentText.slice(0, 40000),
      chunks_json: chunks,
      tags: Array.isArray(body.tags) ? body.tags.slice(0, 10) : []
    });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, { material: Array.isArray(ins) ? ins[0] : ins });
  }

  const matAskMatch = pathname.match(/^\/api\/materials\/([^/]+)\/ask$/);
  if (matAskMatch && method === 'POST') {
    const id = decodeURIComponent(matAskMatch[1]);
    const rows = await db.select('study_materials', `id=eq.${encodeURIComponent(id)}&limit=1`);
    if (!rows.length) return sendJson(res, 404, { error: 'Study material not found.' });
    const mat = rows[0];
    const body = await parseBody(req);
    const question = cleanText(body.question || 'Summarize the key exam takeaways with page citations.', 600);

    const chunks = Array.isArray(mat.chunks_json) && mat.chunks_json.length ? mat.chunks_json : splitIntoPageChunks(mat.content_text);
    const qWords = question.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const topChunks = chunks
      .map((c) => {
        const lower = String(c.content || '').toLowerCase();
        const hits = qWords.reduce((s, w) => s + (lower.includes(w) ? 1 : 0), 0);
        return { ...c, hits };
      })
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 4);

    const excerptBlock = topChunks.map((c) => `[${mat.title}, Page ${c.page}]\n${c.content}`).join('\n\n');

    const chunksPayload = topChunks.map((c) => ({
      document_id: mat.id,
      filename: mat.title,
      page: c.page,
      text: String(c.content || '').slice(0, 1400)
    }));
    const aiRes = await runPreparationAI({
      role: 'library_tutor',
      userMessage: `STUDENT_QUESTION:\n${question}\n\nRETRIEVED_DOCUMENT_CHUNKS:\n${JSON.stringify(chunksPayload)}\n\nREQUESTED_MODE: answer`,
      openRouterKeys,
      userId: auth.userId || auth.profile?.user_id || '',
      db,
      context: { material_id: mat.id },
      maxTokens: 1300,
      temperature: 0.2,
      timeoutMs: 36000,
      deadlineMs: requestDeadlineMs
    });
    const orRes = { ok: aiRes.ok, model: aiRes.model, keySlot: aiRes.key_slot };
    const citations = topChunks.map((c) => ({ document: mat.title, page: c.page }));
    const answer = aiRes.ok
      ? aiRes.markdown
      : `### Matching Excerpts from ${mat.title}\n\n${topChunks
          .map((c) => `**Page ${c.page}:**\n> ${String(c.content).slice(0, 320)}...`)
          .join('\n\n')}\n\n*Add your free Study AI keys in Settings to get full page-cited answers from your notes.*`;

    return sendJson(res, 200, {
      answer,
      citations,
      model: orRes.ok ? 'Live Study AI' : 'Direct Excerpt Search',
      key_slot: orRes.keySlot || null
    });
  }

  const matDelMatch = pathname.match(/^\/api\/materials\/([^/]+)$/);
  if (matDelMatch && method === 'DELETE') {
    const id = decodeURIComponent(matDelMatch[1]);
    await db.remove('study_materials', `id=eq.${encodeURIComponent(id)}`);
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { deleted: id });
  }

  // =========================================================================
  // 7. ADAPTIVE PLANNER & SKILL MAP ENDPOINTS
  // =========================================================================
  if (pathname === '/api/preparation/today' && method === 'GET') {
    const plan = await rebuildTodayPlanPersisted({ db, auth, tz });
    return sendJson(res, 200, { plan });
  }

  if (pathname === '/api/preparation/rebuild' && method === 'POST') {
    const body = await parseBody(req);
    const mins = body.available_minutes ? clampInt(body.available_minutes, 15, 240) : null;
    if (mins) {
      const nextMeta = { ...(auth.profile?.metadata || {}), daily_study_minutes: mins };
      await db.update('profile', `id=eq.${auth.profile.id}`, { metadata: nextMeta, updated_at: new Date().toISOString() }).catch(() => {});
      auth.profile.metadata = nextMeta;
    }
    const plan = await rebuildTodayPlanPersisted({ db, auth, tz, availableMinutesOverride: mins });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { plan });
  }

  const taskPatchMatch = pathname.match(/^\/api\/preparation\/tasks\/([^/]+)$/);
  if (taskPatchMatch && method === 'PATCH') {
    const taskId = decodeURIComponent(taskPatchMatch[1]);
    const body = await parseBody(req);
    const rawStatus = String(body.status || '').trim().toLowerCase();
    const STATUS_MAP = {
      not_started: 'pending',
      pending: 'pending',
      in_progress: 'in_progress',
      partially_completed: 'in_progress',
      completed: 'completed',
      done: 'completed',
      skipped: 'skipped',
      swapped: 'swapped'
    };
    const dbStatus = STATUS_MAP[rawStatus];
    if (!dbStatus) {
      return sendJson(res, 400, {
        error: `Unsupported task status "${body.status}". Allowed: not_started, pending, in_progress, partially_completed, completed, skipped, swapped.`
      });
    }
    const patchRow = {
      status: dbStatus,
      updated_at: new Date().toISOString()
    };
    if (body.due_date) patchRow.due_date = String(body.due_date).slice(0, 10);
    const updated = await db.update('preparation_tasks', `id=eq.${encodeURIComponent(taskId)}`, patchRow);

    // Persist V11 extended status (partially_completed) & optional actual_minutes without violating DB CHECK constraint
    const ovRows = await db
      .select('app_state_store', 'namespace=eq.v11&state_key=eq.task_overrides&limit=1')
      .catch(() => []);
    const overrides = (ovRows?.[0]?.data && typeof ovRows[0].data === 'object') ? { ...ovRows[0].data } : {};
    const nextOv = { ...(overrides[taskId] || {}) };
    if (rawStatus === 'partially_completed') nextOv.status = 'partially_completed';
    else delete nextOv.status;
    if (body.actual_minutes !== undefined && Number.isFinite(Number(body.actual_minutes))) {
      nextOv.actual_minutes = clampInt(body.actual_minutes, 0, 480);
    }
    if (Object.keys(nextOv).length > 0) overrides[taskId] = nextOv;
    else delete overrides[taskId];
    await db.upsert(
      'app_state_store',
      { namespace: 'v11', state_key: 'task_overrides', data: overrides, updated_at: new Date().toISOString() },
      'namespace,state_key'
    ).catch(() => {});

    await redis.invalidateAnalyticsCache();
    const taskOut = Array.isArray(updated) ? updated[0] : updated;
    return sendJson(res, 200, {
      task: taskOut ? { ...taskOut, v11_status: rawStatus === 'partially_completed' ? 'partially_completed' : dbStatus } : null
    });
  }

  if (pathname === '/api/analytics/skill-map' && method === 'GET') {
    const [questionLogs, mocks, errorLogs, revisionItems, bp] = await Promise.all([
      db.select('question_logs', 'order=created_at.desc&limit=1000').catch(() => []),
      db.select('mocks', 'order=mock_date.desc&limit=200').catch(() => []),
      db.select('error_logs', 'order=error_date.desc&limit=500').catch(() => []),
      db.select('revision_items', 'state=neq.withdrawn&limit=400').catch(() => []),
      getActiveBlueprint()
    ]);
    const v9 = computeV9AdvancedAnalytics({ questionLogs, mocks, errorLogs, revisionItems, blueprint: bp, todayIso });
    return sendJson(res, 200, v9);
  }

  // =========================================================================
  // 8. HARDENED PREPARATION-AI ROLES (ISOLATED FROM GROQ AI ANALYST)
  // =========================================================================

  if (pathname === '/api/preparation/parse-input' && method === 'POST') {
    const body = await parseBody(req);
    const studentText = cleanText(body.text || body.student_text, 1200);
    if (!studentText) return sendJson(res, 400, { error: 'Enter an activity description to parse.' });

    const aiRes = await runPreparationAI({
      role: 'input_parser',
      userMessage: `STUDENT_ENTRY:\n${studentText}\n\nCURRENT_LOCAL_DATE: ${todayIso}\nTIMEZONE: ${tz}\nSECTION_ALIAS_MAP: {"en":"english","eng":"english","english":"english","le":"legal","legal":"legal","lr":"logical","logical":"logical","cr":"logical","qt":"qt","quant":"qt","maths":"qt","gk":"gk","ca":"gk","current affairs":"gk"}`,
      openRouterKeys,
      userId: auth.userId || auth.profile?.user_id || '',
      db,
      maxTokens: 900,
      temperature: 0.1
    });

    if (!aiRes.ok) {
      return sendJson(res, 200, {
        status: 'needs_clarification',
        activity_type: 'unknown',
        draft: { activity_date: todayIso, notes: studentText },
        needs_confirmation: true,
        confirmation_summary: 'AI parser offline — please confirm fields manually.',
        fallback: true
      });
    }
    return sendJson(res, 200, { ...aiRes.data, model: aiRes.model, healed: aiRes.healed, fallback: false });
  }

  if (pathname === '/api/preparation/diagnose-question' && method === 'POST') {
    const body = await parseBody(req);
    const section = normalizeSectionKey(body.section || 'general');
    const selected = cleanText(body.selected_option, 4).toUpperCase() || null;
    const correct = cleanText(body.correct_option, 4).toUpperCase() || null;
    const keyStatus = String(body.answer_key_status || (correct ? 'verified' : 'missing')).toLowerCase();

    if (keyStatus !== 'verified' || !selected || !correct) {
      return sendJson(res, 200, {
        status: 'unverified_attempt',
        question_ref: body.question_ref || null,
        section,
        diagnosis_candidates: [{ error_code: 'NOT_SURE', root_cause: 'Not sure', evidence: 'Verified answer key and selected option are required before diagnosing.', confidence: 0, is_confirmed: false }],
        student_confirmation_required: true,
        recommended_learning_action: 'Verify the official answer key first before tagging a mistake cause.',
        fallback: false
      });
    }

    const aiRes = await runPreparationAI({
      role: 'question_diagnosis',
      userMessage: [
        `QUESTION_REF: ${body.question_ref || 'null'}`,
        `SECTION: ${section}`,
        `QUESTION_AND_PASSAGE:\n${cleanText(body.passage_text || '', 2500)}\n\n${cleanText(body.question_text || '', 1000)}`,
        `SELECTED_OPTION: ${selected}`,
        `CORRECT_OPTION: ${correct}`,
        `ANSWER_KEY_STATUS: verified`,
        `STUDENT_REASONING: ${cleanText(body.student_reasoning || 'Not provided', 600)}`,
        `CONFIDENCE_AND_TIME: ${JSON.stringify({ confidence: body.confidence_level || 'medium', time_seconds: body.time_seconds ?? null })}`,
        `ALLOWED_SKILL_TAXONOMY: ${JSON.stringify(SKILL_TAXONOMY.filter((s) => s.section === section || section === 'general').map((s) => ({ key: s.key, label: s.label })))}`
      ].join('\n\n'),
      openRouterKeys,
      userId: auth.userId || auth.profile?.user_id || '',
      db,
      context: { question_ref: body.question_ref || null, section },
      maxTokens: 1000,
      temperature: 0.2
    });

    if (!aiRes.ok) {
      return sendJson(res, 200, {
        status: 'insufficient_evidence',
        question_ref: body.question_ref || null,
        section,
        diagnosis_candidates: [{ error_code: 'NOT_SURE', root_cause: 'Not sure', evidence: 'Study AI is currently offline — choose your mistake reason manually.', confidence: 0.3, is_confirmed: false }],
        student_confirmation_required: true,
        recommended_learning_action: 'Review the passage line that justifies the correct option and select an error code.',
        fallback: true
      });
    }
    return sendJson(res, 200, { ...aiRes.data, model: aiRes.model, healed: aiRes.healed, fallback: false });
  }

  if (pathname === '/api/preparation/ask' && method === 'POST') {
    const body = await parseBody(req);
    const question = cleanText(body.question || body.prompt, 800);
    if (!question) return sendJson(res, 400, { error: 'Ask a question about your CLAT preparation.' });

    const [qLogs, revItems, mocks, tasks] = await Promise.all([
      db.select('question_logs', 'order=created_at.desc&limit=400').catch(() => []),
      db.select('revision_items', 'order=due_date.asc&limit=200').catch(() => []),
      db.select('mocks', 'order=mock_date.desc&limit=30').catch(() => []),
      db.select('preparation_tasks', 'order=created_at.desc&limit=30').catch(() => [])
    ]);
    const skillMap = computeSkillMasteryMap(qLogs, todayIso);
    const snapshot = {
      as_of: todayIso,
      question_logs_count: qLogs.length,
      mocks_count: mocks.length,
      due_revisions_count: revItems.filter((r) => r.state !== 'withdrawn' && String(r.due_date || '') <= todayIso).length,
      top_weak_skills: skillMap.filter((s) => s.evidence_count >= 5).sort((a, b) => a.estimate_pct - b.estimate_pct).slice(0, 6),
      candidate_tasks: tasks.filter((t) => t.status === 'pending').slice(0, 6).map((t) => ({ id: t.id, title: t.title, minutes: t.expected_minutes, section: t.section }))
    };

    const aiRes = await runPreparationAI({
      role: 'preparation_twin',
      userMessage: `STUDENT_QUESTION: ${question}\n\nLEARNER_SNAPSHOT: ${JSON.stringify(snapshot)}`,
      openRouterKeys,
      userId: auth.userId || auth.profile?.user_id || '',
      db,
      maxTokens: 1200,
      temperature: 0.25
    });

    if (!aiRes.ok) {
      return sendJson(res, 200, {
        status: 'answered',
        markdown: `### Preparation Snapshot (Offline Mode)\n\n- **Logged Questions:** ${snapshot.question_logs_count}\n- **Logged Mocks:** ${snapshot.mocks_count}\n- **Due Revisions Today:** ${snapshot.due_revisions_count}\n\n*Add your free Study AI keys in Settings to unlock live study coaching.*`,
        fallback: true
      });
    }
    return sendJson(res, 200, { ...aiRes.data, markdown: aiRes.markdown, model: aiRes.model, healed: aiRes.healed, fallback: false });
  }

  if (pathname === '/api/preparation/weekly-review' && method === 'POST') {
    const [qLogs, revReviews, tasks] = await Promise.all([
      db.select('question_logs', 'order=created_at.desc&limit=300').catch(() => []),
      db.select('revision_reviews', 'order=created_at.desc&limit=200').catch(() => []),
      db.select('preparation_tasks', 'order=created_at.desc&limit=50').catch(() => [])
    ]);
    const summaryPayload = {
      week_end: todayIso,
      completed_tasks: tasks.filter((t) => t.status === 'completed').slice(0, 20).map((t) => ({ title: t.title, section: t.section, minutes: t.expected_minutes })),
      pending_tasks: tasks.filter((t) => t.status === 'pending').slice(0, 10).map((t) => ({ id: t.id, title: t.title, section: t.section, minutes: t.expected_minutes })),
      questions_logged: qLogs.length,
      revision_reviews_completed: revReviews.length
    };

    const aiRes = await runPreparationAI({
      role: 'weekly_strategist',
      userMessage: `WEEK_END: ${todayIso}\n\nCOMPLETED_ACTIVITIES: ${JSON.stringify(summaryPayload)}`,
      openRouterKeys,
      userId: auth.userId || auth.profile?.user_id || '',
      db,
      context: { week_end: todayIso },
      maxTokens: 1300,
      temperature: 0.25
    });

    if (!aiRes.ok) {
      return sendJson(res, 200, {
        status: 'insufficient_week_data',
        markdown: `### Weekly Learning Review (Offline Mode)\n\n- **Completed Tasks:** ${summaryPayload.completed_tasks.length}\n- **Revision Reviews:** ${summaryPayload.revision_reviews_completed}\n- **Questions Logged:** ${summaryPayload.questions_logged}`,
        fallback: true
      });
    }
    return sendJson(res, 200, { ...aiRes.data, markdown: aiRes.markdown, model: aiRes.model, healed: aiRes.healed, fallback: false });
  }

  if (pathname === '/api/revision/draft-cards' && method === 'POST') {
    const body = await parseBody(req);
    const verifiedContent = cleanText(body.content || body.verified_content, 2500);
    if (!verifiedContent) return sendJson(res, 400, { error: 'Provide verified question/lesson content to draft revision cards.' });

    const aiRes = await runPreparationAI({
      role: 'revision_builder',
      userMessage: `ORIGIN_TYPE: ${cleanText(body.origin_type || 'manual', 40)}\nVERIFIED_CONTENT:\n${verifiedContent}\nMAXIMUM_CARD_COUNT: ${Math.min(5, Math.max(1, Number(body.max_cards || 2)))}`,
      openRouterKeys,
      userId: auth.userId || auth.profile?.user_id || '',
      db,
      context: { origin_type: body.origin_type || 'manual', max_cards: Math.min(5, Math.max(1, Number(body.max_cards || 2))) },
      maxTokens: 1000,
      temperature: 0.2
    });

    if (!aiRes.ok) {
      return sendJson(res, 200, {
        status: 'created_draft',
        cards: [{ temporary_id: 'R1', card_type: 'concept_recall', front: verifiedContent.slice(0, 140), back: verifiedContent.slice(0, 320), why_it_matters: 'Active recall card', source_refs: [], diagnosis_status: 'not_applicable', student_confirmation_required: true }],
        fallback: true
      });
    }
    return sendJson(res, 200, { ...aiRes.data, model: aiRes.model, healed: aiRes.healed, fallback: false });
  }

  return null; // Route not handled by V9 module
}
