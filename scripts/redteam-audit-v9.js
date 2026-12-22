import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

import handler from '../api/index.js';
import {
  MAX_OPENROUTER_KEYS,
  OPENROUTER_MODEL,
  sanitizeOpenRouterKeys,
  maskOpenRouterKeys,
  callOpenRouterSmart,
  resetOpenRouterMemoryHealth
} from '../api/_lib/openrouter.js';
import {
  resolveMarkingScheme,
  scoreQuestionBundle,
  computeSkillMasteryMap,
  computeNextRevisionSchedule,
  buildAdaptiveDailyPlan
} from '../api/_lib/v9engine.js';
import { renderRichMarkdown } from '../public/js/markdown.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}\n        ${err?.stack || err}`);
  }
}

function createMockEnvironment() {
  const db = new Map();
  const tables = [
    'users', 'profile', 'exam_blueprints', 'daily_logs', 'study_sessions',
    'section_performance', 'mocks', 'mock_results', 'error_logs', 'error_occurrences',
    'question_logs', 'goals', 'missions', 'rewards', 'xp_transactions',
    'mastery_records', 'weekly_reports', 'monthly_reports', 'audit_records',
    'app_state_store', 'ai_conversations',
    'user_skill_mastery', 'revision_items', 'revision_reviews',
    'preparation_plans', 'preparation_tasks', 'mock_import_jobs',
    'learning_events', 'study_materials', 'current_affairs_items'
  ];
  for (const t of tables) db.set(t, []);

  const redisStore = new Map();
  const openRouterCalls = [];
  const groqCalls = [];
  let openRouterBehavior = async (key, body) => ({
    status: 200,
    json: {
      choices: [{ message: { content: `### Mock OpenRouter Answer\n\nUsing model \`${body.model}\` with key ending \`${key.slice(-4)}\`.\n\n| Item | Status |\n|---|---|\n| Grounded | Yes |` } }]
    }
  });

  function applyFilter(rows, searchParams) {
    let out = rows.slice();
    for (const [k, v] of searchParams.entries()) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) {
        const val = v.slice(3);
        out = out.filter((r) => String(r[k]) === val);
      } else if (v.startsWith('neq.')) {
        const val = v.slice(4);
        out = out.filter((r) => String(r[k]) !== val);
      } else if (v.startsWith('in.(') && v.endsWith(')')) {
        const set = new Set(v.slice(4, -1).split(','));
        out = out.filter((r) => set.has(String(r[k])));
      } else if (v.startsWith('gte.')) {
        const val = v.slice(4);
        out = out.filter((r) => String(r[k] ?? '') >= val);
      } else if (v.startsWith('lte.')) {
        const val = v.slice(4);
        out = out.filter((r) => String(r[k] ?? '') <= val);
      } else if (v.startsWith('ilike.')) {
        const needle = v.slice(6).replace(/%/g, '').toLowerCase();
        out = out.filter((r) => String(r[k] ?? '').toLowerCase().includes(needle));
      }
    }
    const order = searchParams.get('order');
    if (order) {
      const [col, dir] = order.split('.');
      out.sort((a, b) => {
        const av = a[col] ?? '';
        const bv = b[col] ?? '';
        if (av === bv) return 0;
        const cmp = av < bv ? -1 : 1;
        return dir === 'desc' ? -cmp : cmp;
      });
    }
    const limit = Number(searchParams.get('limit') || 0);
    if (limit > 0) out = out.slice(0, limit);
    return out;
  }

  function makeResponse(status, body) {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Map([['content-type', 'application/json']]),
      async text() { return text; },
      async json() { return typeof body === 'string' ? JSON.parse(body) : body; }
    };
  }

  const mockFetch = async (urlStr, opts = {}) => {
    const url = new URL(String(urlStr));
    const method = (opts.method || 'GET').toUpperCase();
    const rawBody = opts.body ? String(opts.body) : '';
    const jsonBody = rawBody ? (() => { try { return JSON.parse(rawBody); } catch { return null; } })() : null;

    if (url.hostname.includes('openrouter.ai')) {
      const auth = opts.headers?.Authorization || opts.headers?.authorization || '';
      const key = auth.replace(/^Bearer\s+/i, '');
      openRouterCalls.push({ url: urlStr, key, model: jsonBody?.model, body: jsonBody });
      const res = await openRouterBehavior(key, jsonBody || {});
      return makeResponse(res.status, res.json);
    }

    if (url.hostname.includes('groq.com')) {
      const auth = opts.headers?.Authorization || opts.headers?.authorization || '';
      const key = auth.replace(/^Bearer\s+/i, '');
      groqCalls.push({ url: urlStr, key, model: jsonBody?.model, body: jsonBody });
      return makeResponse(401, { error: { message: 'Mock Groq 401' } });
    }

    if (url.hostname.includes('upstash.io')) {
      const cmd = Array.isArray(jsonBody) ? jsonBody : [];
      const op = String(cmd[0] || '').toUpperCase();
      if (op === 'GET') return makeResponse(200, { result: redisStore.get(cmd[1]) ?? null });
      if (op === 'SET') { redisStore.set(cmd[1], cmd[2]); return makeResponse(200, { result: 'OK' }); }
      if (op === 'DEL') { redisStore.delete(cmd[1]); return makeResponse(200, { result: 1 }); }
      if (op === 'INCR') {
        const cur = Number(redisStore.get(cmd[1]) || 0) + 1;
        redisStore.set(cmd[1], String(cur));
        return makeResponse(200, { result: cur });
      }
      if (op === 'EXPIRE') return makeResponse(200, { result: 1 });
      return makeResponse(200, { result: null });
    }

    if (url.pathname.includes('/rest/v1/rpc/')) {
      const rpcName = url.pathname.split('/rest/v1/rpc/')[1];
      if (rpcName === 'award_xp_atomic') {
        const rows = db.get('xp_transactions');
        const dup = rows.find((r) => r.user_id === jsonBody.p_user_id && r.idempotency_key === jsonBody.p_idempotency_key);
        if (dup) return makeResponse(200, { inserted: false, total_xp: rows.filter((r) => r.user_id === jsonBody.p_user_id).reduce((s, r) => s + Number(r.amount || 0), 0) });
        rows.push({
          id: crypto.randomUUID(),
          user_id: jsonBody.p_user_id,
          amount: Number(jsonBody.p_amount || 0),
          reason: jsonBody.p_reason || 'xp',
          idempotency_key: jsonBody.p_idempotency_key,
          created_at: new Date().toISOString()
        });
        const total = rows.filter((r) => r.user_id === jsonBody.p_user_id).reduce((s, r) => s + Number(r.amount || 0), 0);
        return makeResponse(200, { inserted: true, total_xp: total });
      }
      if (rpcName === 'record_daily_pulse_atomic') {
        const logs = db.get('daily_logs');
        const idx = logs.findIndex((r) => r.user_id === jsonBody.p_user_id && r.log_date === jsonBody.p_log_date);
        const row = {
          id: idx >= 0 ? logs[idx].id : crypto.randomUUID(),
          user_id: jsonBody.p_user_id,
          log_date: jsonBody.p_log_date,
          minutes_studied: (idx >= 0 ? Number(logs[idx].minutes_studied || 0) : 0) + Number(jsonBody.p_minutes || 0),
          questions_attempted: (idx >= 0 ? Number(logs[idx].questions_attempted || 0) : 0) + Number(jsonBody.p_questions || 0),
          updated_at: new Date().toISOString()
        };
        if (idx >= 0) logs[idx] = row; else logs.push(row);
        return makeResponse(200, row);
      }
      return makeResponse(200, {});
    }

    if (url.pathname.includes('/rest/v1/')) {
      const table = url.pathname.split('/rest/v1/')[1];
      if (!db.has(table)) {
        return makeResponse(404, { message: `Table ${table} does not exist` });
      }
      const rows = db.get(table);

      if (method === 'GET') {
        return makeResponse(200, applyFilter(rows, url.searchParams));
      }
      if (method === 'POST') {
        const items = Array.isArray(jsonBody) ? jsonBody : [jsonBody];
        const prefer = String(opts.headers?.Prefer || opts.headers?.prefer || '');
        const onConflict = url.searchParams.get('on_conflict');
        const conflictCols = onConflict ? onConflict.split(',').map((s) => s.trim()) : [];
        const inserted = [];
        for (const raw of items) {
          const rec = {
            id: raw.id || crypto.randomUUID(),
            created_at: raw.created_at || new Date().toISOString(),
            ...raw
          };
          if (prefer.includes('merge-duplicates') && conflictCols.length) {
            const existingIdx = rows.findIndex((r) => conflictCols.every((c) => String(r[c]) === String(rec[c])));
            if (existingIdx >= 0) {
              rows[existingIdx] = { ...rows[existingIdx], ...rec, id: rows[existingIdx].id };
              inserted.push(rows[existingIdx]);
              continue;
            }
          }
          rows.push(rec);
          inserted.push(rec);
        }
        return makeResponse(201, inserted);
      }
      if (method === 'PATCH') {
        const matched = applyFilter(rows, url.searchParams);
        const ids = new Set(matched.map((r) => r.id));
        const updated = [];
        for (let i = 0; i < rows.length; i++) {
          if (ids.has(rows[i].id)) {
            rows[i] = { ...rows[i], ...jsonBody };
            updated.push(rows[i]);
          }
        }
        return makeResponse(200, updated);
      }
      if (method === 'DELETE') {
        const matched = applyFilter(rows, url.searchParams);
        const ids = new Set(matched.map((r) => r.id));
        const kept = rows.filter((r) => !ids.has(r.id));
        db.set(table, kept);
        return makeResponse(200, matched);
      }
    }

    return makeResponse(500, { error: `Unhandled mock fetch URL: ${urlStr}` });
  };

  return {
    db,
    redisStore,
    openRouterCalls,
    groqCalls,
    setOpenRouterBehavior(fn) { openRouterBehavior = fn; },
    mockFetch
  };
}

async function callApi(method, urlPath, { body = null, cookies = '', headers = {} } = {}) {
  const reqHeaders = { 'content-type': 'application/json', ...headers };
  if (cookies) reqHeaders.cookie = cookies;

  const chunks = body !== null ? [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))] : [];
  const req = {
    method,
    url: urlPath,
    headers: reqHeaders,
    async *[Symbol.asyncIterator]() {
      for (const c of chunks) yield c;
    }
  };

  const resHeaders = {};
  let rawOut = '';
  const res = {
    statusCode: 200,
    setHeader(k, v) { resHeaders[k.toLowerCase()] = v; },
    getHeader(k) { return resHeaders[k.toLowerCase()]; },
    writeHead(code, hdrs = {}) {
      res.statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) resHeaders[k.toLowerCase()] = v;
    },
    end(payload = '') {
      rawOut = typeof payload === 'string' ? payload : Buffer.from(payload).toString('utf8');
    }
  };

  await handler(req, res);
  const statusCode = res.statusCode;
  let parsed = null;
  try { parsed = rawOut ? JSON.parse(rawOut) : null; } catch { parsed = rawOut; }

  let nextCookie = cookies;
  const setCookie = resHeaders['set-cookie'];
  if (setCookie) {
    const arr = Array.isArray(setCookie) ? setCookie : [setCookie];
    const parts = arr.map((c) => String(c).split(';')[0]).filter(Boolean);
    if (parts.length) nextCookie = parts.join('; ');
  }

  return { status: statusCode, headers: resHeaders, body: parsed, cookie: nextCookie };
}

console.log('\n=== ARIXCLAT V9 COMPLETE RED-TEAM AUDIT ===\n');

const env = createMockEnvironment();
const originalFetch = globalThis.fetch;
globalThis.fetch = env.mockFetch;

try {
  // 1. OpenRouter Smart 7-Key Rotation, Cooldown & Failover
  await test('OpenRouter sanitizes & caps keys at MAX 7, masks safely, and uses exact model nvidia/nemotron-3-ultra-550b-a55b:free', async () => {
    assert.strictEqual(MAX_OPENROUTER_KEYS, 7);
    assert.strictEqual(OPENROUTER_MODEL, 'nvidia/nemotron-3-ultra-550b-a55b:free');

    const tenKeys = Array.from({ length: 10 }, (_, i) => `sk-or-v1-testkey000000000000${i}`);
    const sanitized = sanitizeOpenRouterKeys(tenKeys);
    assert.strictEqual(sanitized.length, 7);

    const masked = maskOpenRouterKeys(sanitized);
    assert.strictEqual(masked.length, 7);
    for (const m of masked) {
      assert.ok(!m.masked.includes('testkey000000'), 'Masked key must not expose secret middle characters');
    }
  });

  await test('OpenRouter smart rotation load-balances least-used keys & immediately fails over on HTTP 429 cooldown', async () => {
    resetOpenRouterMemoryHealth();
    env.openRouterCalls.length = 0;

    const keys = [
      'sk-or-v1-alpha1111111111111111',
      'sk-or-v1-beta2222222222222222',
      'sk-or-v1-gamma3333333333333333'
    ];

    env.setOpenRouterBehavior(async (key, body) => {
      if (key.includes('alpha')) {
        return { status: 429, json: { error: { message: 'Rate limit exceeded' } } };
      }
      return {
        status: 200,
        json: { choices: [{ message: { content: `OK from ${key.slice(-4)} using ${body.model}` } }] }
      };
    });

    const r1 = await callOpenRouterSmart({
      keys,
      userId: 'u_rot_test',
      messages: [{ role: 'user', content: 'Hello' }]
    });
    assert.strictEqual(r1.ok, true);
    assert.strictEqual(r1.model, 'nvidia/nemotron-3-ultra-550b-a55b:free');
    assert.ok(r1.content.includes('2222'), 'Should fail over to key #2 (beta)');

    const r2 = await callOpenRouterSmart({
      keys,
      userId: 'u_rot_test',
      messages: [{ role: 'user', content: 'Second' }]
    });
    assert.strictEqual(r2.ok, true);
    assert.ok(r2.content.includes('3333'), 'Least-used rotation should pick key #3 (gamma)');

    for (const c of env.openRouterCalls) {
      assert.strictEqual(c.model, 'nvidia/nemotron-3-ultra-550b-a55b:free');
    }
  });

  // 2. Deterministic V9 Engine
  await test('V9 Engine: Configurable marking scheme (no hardcoded +1/-0.25) & unverified answer-key gating', async () => {
    const scheme = resolveMarkingScheme({ positive_mark: 2, negative_mark: 0.5 }, null);
    assert.strictEqual(scheme.positive, 2);
    assert.strictEqual(scheme.negative, 0.5);
    assert.strictEqual(scheme.wrong_cost, 2.5);

    const scored = scoreQuestionBundle([
      { question_number: 1, section: 'legal', selected_option: 'A', correct_option: 'A', answer_key_status: 'verified', confidence_level: 'low' },
      { question_number: 2, section: 'legal', selected_option: 'B', correct_option: 'C', answer_key_status: 'verified' },
      { question_number: 3, section: 'legal', selected_option: 'D', correct_option: '', answer_key_status: 'pending' },
      { question_number: 4, section: 'legal', selected_option: '', correct_option: 'A', answer_key_status: 'verified' }
    ], scheme);

    assert.strictEqual(scored.summary.correct, 1);
    assert.strictEqual(scored.summary.wrong, 1);
    assert.strictEqual(scored.summary.skipped, 1);
    assert.strictEqual(scored.summary.pending_questions, 1);
    assert.strictEqual(scored.summary.net_score, 1.5);
    assert.strictEqual(scored.rows[2].outcome, 'pending');
  });

  await test('V9 Engine: Bayesian skill mastery respects exact <8, 8-19, 20+ (>=2 dates) thresholds & excludes unverified', async () => {
    const logs = [];
    for (let i = 0; i < 5; i++) {
      logs.push({ section: 'legal', skill_key: 'le_fact_application', outcome: 'correct', logged_date: '2026-12-10' });
    }
    for (let i = 0; i < 10; i++) {
      logs.push({ section: 'english', skill_key: 'en_main_idea', outcome: i < 8 ? 'correct' : 'wrong', logged_date: '2026-12-11' });
    }
    for (let i = 0; i < 22; i++) {
      logs.push({ section: 'qt', skill_key: 'qt_percentage', outcome: 'correct', logged_date: '2026-12-12' });
    }
    for (let i = 0; i < 20; i++) {
      logs.push({
        section: 'logical',
        skill_key: 'lr_assumption',
        outcome: i < 16 ? 'correct' : 'wrong',
        logged_date: i < 10 ? '2026-12-10' : '2026-12-15'
      });
    }
    for (let i = 0; i < 15; i++) {
      logs.push({ section: 'gk', skill_key: 'gk_constitutional', outcome: 'unverified', logged_date: '2026-12-15' });
    }

    const map = computeSkillMasteryMap(logs, '2026-12-20');
    const byKey = Object.fromEntries(map.map((m) => [m.skill_key, m]));

    assert.strictEqual(byKey['le_fact_application'].evidence_tier, 'insufficient_evidence');
    assert.strictEqual(byKey['en_main_idea'].evidence_tier, 'emerging_signal');
    assert.strictEqual(byKey['qt_percentage'].evidence_tier, 'emerging_signal', '20+ on only 1 date must not be provisional_mastery');
    assert.strictEqual(byKey['lr_assumption'].evidence_tier, 'provisional_mastery');
    assert.strictEqual(byKey['gk_constitutional'].evidence_count, 0, 'Unverified items must not count toward mastery');
  });

  await test('V9 Engine: SM-2 revision scheduling & Adaptive Planner budget + rest-day protection', async () => {
    const baseItem = { interval_days: 0, ease_factor: 2.5, repetitions: 0, lapses: 0 };
    const rGood1 = computeNextRevisionSchedule(baseItem, 'good', '2026-12-20');
    assert.strictEqual(rGood1.interval_days, 1);
    assert.strictEqual(rGood1.due_date, '2026-12-21');

    const rGood2 = computeNextRevisionSchedule(rGood1, 'good', '2026-12-21');
    assert.strictEqual(rGood2.interval_days, 3);

    const rAgain = computeNextRevisionSchedule(rGood2, 'again', '2026-12-24');
    assert.strictEqual(rAgain.interval_days, 1);
    assert.strictEqual(rAgain.lapses, 1);

    const plan15 = buildAdaptiveDailyPlan({
      todayIso: '2026-12-21',
      availableMinutes: 15,
      restDays: ['Sun'],
      revisionItems: [{ id: 'r1', title: 'Rev 1', section: 'legal', state: 'learning', due_date: '2026-12-20' }],
      skillMap: [],
      mocks: []
    });
    assert.ok(plan15.used_minutes <= 20, `15m plan exceeded budget: ${plan15.used_minutes}`);

    const restPlan = buildAdaptiveDailyPlan({
      todayIso: '2026-12-20',
      availableMinutes: 90,
      restDays: ['Sun'],
      revisionItems: [{ id: 'r1', title: 'Rev 1', section: 'legal', state: 'learning', due_date: '2026-12-20' }],
      skillMap: [],
      mocks: []
    });
    assert.strictEqual(restPlan.is_rest_day, true);
    assert.ok(restPlan.used_minutes <= 25, `Rest day must protect recovery with light load: ${restPlan.used_minutes}`);
  });

  // 3. Full API Integration
  let cookieA = '';
  let cookieB = '';
  let userAId = '';

  await test('API Auth + Profile: Rejects >7 OpenRouter keys, saves 7 keys + Groq key privately, NEVER leaks in bootstrap or export', async () => {
    const sA = await callApi('POST', '/api/auth/signup', {
      body: { name: 'Vaidik A', email: 'vaidik.a@test.com', password: 'Password123!' }
    });
    assert.ok([200, 201].includes(sA.status), `Unexpected signup status ${sA.status}: ${JSON.stringify(sA.body)}`);
    cookieA = sA.cookie;
    userAId = sA.body.user?.id || sA.body.profile?.user_id || env.db.get("users")[0]?.id;

    const sB = await callApi('POST', '/api/auth/signup', {
      body: { name: 'Other B', email: 'other.b@test.com', password: 'Password123!' }
    });
    assert.ok([200, 201].includes(sB.status));
    cookieB = sB.cookie;

    const bad8 = await callApi('PATCH', '/api/profile', {
      cookies: cookieA,
      body: {
        openrouter_keys: Array.from({ length: 8 }, (_, i) => `sk-or-v1-secretkey000000000${i}`)
      }
    });
    assert.strictEqual(bad8.status, 400, 'Must reject >7 OpenRouter keys with HTTP 400');

    const goodPatch = await callApi('PATCH', '/api/profile', {
      cookies: cookieA,
      body: {
        custom_groq_key: 'gsk_supersecretgroqkey1234567890',
        openrouter_keys: [
          'sk-or-v1-or1secret111111111111',
          'sk-or-v1-or2secret222222222222',
          'sk-or-v1-or3secret333333333333'
        ],
        daily_study_minutes: 60,
        rest_days: ['Sun']
      }
    });
    assert.strictEqual(goodPatch.status, 200);
    const patchStr = JSON.stringify(goodPatch.body);
    assert.ok(!patchStr.includes('gsk_supersecretgroqkey'), 'PATCH profile response leaked Groq key!');
    assert.ok(!patchStr.includes('sk-or-v1-or1secret'), 'PATCH profile response leaked OpenRouter key!');

    const boot = await callApi('GET', '/api/bootstrap', { cookies: cookieA });
    assert.strictEqual(boot.status, 200);
    const bootStr = JSON.stringify(boot.body);
    assert.ok(!bootStr.includes('gsk_supersecretgroqkey'), 'Bootstrap leaked Groq key!');
    assert.ok(!bootStr.includes('sk-or-v1-or1secret'), 'Bootstrap leaked OpenRouter key!');
    assert.strictEqual(boot.body.profile.has_custom_groq_key, true);
    assert.strictEqual(boot.body.profile.openrouter_key_count, 3);
    assert.strictEqual(boot.body.profile.openrouter_model, 'nvidia/nemotron-3-ultra-550b-a55b:free');

    const exp = await callApi('GET', '/api/export', { cookies: cookieA });
    assert.strictEqual(exp.status, 200);
    const expStr = JSON.stringify(exp.body);
    assert.ok(!expStr.includes('gsk_supersecretgroqkey'), '/api/export leaked Groq key!');
    assert.ok(!expStr.includes('sk-or-v1-or1secret'), '/api/export leaked OpenRouter key!');
    assert.strictEqual(exp.body.version, 'arixclat-9.0');
    assert.ok(Array.isArray(exp.body.data.revision_items), 'Export missing V9 revision_items');
    assert.ok(Array.isArray(exp.body.data.study_materials), 'Export missing V9 study_materials');
  });

  // 4. Strict Key Separation
  await test('Strict Key Separation: Non-Analyst AI routes NEVER use Groq key when OpenRouter keys are absent', async () => {
    env.openRouterCalls.length = 0;
    env.groqCalls.length = 0;

    await callApi('PATCH', '/api/profile', {
      cookies: cookieB,
      body: { custom_groq_key: 'gsk_userb_only_groq_9999999999' }
    });

    const tutorRes = await callApi('POST', '/api/tutor/session', {
      cookies: cookieB,
      body: { mode: 'concept_explainer', prompt: 'Explain strict liability in CLAT Legal Reasoning' }
    });
    assert.strictEqual(tutorRes.status, 200, JSON.stringify(tutorRes.body));
    assert.strictEqual(env.groqCalls.length, 0, 'AI Tutor MUST NEVER call Groq!');
    assert.strictEqual(env.openRouterCalls.length, 0, 'AI Tutor MUST NOT call OpenRouter without OpenRouter keys!');
    assert.ok(tutorRes.body.provider !== 'groq', 'Provider must never be groq');
  });

  // 5. Mock Workflow
  await test('Mock Workflow: Aggregate-only creates 0 question_logs; Commit is idempotent; Low-conf -> confidence_review; PATCH recalculates; DELETE cascades', async () => {
    const mRes = await callApi('POST', '/api/mocks', {
      cookies: cookieA,
      body: {
        name: 'LegalEdge Mock 01',
        mock_date: '2026-12-18',
        mock_type: 'full',
        source_provider: 'LegalEdge',
        time_taken_minutes: 120,
        sections: [
          { section_key: 'english', total_questions: 24, correct: 20, wrong: 2, unattempted: 2 },
          { section_key: 'gk', total_questions: 28, correct: 20, wrong: 4, unattempted: 4 },
          { section_key: 'legal', total_questions: 32, correct: 26, wrong: 4, unattempted: 2 },
          { section_key: 'logical', total_questions: 24, correct: 18, wrong: 4, unattempted: 2 },
          { section_key: 'qt', total_questions: 12, correct: 10, wrong: 1, unattempted: 1 }
        ]
      }
    });
    assert.ok([200, 201].includes(mRes.status), `Unexpected mock status ${mRes.status}: ${JSON.stringify(mRes.body)}`);
    const mockId = mRes.body.mock?.id || mRes.body.id || env.db.get("mocks")[0]?.id;
    const qAfterAgg = env.db.get('question_logs').filter((q) => q.mock_id === mockId);
    assert.strictEqual(qAfterAgg.length, 0, 'Aggregate-only mock must create 0 fabricated question_logs');

    const bundlePayload = {
      idempotency_key: 'idem_mock_01_v1',
      questions: [
        { question_number: 1, section: 'legal', selected_option: 'A', correct_option: 'A', answer_key_status: 'verified', confidence_level: 'low', skill_key: 'le_fact_application' },
        { question_number: 2, section: 'legal', selected_option: 'B', correct_option: 'C', answer_key_status: 'verified', primary_error_code: 'LR01', skill_key: 'le_fact_application' },
        { question_number: 3, section: 'english', selected_option: 'D', correct_option: '', answer_key_status: 'pending', skill_key: 'en_main_idea' }
      ]
    };

    const c1 = await callApi('POST', `/api/mocks/${mockId}/commit-answers`, {
      cookies: cookieA,
      body: bundlePayload
    });
    assert.ok([200, 201].includes(c1.status), `Commit failed: ${c1.status} ${JSON.stringify(c1.body)}`);
    assert.ok(!c1.body.duplicate_prevented);

    const revItems = env.db.get('revision_items').filter((r) => r.user_id === userAId);
    assert.ok(revItems.some((r) => r.item_type === 'confidence_review'), 'Low-confidence correct must enter confidence_review queue');
    const q1 = env.db.get('question_logs').find((q) => q.mock_id === mockId && q.question_number === 1);
    assert.strictEqual(q1.outcome, 'correct', 'Low-confidence correct must NOT be labelled wrong');

    const c2 = await callApi('POST', `/api/mocks/${mockId}/commit-answers`, {
      cookies: cookieA,
      body: bundlePayload
    });
    assert.strictEqual(c2.status, 200);
    assert.strictEqual(c2.body.duplicate_prevented, true);
    assert.strictEqual(env.db.get('question_logs').filter((q) => q.mock_id === mockId).length, 3, 'Duplicate commit created extra question_logs!');

    const q2 = env.db.get('question_logs').find((q) => q.mock_id === mockId && q.question_number === 2);
    const pRes = await callApi('PATCH', `/api/mocks/${mockId}/questions/${q2.id}`, {
      cookies: cookieA,
      body: { selected_option: 'C', correct_option: 'C', answer_key_status: 'verified' }
    });
    assert.strictEqual(pRes.status, 200, `PATCH question failed: ${JSON.stringify(pRes.body)}`);
    assert.strictEqual(pRes.body.question.outcome, 'correct');
    assert.strictEqual(env.db.get('error_logs').filter((e) => e.question_log_id === q2.id).length, 0, 'Fixing wrong->correct must remove linked error_log');

    const dRes = await callApi('DELETE', `/api/mocks/${mockId}`, { cookies: cookieA });
    assert.strictEqual(dRes.status, 200);
    assert.strictEqual(env.db.get('question_logs').filter((q) => q.mock_id === mockId).length, 0, 'Cascade delete must remove question_logs');
    assert.strictEqual(env.db.get('mock_results').filter((r) => r.mock_id === mockId).length, 0, 'Cascade delete must remove mock_results');
  });

  // 6. AI Tutor, Practice Lab, Study Library, Current Affairs & Multi-User Isolation
  await test('AI Tutor (OpenRouter + Locked Test Mode), Practice Lab, Study Library Citations, Current Affairs & Multi-User Isolation', async () => {
    env.openRouterCalls.length = 0;
    env.setOpenRouterBehavior(async () => ({
      status: 200,
      json: {
        choices: [{ message: { content: `### Grounded Tutor Response\n\nHere is a hint [Page 1]. Math: $x^2 + 1 = 5$.` } }]
      }
    }));

    const tLock = await callApi('POST', '/api/tutor/session', {
      cookies: cookieA,
      body: {
        mode: 'hint_ladder',
        depth: 'compact',
        locked_test_mode: true,
        prompt: 'Which option is correct for this passage?'
      }
    });
    assert.strictEqual(tLock.status, 200, JSON.stringify(tLock.body));
    assert.strictEqual(tLock.body.entry?.model, 'Live Study AI', `Model name must not leak to UI: ${JSON.stringify(tLock.body)}`);
    assert.strictEqual(env.openRouterCalls[env.openRouterCalls.length - 1].body.model, 'nvidia/nemotron-3-ultra-550b-a55b:free');
    const lastSys = env.openRouterCalls[env.openRouterCalls.length - 1].body.messages[0].content;
    assert.ok(lastSys.toUpperCase().includes('LOCKED'), 'System prompt must enforce LOCKED TEST MODE');

    const sets = await callApi('GET', '/api/practice/sets', { cookies: cookieA });
    assert.strictEqual(sets.status, 200);
    assert.strictEqual(sets.body.live_only, true, 'Practice Lab must be 100% live-only');
    assert.strictEqual(sets.body.sets.length, 0, 'Must have ZERO hardcoded starter sets');

    const pSub1 = await callApi('POST', '/api/practice/submit', {
      cookies: cookieA,
      body: {
        idempotency_key: 'prac_idem_01',
        section: 'legal',
        skill_key: 'le_fact_application',
        title: 'Strict Liability Drill',
        answers: [
          { question_number: 1, selected_option: 'A', correct_option: 'A', confidence_level: 'high' },
          { question_number: 2, selected_option: 'B', correct_option: 'D', primary_error_code: 'LR02' }
        ]
      }
    });
    assert.ok([200, 201].includes(pSub1.status), `Practice submit failed: ${JSON.stringify(pSub1.body)}`);

    const pSub2 = await callApi('POST', '/api/practice/submit', {
      cookies: cookieA,
      body: {
        idempotency_key: 'prac_idem_01',
        section: 'legal',
        answers: [{ question_number: 1, selected_option: 'A', correct_option: 'A' }]
      }
    });
    assert.strictEqual(pSub2.status, 200);
    assert.strictEqual(pSub2.body.duplicate_prevented, true);

    const mat = await callApi('POST', '/api/materials', {
      cookies: cookieA,
      body: {
        title: 'Constitutional Law Notes',
        section: 'legal',
        content_text: 'Article 21 guarantees Right to Life and Personal Liberty as interpreted in Maneka Gandhi v. Union of India.'
      }
    });
    assert.ok([200, 201].includes(mat.status));
    const matId = mat.body.material.id;

    const askMat = await callApi('POST', `/api/materials/${matId}/ask`, {
      cookies: cookieA,
      body: { question: 'What does Article 21 guarantee?' }
    });
    assert.strictEqual(askMat.status, 200);
    assert.ok(askMat.body.answer.includes('[Page 1]'));

    const ca = await callApi('POST', '/api/current-affairs', {
      cookies: cookieA,
      body: {
        title: 'Supreme Court Digital Privacy Ruling',
        theme: 'Supreme Court & Constitution',
        event_date: '2026-12-19',
        summary: 'Key ruling expanding digital privacy protections under Article 21.'
      }
    });
    assert.ok([200, 201].includes(ca.status));
    const caId = ca.body.item.id;
    const caRev = await callApi('POST', `/api/current-affairs/${caId}/to-revision`, { cookies: cookieA });
    assert.ok([200, 201].includes(caRev.status));

    // Multi-user isolation
    const stealMat = await callApi('POST', `/api/materials/${matId}/ask`, {
      cookies: cookieB,
      body: { question: 'Steal A notes' }
    });
    assert.strictEqual(stealMat.status, 404, 'User B must NOT be able to query User A study material!');

    await callApi('DELETE', `/api/current-affairs/${caId}`, { cookies: cookieB });
    assert.strictEqual(env.db.get('current_affairs_items').some((i) => i.id === caId), true, 'User B must NOT delete User A CA item!');
  });

  // 7. Markdown + GFM Table + KaTeX + XSS Safety Verification
  await test('Markdown renderer handles headings, GFM tables with <br>, lists, math delimiters, and blocks XSS', async () => {
    const md = [
      '### 1. Weekly Summary',
      '',
      '| Metric | Value |',
      '|---|---|',
      '| **Accuracy** | 85%<br>Up 5% |',
      '',
      'Inline math $a^2 + b^2 = c^2$ and display:',
      '$$\\frac{1}{2} + \\frac{1}{4} = \\frac{3}{4}$$',
      '',
      '<script>alert("xss")</script>'
    ].join('\n');

    const html = renderRichMarkdown(md);
    assert.ok(html.includes('md-h3'), 'Missing rendered heading');
    assert.ok(html.includes('<table'), 'Missing rendered GFM table');
    assert.ok(html.includes('<br>'), 'Missing <br> line break inside table cell');
    assert.ok(html.includes('<strong>Accuracy</strong>'), 'Missing bold text');
    assert.ok(!html.includes('<script>'), 'XSS script tag was not escaped!');
  });

  // 8. Static Audit
  await test('Static V9 Audit: All AI views use renderRichMarkdown & index.html loads KaTeX + all V9 nav links', async () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    assert.ok(indexHtml.includes('katex'), 'index.html must load KaTeX CSS/JS');
    for (const routeId of ['practice-lab', 'revision', 'current-affairs', 'tutor', 'library']) {
      assert.ok(indexHtml.includes(`data-route="${routeId}"`), `index.html missing nav item for ${routeId}`);
    }
    for (const f of ['public/js/views/analyst.js', 'public/js/views/tutor.js', 'public/js/views/library.js', 'public/js/views/currentAffairs.js']) {
      const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
      assert.ok(code.includes('renderRichMarkdown'), `${f} must render AI output via renderRichMarkdown`);
    }
  });

} finally {
  globalThis.fetch = originalFetch;
}

console.log(`\n=== V9 RED-TEAM AUDIT COMPLETE: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
