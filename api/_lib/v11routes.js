// ArixCLAT V11 API Routes — Preparation Command, CLAT Syllabus, Mock Review 2.0,
// Exam Execution Strategy Lab, Revision Snooze, CSV Templates, Bulk Question Tagging + Undo, & Configurable Exam Plan

import {
  SYLLABUS_STATUS_FLOW,
  TASK_STATUS_FLOW,
  CLAT_SYLLABUS_TOPICS,
  computeSmartReschedulePlan
} from './v11engine.js';
import { SKILL_MAP } from './skills.js';
import { cleanText, clampInt } from './validator.js';
import { getLocalIsoDate } from './time.js';

const SYLLABUS_KEY_SET = new Set(CLAT_SYLLABUS_TOPICS.map((t) => t.key));

async function readV11Doc(db, key, fallback) {
  const rows = await db
    .select('app_state_store', `namespace=eq.v11&state_key=eq.${encodeURIComponent(key)}&limit=1`)
    .catch(() => []);
  const val = rows?.[0]?.payload;
  return val !== undefined && val !== null ? val : fallback;
}

async function writeV11Doc(db, key, payload) {
  await db.upsert(
    'app_state_store',
    {
      namespace: 'v11',
      state_key: key,
      payload,
      updated_at: new Date().toISOString()
    },
    'namespace,state_key'
  );
}

async function pushUndoEntry(db, entry) {
  const list = await readV11Doc(db, 'undo_log', []);
  const next = [
    {
      id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
      ...entry
    },
    ...(Array.isArray(list) ? list : [])
  ].slice(0, 25);
  await writeV11Doc(db, 'undo_log', next);
  return next[0];
}

export async function loadV11Store(db) {
  const rows = await db
    .select('app_state_store', 'namespace=eq.v11&limit=20')
    .catch(() => []);
  const out = {};
  for (const r of rows || []) {
    if (r && r.state_key) out[r.state_key] = r.payload;
  }
  return out;
}

export async function handleV11Routes({
  req,
  res,
  pathname,
  method,
  db,
  redis,
  tz,
  parseBody,
  sendJson,
  logAudit
}) {
  if (!pathname.startsWith('/api/v11/')) return false;
  const todayIso = getLocalIsoDate(tz);

  // 1. PREPARATION COMMAND — Custom Study Blocks & Task Lifecycle
  if (pathname === '/api/v11/command/blocks' && method === 'POST') {
    const body = await parseBody(req);
    const title = cleanText(body.title, 120);
    if (!title) return sendJson(res, 400, { error: 'Study block title is required.' });
    const block = {
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: cleanText(body.date || todayIso, 16).slice(0, 10),
      title,
      section: cleanText(body.section || 'general', 24).toLowerCase(),
      category: cleanText(body.category || 'self_study', 32).toLowerCase(),
      planned_minutes: clampInt(body.planned_minutes ?? 30, 5, 480),
      actual_minutes: clampInt(body.actual_minutes ?? 0, 0, 480),
      status: TASK_STATUS_FLOW.includes(body.status) ? body.status : 'not_started',
      postpone_count: 0,
      notes: cleanText(body.notes || '', 300),
      created_at: new Date().toISOString()
    };
    const list = await readV11Doc(db, 'command_blocks', []);
    const next = [block, ...(Array.isArray(list) ? list : [])].slice(0, 400);
    await writeV11Doc(db, 'command_blocks', next);
    await logAudit('v11_command_block', block.id, 'create', `Added study block "${title}" (${block.date})`);
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, { block });
  }

  const blockMatch = pathname.match(/^\/api\/v11\/command\/blocks\/([^/]+)$/);
  if (blockMatch && method === 'PATCH') {
    const id = decodeURIComponent(blockMatch[1]);
    const body = await parseBody(req);
    const list = await readV11Doc(db, 'command_blocks', []);
    const arr = Array.isArray(list) ? [...list] : [];
    const idx = arr.findIndex((b) => String(b.id) === id);
    if (idx < 0) return sendJson(res, 404, { error: 'Study block not found.' });

    const prev = arr[idx];
    const updated = {
      ...prev,
      ...(body.title !== undefined ? { title: cleanText(body.title, 120) || prev.title } : {}),
      ...(body.date !== undefined ? { date: cleanText(body.date, 16).slice(0, 10) } : {}),
      ...(body.section !== undefined ? { section: cleanText(body.section, 24).toLowerCase() } : {}),
      ...(body.category !== undefined ? { category: cleanText(body.category, 32).toLowerCase() } : {}),
      ...(body.planned_minutes !== undefined ? { planned_minutes: clampInt(body.planned_minutes, 5, 480) } : {}),
      ...(body.actual_minutes !== undefined ? { actual_minutes: clampInt(body.actual_minutes, 0, 480) } : {}),
      ...(body.status !== undefined && TASK_STATUS_FLOW.includes(body.status) ? { status: body.status } : {}),
      ...(body.notes !== undefined ? { notes: cleanText(body.notes, 300) } : {}),
      updated_at: new Date().toISOString()
    };
    if (body.date && body.date > prev.date) {
      updated.postpone_count = Number(prev.postpone_count || 0) + 1;
    }
    arr[idx] = updated;
    await writeV11Doc(db, 'command_blocks', arr);
    await pushUndoEntry(db, { entity: 'command_block', action: 'update', target_id: id, previous: prev });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { block: updated });
  }

  if (blockMatch && method === 'DELETE') {
    const id = decodeURIComponent(blockMatch[1]);
    const list = await readV11Doc(db, 'command_blocks', []);
    const arr = Array.isArray(list) ? [...list] : [];
    const removed = arr.find((b) => String(b.id) === id);
    const next = arr.filter((b) => String(b.id) !== id);
    await writeV11Doc(db, 'command_blocks', next);
    if (removed) await pushUndoEntry(db, { entity: 'command_block', action: 'delete', target_id: id, previous: removed });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { deleted: true });
  }

  if (pathname === '/api/v11/command/reschedule' && method === 'POST') {
    const body = await parseBody(req);
    const dailyBudget = clampInt(body.daily_budget ?? 180, 30, 600);
    const list = await readV11Doc(db, 'command_blocks', []);
    const arr = Array.isArray(list) ? [...list] : [];
    const overdue = arr.filter(
      (b) => String(b.date || '') < todayIso && ['not_started', 'in_progress', 'partially_completed'].includes(b.status)
    );
    const moves = computeSmartReschedulePlan(overdue, arr, todayIso, dailyBudget);
    const moveMap = new Map(moves.map((m) => [String(m.id), m]));
    const next = arr.map((b) => {
      const mv = moveMap.get(String(b.id));
      if (!mv) return b;
      return { ...b, date: mv.to_date, postpone_count: mv.postpone_count, updated_at: new Date().toISOString() };
    });
    await writeV11Doc(db, 'command_blocks', next);
    await logAudit('v11_command_reschedule', todayIso, 'reschedule', `Smart-rescheduled ${moves.length} unfinished task(s)`);
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { rescheduled: moves.length, moves });
  }

  // 2. COMPLETE CLAT SYLLABUS INTELLIGENCE
  const sylMatch = pathname.match(/^\/api\/v11\/syllabus\/([^/]+)$/);
  if (sylMatch && method === 'PUT') {
    const topicKey = decodeURIComponent(sylMatch[1]);
    if (!SYLLABUS_KEY_SET.has(topicKey)) {
      return sendJson(res, 400, { error: `Unknown CLAT syllabus topic key: ${topicKey}` });
    }
    const body = await parseBody(req);
    const status = SYLLABUS_STATUS_FLOW.includes(body.status) ? body.status : 'Not Started';
    const map = await readV11Doc(db, 'syllabus', {});
    const prev = map[topicKey] || null;
    const nextEntry = {
      status,
      notes: cleanText(body.notes ?? prev?.notes ?? '', 500),
      resource_ref: cleanText(body.resource_ref ?? prev?.resource_ref ?? '', 200),
      last_studied: body.last_studied !== undefined
        ? (cleanText(body.last_studied, 16).slice(0, 10) || null)
        : (['Learning', 'Studied', 'Practiced'].includes(status) ? todayIso : (prev?.last_studied || null)),
      last_revised: body.last_revised !== undefined
        ? (cleanText(body.last_revised, 16).slice(0, 10) || null)
        : (['Revised', 'Retained'].includes(status) ? todayIso : (prev?.last_revised || null)),
      updated_at: new Date().toISOString()
    };
    const nextMap = { ...(map && typeof map === 'object' ? map : {}), [topicKey]: nextEntry };
    await writeV11Doc(db, 'syllabus', nextMap);
    await pushUndoEntry(db, { entity: 'syllabus', action: 'update', target_id: topicKey, previous: prev });
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { topic_key: topicKey, entry: nextEntry });
  }

  // 3. MOCK REVIEW STUDIO 2.0 — Pre-Mock Plan & Post-Review Improvement Record
  const mockPlanMatch = pathname.match(/^\/api\/v11\/mocks\/([^/]+)\/plan$/);
  if (mockPlanMatch && method === 'PUT') {
    const mockId = decodeURIComponent(mockPlanMatch[1]);
    const body = await parseBody(req);
    const plans = await readV11Doc(db, 'mock_plans', {});
    const prev = plans[mockId] || {};
    const nextPlan = {
      purpose: ['benchmark', 'speed', 'accuracy', 'simulation'].includes(body.purpose) ? body.purpose : (prev.purpose || 'benchmark'),
      target_score: body.target_score !== undefined && body.target_score !== '' ? Number(body.target_score) : (prev.target_score ?? null),
      section_order: cleanText(body.section_order ?? prev.section_order ?? '', 120),
      time_budgets: body.time_budgets && typeof body.time_budgets === 'object' ? body.time_budgets : (prev.time_budgets || {}),
      intended_strategy: cleanText(body.intended_strategy ?? prev.intended_strategy ?? '', 400),
      corrective_actions: Array.isArray(body.corrective_actions)
        ? body.corrective_actions.map((x) => cleanText(x, 200)).filter(Boolean).slice(0, 10)
        : (prev.corrective_actions || []),
      review_completed_at: body.mark_review_complete ? new Date().toISOString() : (prev.review_completed_at || null),
      updated_at: new Date().toISOString()
    };
    const nextPlans = { ...(plans && typeof plans === 'object' ? plans : {}), [mockId]: nextPlan };
    await writeV11Doc(db, 'mock_plans', nextPlans);

    // Optional: push corrective actions directly into Preparation Command blocks
    let pushedTasks = 0;
    if (body.push_to_command && nextPlan.corrective_actions.length) {
      const blocks = await readV11Doc(db, 'command_blocks', []);
      const arr = Array.isArray(blocks) ? [...blocks] : [];
      for (const act of nextPlan.corrective_actions) {
        arr.unshift({
          id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          date: todayIso,
          title: `Mock Fix: ${act}`.slice(0, 120),
          section: 'general',
          category: 'mock_correction',
          planned_minutes: 30,
          actual_minutes: 0,
          status: 'not_started',
          postpone_count: 0,
          notes: `Linked from Mock Review 2.0 (${mockId})`,
          created_at: new Date().toISOString()
        });
        pushedTasks++;
      }
      await writeV11Doc(db, 'command_blocks', arr.slice(0, 400));
    }

    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { mock_id: mockId, plan: nextPlan, pushed_tasks: pushedTasks });
  }

  // 4. EXAM EXECUTION STRATEGY LABORATORY — Experiments
  if (pathname === '/api/v11/experiments' && method === 'POST') {
    const body = await parseBody(req);
    const title = cleanText(body.title, 120);
    if (!title) return sendJson(res, 400, { error: 'Experiment title is required.' });
    const exp = {
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title,
      experiment_type: cleanText(body.experiment_type || 'section_order', 40),
      hypothesis: cleanText(body.hypothesis || '', 300),
      section_order: cleanText(body.section_order || '', 120),
      time_allocation: cleanText(body.time_allocation || '', 160),
      start_date: cleanText(body.start_date || todayIso, 16).slice(0, 10),
      status: 'active',
      created_at: new Date().toISOString()
    };
    const list = await readV11Doc(db, 'strategy_experiments', []);
    await writeV11Doc(db, 'strategy_experiments', [exp, ...(Array.isArray(list) ? list : [])].slice(0, 60));
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, { experiment: exp });
  }

  const expMatch = pathname.match(/^\/api\/v11\/experiments\/([^/]+)$/);
  if (expMatch && method === 'DELETE') {
    const id = decodeURIComponent(expMatch[1]);
    const list = await readV11Doc(db, 'strategy_experiments', []);
    const next = (Array.isArray(list) ? list : []).filter((e) => String(e.id) !== id);
    await writeV11Doc(db, 'strategy_experiments', next);
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { deleted: true });
  }

  // 5. REVISION INTELLIGENCE 2.0 — Snooze / Reschedule
  if (pathname === '/api/v11/revision/snooze' && method === 'POST') {
    const body = await parseBody(req);
    const ids = Array.isArray(body.item_ids) ? body.item_ids.map((x) => cleanText(x, 64)).filter(Boolean) : [];
    const days = clampInt(body.days ?? 2, 1, 30);
    if (!ids.length) return sendJson(res, 400, { error: 'Select at least one revision card to snooze.' });
    const [y, m, d] = todayIso.split('-').map(Number);
    const newDue = new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
    let updated = 0;
    for (const id of ids.slice(0, 50)) {
      await db.update('revision_items', `id=eq.${encodeURIComponent(id)}`, {
        due_date: newDue,
        updated_at: new Date().toISOString()
      }).catch(() => {});
      updated++;
    }
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { snoozed: updated, new_due_date: newDue });
  }

  // 6. SAVED CSV IMPORT TEMPLATES PER MOCK PROVIDER
  if (pathname === '/api/v11/templates' && method === 'POST') {
    const body = await parseBody(req);
    const name = cleanText(body.name, 80);
    const provider = cleanText(body.provider || 'Custom', 60);
    if (!name) return sendJson(res, 400, { error: 'Template name is required.' });
    const tpl = {
      id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      provider,
      format: body.format === 'json' ? 'json' : 'csv',
      column_map: body.column_map && typeof body.column_map === 'object' ? body.column_map : {},
      sample_header: cleanText(body.sample_header || '', 300),
      created_at: new Date().toISOString()
    };
    const list = await readV11Doc(db, 'csv_templates', []);
    await writeV11Doc(db, 'csv_templates', [tpl, ...(Array.isArray(list) ? list : [])].slice(0, 30));
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 201, { template: tpl });
  }

  const tplMatch = pathname.match(/^\/api\/v11\/templates\/([^/]+)$/);
  if (tplMatch && method === 'DELETE') {
    const id = decodeURIComponent(tplMatch[1]);
    const list = await readV11Doc(db, 'csv_templates', []);
    await writeV11Doc(db, 'csv_templates', (Array.isArray(list) ? list : []).filter((t) => String(t.id) !== id));
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { deleted: true });
  }

  // 7. BULK QUESTION TAG CORRECTION + UNDO
  if (pathname === '/api/v11/questions/bulk-tag' && method === 'POST') {
    const body = await parseBody(req);
    const ids = Array.isArray(body.question_ids) ? body.question_ids.map((x) => cleanText(x, 64)).filter(Boolean).slice(0, 100) : [];
    if (!ids.length) return sendJson(res, 400, { error: 'Provide at least one question ID to update.' });
    const patch = { updated_at: new Date().toISOString() };
    if (body.skill_key !== undefined) patch.skill_key = SKILL_MAP[body.skill_key] ? body.skill_key : null;
    if (body.difficulty_level !== undefined) {
      const d = String(body.difficulty_level || '').toLowerCase();
      patch.difficulty_level = ['easy', 'standard', 'advanced'].includes(d) ? d : null;
    }
    if (body.confidence_level !== undefined) {
      const c = String(body.confidence_level || '').toLowerCase();
      patch.confidence_level = ['high', 'medium', 'low'].includes(c) ? c : null;
    }
    if (body.passage_ref !== undefined) patch.passage_ref = cleanText(body.passage_ref, 80) || null;

    const snapshots = [];
    for (const id of ids) {
      const prev = await db.select('question_logs', `id=eq.${encodeURIComponent(id)}&limit=1`).catch(() => []);
      if (prev[0]) {
        snapshots.push({
          id,
          skill_key: prev[0].skill_key,
          difficulty_level: prev[0].difficulty_level,
          confidence_level: prev[0].confidence_level,
          passage_ref: prev[0].passage_ref
        });
        await db.update('question_logs', `id=eq.${encodeURIComponent(id)}`, patch).catch(() => {});
      }
    }
    if (snapshots.length) {
      await pushUndoEntry(db, { entity: 'question_bulk_tag', action: 'bulk_update', snapshots });
    }
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { updated: snapshots.length });
  }

  if (pathname === '/api/v11/undo' && method === 'POST') {
    const list = await readV11Doc(db, 'undo_log', []);
    const arr = Array.isArray(list) ? [...list] : [];
    const latest = arr.shift();
    if (!latest) return sendJson(res, 404, { error: 'Nothing to undo.' });

    if (latest.entity === 'command_block') {
      const blocks = await readV11Doc(db, 'command_blocks', []);
      const bArr = Array.isArray(blocks) ? [...blocks] : [];
      if (latest.action === 'delete' && latest.previous) {
        bArr.unshift(latest.previous);
      } else if (latest.action === 'update' && latest.previous) {
        const i = bArr.findIndex((x) => String(x.id) === String(latest.target_id));
        if (i >= 0) bArr[i] = latest.previous;
      }
      await writeV11Doc(db, 'command_blocks', bArr);
    } else if (latest.entity === 'syllabus' && latest.target_id) {
      const map = await readV11Doc(db, 'syllabus', {});
      const nextMap = { ...(map || {}) };
      if (latest.previous) nextMap[latest.target_id] = latest.previous;
      else delete nextMap[latest.target_id];
      await writeV11Doc(db, 'syllabus', nextMap);
    } else if (latest.entity === 'question_bulk_tag' && Array.isArray(latest.snapshots)) {
      for (const snap of latest.snapshots) {
        await db.update('question_logs', `id=eq.${encodeURIComponent(snap.id)}`, {
          skill_key: snap.skill_key,
          difficulty_level: snap.difficulty_level,
          confidence_level: snap.confidence_level,
          passage_ref: snap.passage_ref,
          updated_at: new Date().toISOString()
        }).catch(() => {});
      }
    }
    await writeV11Doc(db, 'undo_log', arr);
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { undone: latest });
  }

  // 8. CONFIGURABLE EXAM COUNTDOWN & PREPARATION PHASES
  if (pathname === '/api/v11/exam-plan' && method === 'PUT') {
    const body = await parseBody(req);
    const examDate = cleanText(body.exam_date || '2027-12-05', 16).slice(0, 10);
    const plan = {
      exam_name: cleanText(body.exam_name || 'CLAT UG 2028', 80),
      exam_date: examDate,
      weekly_mock_target: clampInt(body.weekly_mock_target ?? 2, 0, 14),
      daily_minutes_target: clampInt(body.daily_minutes_target ?? 180, 30, 720),
      phases: Array.isArray(body.phases)
        ? body.phases.slice(0, 6).map((p, i) => ({
            key: cleanText(p.key || `phase_${i + 1}`, 32),
            name: cleanText(p.name || `Phase ${i + 1}`, 100),
            target_date: cleanText(p.target_date || examDate, 16).slice(0, 10),
            target_syllabus_pct: clampInt(p.target_syllabus_pct ?? 100, 0, 100),
            target_mocks: clampInt(p.target_mocks ?? 10, 0, 200)
          }))
        : undefined,
      updated_at: new Date().toISOString()
    };
    await writeV11Doc(db, 'exam_plan', plan);
    await redis.invalidateAnalyticsCache();
    return sendJson(res, 200, { exam_plan: plan });
  }

  return false;
}
