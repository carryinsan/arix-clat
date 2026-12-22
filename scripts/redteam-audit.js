// ArixCLAT V7 — Comprehensive Schema-Enforcing Red-Team Audit Suite
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

import { CONFIG, hashPassword, verifyPassword, signUserToken, verifyUserToken } from '../api/_lib/config.js';
import { validateSessionInput, validateMockInput, validateErrorInput } from '../api/_lib/validator.js';
import { evaluateSessionIntegrity } from '../api/_lib/integrity.js';
import { computeMasteryPoints } from '../api/_lib/gamification.js';
import {
  selectComparableMocks,
  computePerformanceDimensions,
  computeEvidenceConfidence,
  computeAdvancedDetectors,
  computePersonalPerformanceTwin
} from '../api/_lib/analytics.js';
import { getLocalIsoDate } from '../api/_lib/time.js';
import { createHandler } from '../api/index.js';

const ROOT = path.resolve(process.cwd());

// ---------------------------------------------------------------------------
// 1. Parse ACTUAL SQL tables & columns from supabase_schema.sql
// ---------------------------------------------------------------------------
function parseSqlSchemaColumns(sqlText) {
  const schema = {};
  const createRe = /CREATE TABLE IF NOT EXISTS public\.([a-z0-9_]+)\s*\(([\s\S]*?)\);/gi;
  let m;
  while ((m = createRe.exec(sqlText)) !== null) {
    const tbl = m[1];
    const body = m[2];
    const cols = new Set();
    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('--') || /^(PRIMARY|UNIQUE|CONSTRAINT|FOREIGN|CHECK)\b/i.test(line)) continue;
      const colMatch = line.match(/^([a-z0-9_]+)\s+/i);
      if (colMatch) cols.add(colMatch[1]);
    }
    schema[tbl] = cols;
  }
  const alterRe = /ALTER TABLE public\.([a-z0-9_]+)\s+ADD COLUMN IF NOT EXISTS\s+([a-z0-9_]+)/gi;
  while ((m = alterRe.exec(sqlText)) !== null) {
    const tbl = m[1];
    const col = m[2];
    if (!schema[tbl]) schema[tbl] = new Set();
    schema[tbl].add(col);
  }
  return schema;
}

const sqlSchemaText = fs.readFileSync(path.join(ROOT, 'supabase_schema.sql'), 'utf8');
const sqlPatchText = fs.readFileSync(path.join(ROOT, 'supabase_v7_patch.sql'), 'utf8');
const SQL_COLUMNS = parseSqlSchemaColumns(sqlSchemaText);

// ---------------------------------------------------------------------------
// 2. Schema-Enforcing In-Memory Mock DB + Owner-Token Mock Redis
// ---------------------------------------------------------------------------
function makeSchemaStrictMockDb() {
  const tables = {};
  for (const tbl of Object.keys(SQL_COLUMNS)) tables[tbl] = [];
  let seq = 1;

  function assertValidColumns(table, row) {
    const allowed = SQL_COLUMNS[table];
    if (!allowed) throw new Error(`MockDB Schema Error: unknown table "${table}"`);
    for (const key of Object.keys(row)) {
      if (!allowed.has(key)) {
        throw new Error(`MockDB Schema Error: column "${key}" does not exist on table "${table}"`);
      }
    }
  }

  function matchQuery(row, query = '') {
    if (!query) return true;
    for (const part of query.split('&')) {
      if (!part || part.startsWith('order=') || part.startsWith('limit=') || part.startsWith('select=')) continue;
      const eqIdx = part.indexOf('=eq.');
      if (eqIdx > 0) {
        const col = part.slice(0, eqIdx);
        const val = decodeURIComponent(part.slice(eqIdx + 4));
        if (String(row[col]) !== String(val)) return false;
      }
    }
    return true;
  }

  function applyLimit(rows, query = '') {
    const m = String(query).match(/limit=(\d+)/);
    return m ? rows.slice(0, Number(m[1])) : rows;
  }

  return {
    tables,
    health: async () => ({ ok: true, initialized: true }),
    rpc: async (fnName, params) => {
      if (fnName === 'arix_credit_ledger') {
        const prof = tables.profile.find((p) => String(p.user_id) === String(params.p_user_id));
        if (!prof) throw new Error('Profile not found');
        if (
          params.p_reference_id &&
          tables.xp_transactions.some(
            (t) => String(t.user_id) === String(params.p_user_id) && t.reference_id === params.p_reference_id
          )
        ) {
          return { duplicate: true, xp: prof.xp, arix_shards: prof.arix_shards, mastery_points: prof.mastery_points };
        }
        if (params.p_xp_amount || params.p_shards_amount) {
          const txRow = {
            id: `tx_${seq++}`,
            user_id: params.p_user_id,
            tx_date: params.p_tx_date,
            activity_type: params.p_activity_type,
            xp_amount: params.p_xp_amount || 0,
            shards_amount: params.p_shards_amount || 0,
            reference_id: params.p_reference_id || null,
            note: params.p_note || '',
            created_at: new Date().toISOString()
          };
          assertValidColumns('xp_transactions', txRow);
          tables.xp_transactions.push(txRow);
        }
        if (params.p_mastery_points > 0) {
          const mRow = {
            id: `mr_${seq++}`,
            user_id: params.p_user_id,
            recorded_date: params.p_tx_date,
            mastery_points: params.p_mastery_points,
            evidence_summary: params.p_note || params.p_activity_type,
            reference_id: params.p_reference_id || null,
            created_at: new Date().toISOString()
          };
          assertValidColumns('mastery_records', mRow);
          tables.mastery_records.push(mRow);
        }
        prof.xp = Math.max(0, Number(prof.xp || 0) + Number(params.p_xp_amount || 0));
        prof.arix_shards = Math.max(0, Number(prof.arix_shards || 0) + Number(params.p_shards_amount || 0));
        prof.mastery_points = Math.max(0, Number(prof.mastery_points || 0) + Math.max(0, Number(params.p_mastery_points || 0)));
        return { duplicate: false, xp: prof.xp, arix_shards: prof.arix_shards, mastery_points: prof.mastery_points };
      }
      if (fnName === 'arix_claim_reward') {
        const prof = tables.profile.find((p) => String(p.user_id) === String(params.p_user_id));
        if (!prof) throw new Error('Profile not found');
        if (tables.rewards.some((r) => String(r.user_id) === String(params.p_user_id) && r.reward_code === params.p_reward_code)) {
          return { ok: false, status: 409, error: 'Reward already unlocked.' };
        }
        if (Number(prof.arix_shards || 0) < Number(params.p_cost_shards || 0)) {
          return { ok: false, status: 400, error: 'Insufficient Arix Shards.' };
        }
        const rew = {
          id: `rew_${seq++}`,
          user_id: params.p_user_id,
          reward_code: params.p_reward_code,
          name: params.p_name,
          reward_type: params.p_reward_type,
          rarity: params.p_rarity,
          equipped: false,
          unlocked_at: new Date().toISOString()
        };
        assertValidColumns('rewards', rew);
        tables.rewards.push(rew);
        prof.arix_shards -= Number(params.p_cost_shards || 0);
        return { ok: true, reward_code: params.p_reward_code, remaining_shards: prof.arix_shards };
      }
      throw new Error(`Unknown RPC: ${fnName}`);
    },
    select: async (table, query = '') => {
      if (!tables[table]) throw new Error(`Unknown table: ${table}`);
      return applyLimit(tables[table].filter((r) => matchQuery(r, query)), query).map((r) => ({ ...r }));
    },
    insert: async (table, payload) => {
      if (!tables[table]) throw new Error(`Unknown table: ${table}`);
      const rows = Array.isArray(payload) ? payload : [payload];
      const inserted = [];
      for (const item of rows) {
        assertValidColumns(table, item);
        const rec = { ...item };
        if (SQL_COLUMNS[table].has('id') && !rec.id) rec.id = `${table}_${seq++}`;
        if (SQL_COLUMNS[table].has('created_at') && !rec.created_at) rec.created_at = new Date().toISOString();
        tables[table].push(rec);
        inserted.push({ ...rec });
      }
      return inserted;
    },
    upsert: async (table, payload, onConflict = '') => {
      if (!tables[table]) throw new Error(`Unknown table: ${table}`);
      const conflictCols = String(onConflict || '').split(',').map((c) => c.trim()).filter(Boolean);
      const rows = Array.isArray(payload) ? payload : [payload];
      const out = [];
      for (const item of rows) {
        assertValidColumns(table, item);
        const idx = conflictCols.length
          ? tables[table].findIndex((r) => conflictCols.every((c) => String(r[c]) === String(item[c])))
          : -1;
        if (idx >= 0) {
          tables[table][idx] = { ...tables[table][idx], ...item };
          out.push({ ...tables[table][idx] });
        } else {
          const rec = { ...item };
          if (SQL_COLUMNS[table].has('id') && !rec.id) rec.id = `${table}_${seq++}`;
          if (SQL_COLUMNS[table].has('created_at') && !rec.created_at) rec.created_at = new Date().toISOString();
          tables[table].push(rec);
          out.push({ ...rec });
        }
      }
      return out;
    },
    update: async (table, query, payload) => {
      if (!tables[table]) throw new Error(`Unknown table: ${table}`);
      assertValidColumns(table, payload);
      const updated = [];
      for (let i = 0; i < tables[table].length; i++) {
        if (matchQuery(tables[table][i], query)) {
          tables[table][i] = { ...tables[table][i], ...payload };
          updated.push({ ...tables[table][i] });
        }
      }
      return updated;
    },
    remove: async (table, query) => {
      if (!tables[table]) throw new Error(`Unknown table: ${table}`);
      tables[table] = tables[table].filter((r) => !matchQuery(r, query));
      return [];
    }
  };
}

function makeMockRedis() {
  const store = new Map();
  const locks = new Map();
  let lockSeq = 1;
  return {
    health: async () => ({ ok: true }),
    rateLimit: async () => ({ allowed: true, remaining: 50 }),
    getJson: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null),
    setJson: async (k, v) => { store.set(k, JSON.stringify(v)); },
    del: async (k) => { store.delete(k); },
    acquireLock: async (k) => {
      if (locks.has(k)) return null;
      const tok = `tok_${lockSeq++}`;
      locks.set(k, tok);
      return tok;
    },
    releaseLock: async (k, tok) => {
      if (!tok) return false;
      if (locks.get(k) === tok) {
        locks.delete(k);
        return true;
      }
      return false;
    },
    invalidateAnalyticsCache: async () => {}
  };
}

async function callApi(handler, { method = 'GET', url = '/api/health', body = null, token = '' } = {}) {
  const headers = { host: 'localhost' };
  if (token) headers['x-arix-token'] = token;
  const req = { method, url, headers, body: body ?? undefined, socket: { remoteAddress: '127.0.0.1' } };
  let statusCode = 200;
  let rawBody = '';
  const res = {
    statusCode: 200,
    setHeader() {},
    end(chunk) {
      statusCode = this.statusCode;
      rawBody = String(chunk || '');
    }
  };
  await handler(req, res);
  let json = {};
  try { json = JSON.parse(rawBody); } catch {}
  return { status: statusCode, json };
}

// ---------------------------------------------------------------------------
// 3. Test Runner
// ---------------------------------------------------------------------------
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

console.log('\n=== ARIXCLAT V7 RED-TEAM & SCHEMA-STRICT AUDIT ===\n');

// Test 1: Syntax check all JS files
await test('All API and frontend JS files pass node --check', async () => {
  const jsFiles = [
    'api/index.js',
    ...fs.readdirSync(path.join(ROOT, 'api/_lib')).filter((f) => f.endsWith('.js')).map((f) => `api/_lib/${f}`),
    ...fs.readdirSync(path.join(ROOT, 'api/_lib/preparation-ai')).filter((f) => f.endsWith('.js')).map((f) => `api/_lib/preparation-ai/${f}`),
    ...fs.readdirSync(path.join(ROOT, 'public/js')).filter((f) => f.endsWith('.js')).map((f) => `public/js/${f}`),
    ...fs.readdirSync(path.join(ROOT, 'public/js/views')).filter((f) => f.endsWith('.js')).map((f) => `public/js/views/${f}`)
  ];
  for (const rel of jsFiles) {
    execSync(`node --check "${path.join(ROOT, rel)}"`, { stdio: 'pipe' });
  }
});

// Test 2: Zero Vercel env vars required
await test('Zero process.env dependencies in api/_lib/config.js', async () => {
  const cfgText = fs.readFileSync(path.join(ROOT, 'api/_lib/config.js'), 'utf8');
  assert.ok(!cfgText.includes('process.env'), 'config.js must not require process.env');
  assert.ok(CONFIG.supabase.url && CONFIG.supabase.secretKey, 'Supabase config present');
  const h = hashPassword('SecretPass123!');
  assert.equal(verifyPassword('SecretPass123!', h), true);
  assert.equal(verifyPassword('WrongPass', h), false);
  const tok = signUserToken('u1', 'a@b.com');
  assert.equal(verifyUserToken(tok)?.userId, 'u1');
});

// Test 3: SQL 403 Fix + Multi-User Isolation + Atomic RPCs present in SQL files
await test('SQL files include Oct 30 2026 service_role GRANT fix, users table, and atomic RPCs', async () => {
  for (const [label, txt] of [['supabase_v7_patch.sql', sqlPatchText], ['supabase_schema.sql', sqlSchemaText]]) {
    assert.ok(txt.includes('GRANT USAGE ON SCHEMA public TO service_role'), `${label}: missing schema grant`);
    assert.ok(txt.includes('GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role'), `${label}: missing table grant`);
    assert.ok(txt.includes('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated'), `${label}: missing revoke`);
    assert.ok(txt.includes('CREATE TABLE IF NOT EXISTS public.users'), `${label}: missing users table`);
    assert.ok(txt.includes('CREATE OR REPLACE FUNCTION public.arix_credit_ledger'), `${label}: missing arix_credit_ledger`);
    assert.ok(txt.includes('CREATE OR REPLACE FUNCTION public.arix_claim_reward'), `${label}: missing arix_claim_reward`);
  }
});

// Test 4: Bug 1 — Section accuracy cannot be fabricated
await test('Bug 1: Rejects section accuracy when section question count is 0 or set-only without questions_per_set', async () => {
  const tz = 'Asia/Kolkata';
  const r1 = validateSessionInput({
    section_counts: { legal: 100 },
    section_accuracy: { english: { correct: 50, wrong: 0 } }
  }, tz);
  assert.equal(r1.valid, false, 'Should reject English correct answers when 0 English questions logged');

  const r2 = validateSessionInput({
    count_unit: 'sets_completed',
    section_counts: { english: 2 },
    section_accuracy: { english: { correct: 500, wrong: 0 } }
  }, tz);
  assert.equal(r2.valid, false, 'Should reject set-only session claiming 500 English correct with 0 known questions');

  const r3 = validateSessionInput({
    count_unit: 'sets_completed',
    questions_per_set: 5,
    section_counts: { english: 2 },
    section_accuracy: { english: { correct: 8, wrong: 2 } }
  }, tz);
  assert.equal(r3.valid, true, 'Should allow accuracy when questions_per_set gives 10 known questions and 8+2<=10');
});

// Test 5: Bug 2 — force_duplicate / confirm_duplicate NEVER bypasses volume limits
await test('Bug 2: force_duplicate/confirm_duplicate never bypasses 350-question implausible volume cap', async () => {
  const tz = 'Asia/Kolkata';
  const today = getLocalIsoDate(tz);
  const v = validateSessionInput({
    log_date: today,
    section_counts: { english: 500 },
    force_duplicate: true,
    confirm_duplicate: true
  }, tz);
  // Even if validator or integrity catches it, 500 questions MUST NOT pass!
  if (v.valid) {
    const integ = evaluateSessionIntegrity({
      incoming: v.data,
      recentSessionsSameDay: [],
      allDailyLogs: [],
      tz
    });
    assert.equal(integ.ok, false, 'Integrity engine MUST block 500-question session even with confirm_duplicate=true');
  } else {
    assert.equal(v.valid, false);
  }
});

// Test 6: Bug 3 — Full mock validates per-section blueprint counts
await test('Bug 3: Full mock rejects wrong per-section question counts even if total sums to 120', async () => {
  const tz = 'Asia/Kolkata';
  const today = getLocalIsoDate(tz);
  const bp = {
    total_questions: 120,
    positive_mark: 1.0,
    negative_mark: 0.25,
    sections: [
      { key: 'english', label: 'English Language', questions: 24, enabled: true },
      { key: 'legal', label: 'Legal Reasoning', questions: 32, enabled: true },
      { key: 'logical', label: 'Logical Reasoning', questions: 24, enabled: true },
      { key: 'qt', label: 'Quantitative Techniques', questions: 12, enabled: true },
      { key: 'gk', label: 'Current Affairs & GK', questions: 28, enabled: true }
    ]
  };
  const bad = validateMockInput({
    name: 'Mismatched Full Mock',
    mock_date: today,
    mock_type: 'full',
    sections: [
      { section_key: 'english', total_questions: 40, correct: 30, wrong: 5 },
      { section_key: 'legal', total_questions: 16, correct: 12, wrong: 2 },
      { section_key: 'logical', total_questions: 24, correct: 18, wrong: 3 },
      { section_key: 'qt', total_questions: 12, correct: 8, wrong: 1 },
      { section_key: 'gk', total_questions: 28, correct: 20, wrong: 4 }
    ]
  }, tz, { blueprint: bp });
  assert.equal(bad.valid, false, 'Full mock with English=40, Legal=16 must be rejected against blueprint');
});

// Test 7: Bug 4 — Future-dated completed mocks rejected
await test('Bug 4: Rejects future-dated completed mocks', async () => {
  const tz = 'Asia/Kolkata';
  const bad = validateMockInput({
    name: 'Future Mock',
    mock_date: '2099-12-31',
    mock_type: 'sectional',
    sections: [{ section_key: 'english', total_questions: 24, correct: 20, wrong: 2 }]
  }, tz);
  assert.equal(bad.valid, false, 'Future-dated mock must be rejected');
});

// Test 8: Bug 5 — Central mock comparability & normalized_pct_avg scoped strictly to comparable group
await test('Bug 5: selectComparableMocks computes normalized_pct_avg strictly from final comparable group', async () => {
  const mocks = [
    { id: 'm1', mock_type: 'full', mock_date: '2026-12-01', total_questions: 120, net_score: 96, max_marks: 120, positive_mark: 1, negative_mark: 0.25 },
    { id: 'm2', mock_type: 'full', mock_date: '2026-12-08', total_questions: 120, net_score: 108, max_marks: 120, positive_mark: 1, negative_mark: 0.25 },
    { id: 'm3', mock_type: 'sectional', mock_date: '2026-12-10', total_questions: 24, net_score: 6, max_marks: 24, positive_mark: 1, negative_mark: 0.25 }
  ];
  const mockResults = [
    { mock_id: 'm1', section_key: 'english', total_questions: 24, correct: 20, wrong: 2 },
    { mock_id: 'm2', section_key: 'english', total_questions: 24, correct: 22, wrong: 1 },
    { mock_id: 'm3', section_key: 'english', total_questions: 24, correct: 6, wrong: 0 }
  ];
  const comp = selectComparableMocks(mocks, mockResults);
  assert.equal(comp.mocks.length, 2, 'Only the 2 full mocks should be in comparable group');
  assert.equal(comp.normalized_pct_avg, 85, 'Normalized avg must be (80%+90%)/2 = 85%, NOT polluted by 25% sectional mock');

  const conf = computeEvidenceConfidence({ dailyLogs: [], mocks, mockResults, errorLogs: [] });
  assert.equal(conf.sample_sizes.full_mocks, 2);

  const mockCons = { weekly_consistency_pct: 0, active_days_last_7: 0, total_active_days: 0, current_streak: 0, monthly_rhythm_pct: 0 };
  const dims = computePerformanceDimensions({ dailyLogs: [], mocks, mockResults, errorLogs: [], consistency: mockCons });
  const det = computeAdvancedDetectors({ dailyLogs: [], sessions: [], mocks, mockResults, errorLogs: [], dimensions: dims, consistency: mockCons });
  assert.ok(Array.isArray(det));

  const twin = computePersonalPerformanceTwin({
    profile: { target_score: 110 },
    dailyLogs: [],
    mocks,
    mockResults,
    errorLogs: [],
    dimensions: dims,
    confidence: conf,
    consistency: mockCons
  });
  assert.ok(twin && typeof twin === 'object');
});

// Test 9: Canonical mastery_records schema in computeMasteryPoints
await test('Canonical mastery_records.mastery_points is read accurately by computeMasteryPoints()', async () => {
  const pts = computeMasteryPoints({
    errorLogs: [],
    mocks: [],
    dimensions: { attempt_accuracy: 0, improvement_velocity: 0, section_consistency_sd: 20, practice_volume: 0, practice_balance_score: 0 },
    consistency: { total_active_days: 0, monthly_rhythm_pct: 0 },
    masteryRecords: [
      { recorded_date: '2026-12-15', mastery_points: 25, evidence_summary: 'Boss cleared', reference_id: 'b1' },
      { recorded_date: '2026-12-16', mastery_points: 15, evidence_summary: 'Quest cleared', reference_id: 'q1' }
    ]
  });
  assert.equal(pts, 40, 'Should sum canonical mastery_points = 40');
});

// Test 10: Owner-token Redis lock safety
await test('Owner-token Redis lock prevents wrong owner from releasing another owner lock', async () => {
  const red = makeMockRedis();
  const tokA = await red.acquireLock('k1', 15);
  assert.ok(tokA, 'Owner A acquired lock');
  const tokB = await red.acquireLock('k1', 15);
  assert.equal(tokB, null, 'Owner B blocked while lock held');
  assert.equal(await red.releaseLock('k1', 'wrong_token'), false, 'Wrong token cannot release lock');
  assert.equal(await red.acquireLock('k1', 15), null, 'Lock still held by Owner A');
  assert.equal(await red.releaseLock('k1', tokA), true, 'Owner A token releases lock');
  assert.ok(await red.acquireLock('k1', 15), 'Lock available again after Owner A release');
});

// Test 11: Multi-User Email+Password Auth + Strict Per-User Data Isolation + Resumable v7.0 Backup/Restore
await test('Multi-User Auth, Strict Isolation, Atomic RPCs & Resumable v7.0 Backup/Restore pass Schema-Strict DB', async () => {
  const db = makeSchemaStrictMockDb();
  const redis = makeMockRedis();
  const handler = createHandler({ db, redis });
  const today = getLocalIsoDate('Asia/Kolkata');

  // Unauthenticated request blocked with 401 auth_required
  const unauth = await callApi(handler, { method: 'GET', url: '/api/bootstrap' });
  assert.equal(unauth.status, 401);
  assert.equal(unauth.json.auth_required, true);

  // User A signs up (instant, zero email verification)
  const signA = await callApi(handler, {
    method: 'POST',
    url: '/api/auth/signup',
    body: { email: 'userA@example.com', password: 'PasswordA123', aspirant_name: 'Aspirant A' }
  });
  assert.equal(signA.status, 201);
  assert.ok(signA.json.token);
  const tokenA = signA.json.token;

  // Duplicate email rejected with 409
  const dupA = await callApi(handler, {
    method: 'POST',
    url: '/api/auth/signup',
    body: { email: 'userA@example.com', password: 'PasswordA123' }
  });
  assert.equal(dupA.status, 409);

  // Wrong password login rejected with 401
  const badLogin = await callApi(handler, {
    method: 'POST',
    url: '/api/auth/login',
    body: { email: 'userA@example.com', password: 'WrongPassword' }
  });
  assert.equal(badLogin.status, 401);

  // User B signs up
  const signB = await callApi(handler, {
    method: 'POST',
    url: '/api/auth/signup',
    body: { email: 'userB@example.com', password: 'PasswordB123', aspirant_name: 'Aspirant B' }
  });
  assert.equal(signB.status, 201);
  const tokenB = signB.json.token;

  // User A creates a session, a full mock, and an error
  const sessA = await callApi(handler, {
    method: 'POST',
    url: '/api/sessions',
    token: tokenA,
    body: {
      log_date: today,
      session_label: 'Morning Legal',
      section_counts: { legal: 20 },
      section_accuracy: { legal: { correct: 17, wrong: 3 } },
      duration_minutes: 35
    }
  });
  assert.equal(sessA.status, 201);
  const sessAId = sessA.json.session.id;

  const mockA = await callApi(handler, {
    method: 'POST',
    url: '/api/mocks',
    token: tokenA,
    body: {
      name: 'CLAT Mock 1',
      mock_date: today,
      mock_type: 'full',
      sections: [
        { section_key: 'english', total_questions: 24, correct: 20, wrong: 2 },
        { section_key: 'legal', total_questions: 32, correct: 26, wrong: 3 },
        { section_key: 'logical', total_questions: 24, correct: 18, wrong: 3 },
        { section_key: 'qt', total_questions: 12, correct: 9, wrong: 1 },
        { section_key: 'gk', total_questions: 28, correct: 21, wrong: 4 }
      ]
    }
  });
  assert.equal(mockA.status, 201);

  const errA = await callApi(handler, {
    method: 'POST',
    url: '/api/errors',
    token: tokenA,
    body: {
      section: 'english',
      primary_error_code: 'EN03',
      root_cause: 'Rushed reading',
      count: 2,
      mock_id: mockA.json.mock.id
    }
  });
  assert.equal(errA.status, 201);

  // STRICT ISOLATION CHECK: User B must see ZERO of User A's data!
  const bootB = await callApi(handler, { method: 'GET', url: '/api/bootstrap?fresh=1', token: tokenB });
  assert.equal(bootB.status, 200);
  assert.equal(bootB.json.profile.aspirant_name, 'Aspirant B');
  assert.equal(bootB.json.sessions.length, 0, 'User B must see 0 of User A sessions');
  assert.equal(bootB.json.mocks.length, 0, 'User B must see 0 of User A mocks');
  assert.equal(bootB.json.error_logs.length, 0, 'User B must see 0 of User A errors');

  // Cross-user mutation blocked (User B cannot delete User A's session)
  const crossDel = await callApi(handler, {
    method: 'DELETE',
    url: `/api/sessions/${sessAId}`,
    token: tokenB
  });
  assert.equal(crossDel.status, 404, 'User B must get 404 trying to delete User A session');

  // User A exports v7.0 backup
  const expA = await callApi(handler, { method: 'GET', url: '/api/export', token: tokenA });
  assert.equal(expA.status, 200);
  assert.equal(expA.json.data.backup_version, '9.0');
  assert.equal(expA.json.version, 'arixclat-9.0');
  assert.equal(expA.json.data.sessions.length, 1);
  assert.equal(expA.json.data.mocks.length, 1);
  assert.equal(expA.json.data.error_logs.length, 1);
  assert.ok(expA.json.data.xp_transactions.length >= 1);

  // Resumable Backup/Restore test on User B:
  // Step 1: Simulate serverless deadline hit -> 202 partial
  const backupId = 'bkp_v7_resume_test';
  const partialRes = await callApi(handler, {
    method: 'POST',
    url: '/api/import',
    token: tokenB,
    body: { backup_id: backupId, data: expA.json.data, _test_deadline_ms: -5000 }
  });
  assert.equal(partialRes.status, 202, 'Deadline-interrupted restore must return 202 partial');
  assert.equal(partialRes.json.status, 'partial');
  assert.equal(partialRes.json.resumable, true);

  // Step 2: Resume with same backup_id -> 200 completed with zero duplicates
  const resumeRes = await callApi(handler, {
    method: 'POST',
    url: '/api/import',
    token: tokenB,
    body: { backup_id: backupId, data: expA.json.data }
  });
  assert.equal(resumeRes.status, 200, `Resumed restore must return 200 completed, got ${resumeRes.status}: ${JSON.stringify(resumeRes.json)}`);
  assert.equal(resumeRes.json.status, 'completed');
  assert.equal(resumeRes.json.resumed_from_partial, true);
  assert.equal(resumeRes.json.imported_sessions, 1);
  assert.equal(resumeRes.json.imported_mocks, 1);
  assert.equal(resumeRes.json.imported_errors, 1);

  // Step 3: Re-importing completed backup_id is idempotent
  const replayRes = await callApi(handler, {
    method: 'POST',
    url: '/api/import',
    token: tokenB,
    body: { backup_id: backupId, data: expA.json.data }
  });
  assert.equal(replayRes.status, 200);
  assert.equal(replayRes.json.already_restored, true);
});

// Test 12: V7 3D & Auth UI Static Verification
await test('V7 3D Ultra-Premium shaders and Email+Password Auth UI elements present', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const scene = fs.readFileSync(path.join(ROOT, 'public/js/scene3d.js'), 'utf8');
  assert.ok(html.includes('id="auth-gate"'), 'Auth modal present');
  assert.ok(html.includes('id="signout-btn"'), 'Sign Out button present');
  assert.ok(scene.includes('coronaMat'), 'V7 Chromatic Plasma Corona shader present');
  assert.ok(scene.includes('crystalShards'), 'V7 Orbiting Crystal Shards present');
  assert.ok(scene.includes('nebulaMat'), 'V7 Volumetric Nebula shader present');
  assert.ok(scene.includes('astroFloorMat'), 'V7 Trophy Room Astrolabe Floor present');
  assert.ok(scene.includes('diamondDust'), 'V7 Trophy Room Diamond Dust present');
  assert.ok(scene.includes("mode === 'reduced_motion'"), 'Reduced motion static guard preserved');
});


// Test 13: Vercel Multi-Segment Rewrite Routing (/api/index.js?__arix_path=...)
await test('Vercel multi-segment rewrites route /api/auth/signup, /api/auth/login, /api/bootstrap, /api/sessions/:id cleanly', async () => {
  const vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.ok(vj.functions['api/index.js'], 'vercel.json must configure api/index.js');
  assert.equal(vj.rewrites[0].source, '/api/(.*)', 'First rewrite must catch all /api/(.*)');
  assert.ok(!vj.cleanUrls, 'cleanUrls must NOT be true when rewriting to /index.html or /api');
  assert.equal(vj.rewrites[0].destination, '/api?__arix_path=$1', 'First rewrite must forward to /api?__arix_path=$1');

  const db = makeSchemaStrictMockDb();
  const redis = makeMockRedis();
  const handler = createHandler({ db, redis });

  // Simulate exact Vercel rewrite URL for 2-segment /api/auth/signup
  const su = await callApi(handler, {
    method: 'POST',
    url: '/api?__arix_path=auth/signup',
    body: { email: 'verceltest@example.com', password: 'Password123', aspirant_name: 'Vercel Tester' }
  });
  assert.equal(su.status, 201, `Rewritten /api/auth/signup must return 201, got ${su.status}: ${JSON.stringify(su.json)}`);
  const tok = su.json.token;

  // Simulate exact Vercel rewrite URL for 2-segment /api/auth/login
  const li = await callApi(handler, {
    method: 'POST',
    url: '/api?__arix_path=auth/login',
    body: { email: 'verceltest@example.com', password: 'Password123' }
  });
  assert.equal(li.status, 200, 'Rewritten /api/auth/login must return 200');

  // Simulate exact Vercel rewrite URL for /api/bootstrap?fresh=1
  const bs = await callApi(handler, {
    method: 'GET',
    url: '/api?__arix_path=bootstrap&fresh=1',
    token: tok
  });
  assert.equal(bs.status, 200, 'Rewritten /api/bootstrap?fresh=1 must return 200');
  assert.equal(bs.json.profile.aspirant_name, 'Vercel Tester');

  // Simulate exact Vercel rewrite URL for 2-segment /api/sessions/nonexistent
  const del = await callApi(handler, {
    method: 'DELETE',
    url: '/api?__arix_path=sessions/nonexistent',
    token: tok
  });
  assert.equal(del.status, 404, 'Rewritten /api/sessions/:id must reach session handler and return 404 JSON');
  assert.ok(del.json.error, '404 must be JSON from handler, not plain-text edge 404');
});


// Test 14: AI Analyst Deterministic Fallback (Zero 500s on Groq 401) + Personal Groq Key Isolation
await test('AI Analyst returns HTTP 200 3-Part Evidence fallback when Groq is unavailable & never leaks custom_groq_key', async () => {
  const db = makeSchemaStrictMockDb();
  const redis = makeMockRedis();
  const handler = createHandler({ db, redis });

  const su = await callApi(handler, {
    method: 'POST',
    url: '/api/auth/signup',
    body: { email: 'aitest@example.com', password: 'Password123', aspirant_name: 'AI Tester' }
  });
  const tok = su.json.token;

  // Save a custom_groq_key via PATCH /api/profile
  const patchRes = await callApi(handler, {
    method: 'PATCH',
    url: '/api/profile',
    token: tok,
    body: { custom_groq_key: 'gsk_test_secret_never_leak' }
  });
  assert.equal(patchRes.status, 200);

  // Bootstrap must NEVER expose the raw key, only has_custom_groq_key: true
  const boot = await callApi(handler, { method: 'GET', url: '/api/bootstrap?fresh=1', token: tok });
  assert.equal(boot.status, 200);
  assert.equal(boot.json.profile.has_custom_groq_key, true);
  assert.equal(boot.json.profile.metadata?.custom_groq_key, undefined, 'Raw custom_groq_key must NEVER be leaked to client');

  // Call /api/ai/analyze (even with invalid/offline Groq keys, must return HTTP 200 with 3-Part Evidence Standard!)
  const aiRes = await callApi(handler, {
    method: 'POST',
    url: '/api/ai/analyze',
    token: tok,
    body: { mode: 'qa', question: 'What is my biggest weakness?' }
  });
  assert.equal(aiRes.status, 200, `AI Analyst must return 200 fallback, never 500 (got ${aiRes.status}: ${JSON.stringify(aiRes.json)})`);
  assert.ok(aiRes.json.analysis.includes('Evidence'), 'Fallback must include Evidence section');
  assert.ok(aiRes.json.analysis.includes('Interpretation'), 'Fallback must include Interpretation section');
  assert.ok(aiRes.json.analysis.includes('Suggested Action'), 'Fallback must include Suggested Action section');
});


// Test 15: V8 Unified Question + Error Logging, Cross-App Linking, V8 Analytics & Multi-User question_logs Isolation
await test('V8 Unified Question Grid auto-logs linked Primary+Secondary errors, computes V8 analytics & isolates users', async () => {
  const v8Sql = fs.readFileSync(path.join(ROOT, 'supabase_v8_patch.sql'), 'utf8');
  assert.ok(v8Sql.includes('CREATE TABLE IF NOT EXISTS public.question_logs'), 'supabase_v8_patch.sql must create question_logs');
  assert.ok(v8Sql.includes('GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role'), 'supabase_v8_patch.sql must grant service_role');

  const db = makeSchemaStrictMockDb();
  const redis = makeMockRedis();
  const handler = createHandler({ db, redis });
  const today = getLocalIsoDate('Asia/Kolkata');

  const suA = await callApi(handler, {
    method: 'POST',
    url: '/api/auth/signup',
    body: { email: 'v8a@example.com', password: 'Password123', aspirant_name: 'V8 User A' }
  });
  const tokA = suA.json.token;

  const suB = await callApi(handler, {
    method: 'POST',
    url: '/api/auth/signup',
    body: { email: 'v8b@example.com', password: 'Password123', aspirant_name: 'V8 User B' }
  });
  const tokB = suB.json.token;

  // Submit 4 questions (2 correct, 1 wrong with primary + secondary error, 1 skipped)
  const smartRes = await callApi(handler, {
    method: 'POST',
    url: '/api/sessions',
    token: tokA,
    body: {
      log_date: today,
      session_label: 'LegalEdge RC Set 1',
      duration_minutes: 15,
      questions: [
        { question_number: 1, section: 'english', source_name: 'LegalEdge RC Set 1', outcome: 'correct', time_seconds: 50 },
        { question_number: 2, section: 'english', source_name: 'LegalEdge RC Set 1', outcome: 'correct', time_seconds: 55 },
        {
          question_number: 3,
          section: 'english',
          source_name: 'LegalEdge RC Set 1',
          outcome: 'wrong',
          time_seconds: 30,
          primary_error_code: 'EN03',
          secondary_error_code: 'EX04',
          root_cause: 'Rushed reading',
          notes: 'Jumped to conclusion without checking last paragraph'
        },
        { question_number: 4, section: 'english', source_name: 'LegalEdge RC Set 1', outcome: 'skipped' }
      ]
    }
  });
  assert.equal(smartRes.status, 201, `Smart session failed: ${JSON.stringify(smartRes.json)}`);
  assert.equal(smartRes.json.questions_logged, 4);
  assert.equal(smartRes.json.errors_auto_logged, 1);

  // Verify User A bootstrap has connected question_logs, linked error_logs, and V8 analytics
  const bootA = await callApi(handler, { method: 'GET', url: '/api/bootstrap?fresh=1', token: tokA });
  assert.equal(bootA.status, 200);
  assert.equal(bootA.json.question_logs.length, 4);
  assert.equal(bootA.json.error_logs.length, 1);
  assert.equal(bootA.json.error_logs[0].primary_error_code, 'EN03');
  assert.equal(bootA.json.error_logs[0].secondary_error_code, 'EX04');
  assert.equal(bootA.json.error_logs[0].question_number, 3);

  const qa = bootA.json.analytics.question_analytics;
  assert.equal(qa.totals.logged_questions, 4);
  assert.equal(qa.totals.correct, 2);
  assert.equal(qa.totals.wrong, 1);
  assert.equal(qa.totals.skipped, 1);
  assert.equal(qa.totals.total_marks_lost, 1.25);
  assert.equal(qa.top_error_pairs.length, 1);
  assert.equal(qa.top_error_pairs[0].pair, 'EN03 + EX04');

  // Verify User B sees ZERO of User A's question_logs or auto-logged errors!
  const bootB = await callApi(handler, { method: 'GET', url: '/api/bootstrap?fresh=1', token: tokB });
  assert.equal(bootB.json.question_logs.length, 0, 'User B must see 0 of User A question_logs');
  assert.equal(bootB.json.error_logs.length, 0, 'User B must see 0 of User A linked errors');
});

console.log(`\n=== AUDIT COMPLETE: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
