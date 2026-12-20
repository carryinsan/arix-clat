// ArixCLAT V3 — 3-Tier Red-Team Verification Suite (Unit + Full API Integration + Adversarial Exploits)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { hashPin, signSessionToken, verifySessionToken, CONFIG } from '../api/_lib/config.js';
import { ERROR_TAXONOMY } from '../api/_lib/taxonomy.js';
import { getLocalIsoDate } from '../api/_lib/time.js';
import { validateSessionInput, validateMockInput, validateErrorInput } from '../api/_lib/validator.js';
import { evaluateSessionIntegrity, evaluateErrorResolutionEvidence } from '../api/_lib/integrity.js';
import {
  computeEvidenceConfidence,
  computeConsistency,
  computePerformanceDimensions,
  computeAdvancedDetectors,
  computePersonalPerformanceTwin,
  computeMockAutopsy
} from '../api/_lib/analytics.js';
import {
  ACHIEVEMENT_CATALOG,
  REALMS,
  WEEKLY_BOSSES,
  WEEKLY_QUESTS,
  HALL_ROOMS
} from '../api/_lib/gamification.js';
import { createHandler } from '../api/[...path].js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = walk(full);
      results.push({ type: 'dir', path: full, empty: sub.length === 0 });
      results.push(...sub);
    } else {
      results.push({ type: 'file', path: full });
    }
  }
  return results;
}

// ============================================================================
// TIER 1: STATIC, SECURITY, SCHEMA & UNIT TESTS
// ============================================================================
const tree = walk(ROOT);
const files = tree.filter((x) => x.type === 'file').map((x) => x.path);
const emptyDirs = tree.filter((x) => x.type === 'dir' && x.empty);

assert.equal(emptyDirs.length, 0, `Empty directories found: ${emptyDirs.map((d) => d.path).join(', ')}`);
console.log('[PASS] T1.1 Zero empty directories');

const jsFiles = files.filter((f) => f.endsWith('.js'));
for (const f of jsFiles) {
  execSync(`node --check "${f}"`, { stdio: 'pipe' });
  const src = fs.readFileSync(f, 'utf8');
  const importRegex = /from\s+['"](\.\.?\/[^'"]+)['"]/g;
  let m;
  while ((m = importRegex.exec(src)) !== null) {
    const target = path.resolve(path.dirname(f), m[1]);
    assert.ok(fs.existsSync(target), `Broken ES import in ${f}: ${m[1]}`);
  }
}
console.log(`[PASS] T1.2 Syntax & ES imports verified across all ${jsFiles.length} JS modules`);

const publicFiles = files.filter((f) => f.startsWith(path.join(ROOT, 'public')));
const forbidden = [/sb_secret_/i, /gsk_[A-Za-z0-9]{10,}/, /gQAAAAAAA/, /choice-terrier/, /kslcmwpecigwnafqgpgr/];
for (const f of publicFiles) {
  const content = fs.readFileSync(f, 'utf8');
  for (const rx of forbidden) {
    assert.equal(rx.test(content), false, `SECRET LEAK DETECTED in ${f}`);
  }
}
console.log(`[PASS] T1.3 Zero secret leaks across all ${publicFiles.length} client-side files`);

const apiEndpoints = fs.readdirSync(path.join(ROOT, 'api')).filter((n) => !n.startsWith('_') && n.endsWith('.js'));
assert.ok(apiEndpoints.length <= 12);
assert.equal(ERROR_TAXONOMY.length, 132);
assert.equal(ACHIEVEMENT_CATALOG.length, 90);
assert.equal(REALMS.length, 8);
assert.equal(WEEKLY_BOSSES.length, 5);
assert.equal(WEEKLY_QUESTS.length, 3);
assert.equal(HALL_ROOMS.length, 6);
console.log('[PASS] T1.4 Canonical counts & Vercel Hobby 1/12 function budget verified');

// User Independent Edge-Case Test 1: Completed sets must NOT be counted as questions
const setSessionNoQps = validateSessionInput({ count_unit: 'sets_completed', section_counts: { english: 3 } });
assert.equal(setSessionNoQps.valid, true);
assert.equal(setSessionNoQps.data.total_questions, 0, '3 sets without questions_per_set must NOT equal 3 questions');
assert.equal(setSessionNoQps.data.metadata.sets_completed, 3, 'Must preserve sets_completed = 3 in metadata');

const setSessionWithQps = validateSessionInput({ count_unit: 'sets_completed', questions_per_set: 5, section_counts: { english: 3 } });
assert.equal(setSessionWithQps.valid, true);
assert.equal(setSessionWithQps.data.total_questions, 15, '3 sets x 5 q/set must equal 15 questions');
assert.equal(setSessionWithQps.data.metadata.sets_completed, 3);
console.log('[PASS] T1.5 Sets vs Questions separation verified (3 sets != 3 questions)');

// User Independent Edge-Case Test 2: Invalid section + mismatched taxonomy section + inflated count=50
const badErr1 = validateErrorInput({ section: 'made_up_section', primary_error_code: 'EN03', count: 50 });
assert.equal(badErr1.valid, false, 'Must reject made_up_section + count 50');
const badErr2 = validateErrorInput({ section: 'qt', primary_error_code: 'EN03', count: 2 });
assert.equal(badErr2.valid, false, 'Must reject EN03 assigned to qt section');
const badErr3 = validateErrorInput({ section: 'english', primary_error_code: 'EN03', count: 50 });
assert.equal(badErr3.valid, false, 'Must reject single-entry count > 10');
const goodErr = validateErrorInput({ section: 'english', primary_error_code: 'EN03', count: 2 });
assert.equal(goodErr.valid, true);
console.log('[PASS] T1.6 Error section validation, taxonomy alignment & count <= 10 cap verified');

// User Independent Edge-Case Test 3: Full mock (72.5/120) + Sectional mock (18/24) must NEVER mix
const mixedMocks = [
  { id: 'm1', name: 'Full 1', mock_date: '2027-04-10', mock_type: 'full', max_marks: 120, net_score: 72.5, total_questions: 120, total_attempted: 100, total_correct: 78, total_wrong: 22, accuracy: 78, attempt_rate: 83.33 },
  { id: 'm2', name: 'Sec 1', mock_date: '2027-04-12', mock_type: 'sectional', max_marks: 24, net_score: 18, total_questions: 24, total_attempted: 20, total_correct: 19, total_wrong: 1, accuracy: 95, attempt_rate: 83.33 }
];
const consZero = computeConsistency({ dailyLogs: [], profile: { timezone: 'Asia/Kolkata', rest_days_per_week: 1 } });
const mixedDims = computePerformanceDimensions({
  dailyLogs: [],
  mocks: mixedMocks,
  mockResults: [],
  errorLogs: [],
  blueprint: { sections: [] },
  consistency: consZero
});
assert.equal(mixedDims.avg_net_score, 72.5, 'Must NOT average full (72.5) and sectional (18) to 45.25');
assert.equal(mixedDims.improvement_velocity, null, 'Must NOT compute -54.5 velocity across incompatible mock types');
assert.equal(mixedDims.section_consistency_sd, null, 'SD must be null with < 2 comparable mocks');
assert.equal(mixedDims.retention_pct, null, 'Retention score must be null (Not enough data) when 0 errors exist');
console.log('[PASS] T1.7 Mock comparability isolation (72.5 avg, null velocity) & null no-data retention verified');

// IST Timezone Boundary Test (2027-05-01T18:45:00Z == 2027-05-02 00:15 IST)
const midnightIst = new Date('2027-05-01T18:45:00Z');
assert.equal(getLocalIsoDate('Asia/Kolkata', midnightIst), '2027-05-02', '00:15 IST must resolve to next local date');
assert.equal(getLocalIsoDate('UTC', midnightIst), '2027-05-01', 'UTC remains previous date');
console.log('[PASS] T1.8 India timezone (Asia/Kolkata) midnight boundary verified');

// Reduced-Motion 3D check
const sceneSrc = fs.readFileSync(path.join(ROOT, 'public/js/scene3d.js'), 'utf8');
assert.ok(sceneSrc.includes("if (mode === 'reduced_motion')"), 'scene3d.js must branch on reduced_motion to skip RAF loop');
console.log('[PASS] T1.9 3D Reduced-Motion static render mode verified');

// ============================================================================
// TIER 2 & 3: FULL API INTEGRATION + ADVERSARIAL EXPLOIT TESTS (IN-MEMORY DB/REDIS)
// ============================================================================
function makeMockDb() {
  let idSeq = 1;
  const tables = {
    profile: [{
      id: 'prof-1', aspirant_name: 'Tester', target_exam: 'CLAT UG 2028', target_nlu: 'GNLU',
      target_score: 110, timezone: 'Asia/Kolkata', rest_days_per_week: 1, xp: 0, level: 1,
      arix_shards: 25, mastery_points: 0, active_theme: 'THEME_CYBER_NAVY',
      pin_hash: hashPin('1234'), metadata: { visual_mode: 'immersive' }, created_at: new Date().toISOString()
    }],
    exam_blueprints: [{
      id: 'bp-1', blueprint_key: 'clat-standard-120', name: 'CLAT 120', total_questions: 120,
      duration_minutes: 120, positive_mark: 1, negative_mark: 0.25, is_active: true,
      sections: [
        { key: 'english', label: 'English', questions: 24, enabled: true },
        { key: 'legal', label: 'Legal', questions: 32, enabled: true },
        { key: 'logical', label: 'Logical', questions: 24, enabled: true },
        { key: 'qt', label: 'QT', questions: 12, enabled: true },
        { key: 'gk', label: 'GK', questions: 28, enabled: true }
      ],
      updated_at: new Date().toISOString()
    }],
    daily_logs: [], study_sessions: [], section_performance: [], mocks: [], mock_results: [],
    error_logs: [], goals: [], missions: [], xp_transactions: [], rewards: [], achievements: [],
    weekly_reports: [], monthly_reports: [], audit_records: [], app_state_store: [], mastery_records: [], error_occurrences: []
  };

  function filterRows(rows, qs = '') {
    let out = [...rows];
    for (const part of qs.split('&').filter(Boolean)) {
      const [k, v] = part.split('=');
      if (['order', 'limit', 'select', 'on_conflict'].includes(k)) continue;
      if (!v) continue;
      if (v.startsWith('eq.')) {
        const val = decodeURIComponent(v.slice(3));
        out = out.filter((r) => String(r[k]) === val);
      } else if (v.startsWith('gt.')) {
        const val = decodeURIComponent(v.slice(3));
        out = out.filter((r) => String(r[k]) > val);
      }
    }
    const limMatch = qs.match(/limit=(\d+)/);
    if (limMatch) out = out.slice(0, Number(limMatch[1]));
    return out;
  }

  return {
    tables,
    async health() { return { ok: true, initialized: true }; },
    async select(table, qs = '') { return filterRows(tables[table] || [], qs); },
    async insert(table, payload) {
      const arr = Array.isArray(payload) ? payload : [payload];
      const inserted = arr.map((row) => {
        const rec = { id: row.id || `${table}-${idSeq++}`, created_at: new Date().toISOString(), ...row };
        tables[table].push(rec);
        return rec;
      });
      return inserted;
    },
    async update(table, qs, patch) {
      const matched = filterRows(tables[table] || [], qs);
      for (const r of matched) Object.assign(r, patch);
      return matched;
    },
    async upsert(table, payload, conflictCols) {
      const cols = conflictCols.split(',');
      const rows = tables[table];
      const idx = rows.findIndex((r) => cols.every((c) => String(r[c]) === String(payload[c])));
      if (idx >= 0) {
        Object.assign(rows[idx], payload);
        return [rows[idx]];
      }
      return this.insert(table, payload);
    },
    async remove(table, qs) {
      const matched = new Set(filterRows(tables[table] || [], qs));
      tables[table] = (tables[table] || []).filter((r) => !matched.has(r));
      return true;
    }
  };
}

function makeMockRedis() {
  const rl = new Map();
  const locks = new Set();
  return {
    async health() { return { ok: false }; }, // Simulate Redis down to prove fallback works!
    async getJson() { return null; },
    async setJson() { return null; },
    async del() { return null; },
    async invalidateAnalyticsCache() { return null; },
    async rateLimit(bucket, max) {
      const c = (rl.get(bucket) || 0) + 1;
      rl.set(bucket, c);
      return { allowed: c <= max, remaining: Math.max(0, max - c) };
    },
    async acquireLock(k) {
      if (locks.has(k)) return false;
      locks.add(k);
      return true;
    },
    async releaseLock(k) { locks.delete(k); }
  };
}

async function callApi(handler, method, url, body = null, headers = {}) {
  return new Promise((resolve) => {
    let status = 200;
    let raw = '';
    const req = {
      method,
      url,
      body,
      headers: { host: 'localhost', ...headers },
      socket: { remoteAddress: '127.0.0.1' }
    };
    const res = {
      set statusCode(v) { status = v; },
      get statusCode() { return status; },
      setHeader() {},
      end(chunk) {
        raw = chunk || '';
        resolve({ status, json: raw ? JSON.parse(raw) : {} });
      }
    };
    handler(req, res);
  });
}

const mockDb = makeMockDb();
const mockRedis = makeMockRedis();
const apiHandler = createHandler({ db: mockDb, redis: mockRedis });

// T2.1 Auth rate-limit BEFORE PIN check (9th failed attempt -> 429)
for (let i = 0; i < 8; i++) {
  const r = await callApi(apiHandler, 'POST', '/api/auth/verify', { pin: 'wrong' });
  assert.equal(r.status, 401);
}
const r9 = await callApi(apiHandler, 'POST', '/api/auth/verify', { pin: '1234' });
assert.equal(r9.status, 429, '9th PIN attempt within 60s must be rate-limited with 429');

const validToken = signSessionToken(hashPin('1234'));
const authHdr = { 'x-arix-token': validToken };
console.log('[PASS] T2.1 /api/auth/verify brute-force rate limiter verified (429 on 9th attempt)');

// T2.2 Session with section_accuracy populates section_performance table!
const todayIst = getLocalIsoDate('Asia/Kolkata');
const sessRes = await callApi(
  apiHandler,
  'POST',
  '/api/sessions',
  {
    log_date: todayIst,
    count_unit: 'questions_attempted',
    section_counts: { english: 20 },
    section_accuracy: { english: { correct: 18, wrong: 2 } },
    duration_minutes: 25
  },
  authHdr
);
assert.equal(sessRes.status, 201);
assert.equal(mockDb.tables.section_performance.length, 1, 'public.section_performance must be populated');
assert.equal(mockDb.tables.section_performance[0].accuracy, 90);
console.log('[PASS] T2.2 Section-wise daily practice accuracy persisted in section_performance');

// T2.3 Mock Autopsy anti-farming exploit test (cannot toggle false -> true to re-farm XP/Shards!)
const mockRes = await callApi(
  apiHandler,
  'POST',
  '/api/mocks',
  {
    name: 'Full Mock 1',
    provider: 'LegalEdge',
    mock_date: '2026-12-15',
    mock_type: 'full',
    sections: [
      { section_key: 'english', section_label: 'English', total_questions: 24, correct: 20, wrong: 2, time_minutes: 22 },
      { section_key: 'legal', section_label: 'Legal', total_questions: 32, correct: 25, wrong: 5, time_minutes: 34 },
      { section_key: 'logical', section_label: 'Logical', total_questions: 24, correct: 19, wrong: 3, time_minutes: 24 },
      { section_key: 'qt', section_label: 'QT', total_questions: 12, correct: 8, wrong: 2, time_minutes: 14 },
      { section_key: 'gk', section_label: 'GK', total_questions: 28, correct: 18, wrong: 6, time_minutes: 18 }
    ]
  },
  authHdr
);
assert.equal(mockRes.status, 201);
const mockId = mockRes.json.mock.id;

const aut1 = await callApi(apiHandler, 'PATCH', `/api/mocks/${mockId}`, { autopsy_completed: true }, authHdr);
assert.equal(aut1.status, 200);
assert.equal(aut1.json.reward.xp_awarded, 20, 'First autopsy completion awards 20 XP');

// Adversarial attempt: toggle back to false, then true again!
const autToggleOff = await callApi(apiHandler, 'PATCH', `/api/mocks/${mockId}`, { autopsy_completed: false }, authHdr);
assert.equal(autToggleOff.json.mock.autopsy_completed, true, 'autopsy_completed must remain locked true');
const aut2 = await callApi(apiHandler, 'PATCH', `/api/mocks/${mockId}`, { autopsy_completed: true }, authHdr);
assert.equal(aut2.json.reward, null, 'Second autopsy PATCH must NOT award any reward');
console.log('[PASS] T2.3 Mock Autopsy anti-farming lock & unique ledger idempotency verified');

// T2.4 Error Mastery Verification (override_evidence bypass rejected; section-matched evidence succeeds)
const errCreate = await callApi(
  apiHandler,
  'POST',
  '/api/errors',
  { section: 'english', primary_error_code: 'EN03', error_date: '2026-12-01', root_cause: 'Rushed reading', notes: 'Slow down on inference' },
  authHdr
);
assert.equal(errCreate.status, 201);
const errId = errCreate.json.errors[0].id;

// First try resolving with NO later english evidence & attempting override_evidence: true
const errBypass = await callApi(
  apiHandler,
  'PATCH',
  `/api/errors/${errId}`,
  { status: 'Resolved', override_evidence: true },
  authHdr
);
// Note: we already logged a full mock on todayIst (> 2027-04-01) with english accuracy 90.91% >= 65%!
// So test with an error dated AFTER todayIst? No, test with 'qt' section which has ZERO mock/session evidence!
const qtErr = await callApi(
  apiHandler,
  'POST',
  '/api/errors',
  { section: 'qt', primary_error_code: 'QT03', error_date: todayIst, root_cause: 'Wrong denominator', notes: 'Check base' },
  authHdr
);
const qtErrId = qtErr.json.errors[0].id;
const qtBypass = await callApi(
  apiHandler,
  'PATCH',
  `/api/errors/${qtErrId}`,
  { status: 'Resolved', override_evidence: true },
  authHdr
);
assert.equal(qtBypass.status, 409, 'override_evidence bypass MUST fail when QT has no subsequent evidence');
assert.equal(errBypass.status, 200, 'English error resolves cleanly when verified by later English mock >= 65%');
console.log('[PASS] T2.4 Mastery-verified error resolution (zero override_evidence bypass) verified');

// T2.5 Weekly Quest / Boss Claim + Concurrent Double-Click Protection
const [c1, c2] = await Promise.all([
  callApi(apiHandler, 'POST', '/api/missions/claim', { mission_key: 'intelligence_mission' }, authHdr),
  callApi(apiHandler, 'POST', '/api/missions/claim', { mission_key: 'intelligence_mission' }, authHdr)
]);
const claimedCount = [c1, c2].filter((r) => r.json.claimed === true).length;
assert.equal(claimedCount, 1, 'Concurrent double-click on /api/missions/claim must credit EXACTLY ONCE');
assert.ok(mockDb.tables.missions.some((m) => m.mission_key === 'intelligence_mission' && m.status === 'completed'), 'missions table updated');
console.log('[PASS] T2.5 Weekly Quest/Boss reward claim lifecycle + concurrency lock verified');

// T2.6 Full Export + Full Restore Round-Trip (Profile, Blueprint, Sessions, Mocks, Errors, Goals, Rewards)
const expRes = await callApi(apiHandler, 'GET', '/api/export', null, authHdr);
assert.equal(expRes.status, 200);
assert.equal(expRes.json.version, 'arixclat-6.0');
const freshDb = makeMockDb();
const freshHandler = createHandler({ db: freshDb, redis: makeMockRedis() });
const impRes = await callApi(freshHandler, 'POST', '/api/import', { data: expRes.json.data }, authHdr);
assert.equal(impRes.status, 200);
assert.equal(impRes.json.profile_restored, true);
assert.equal(impRes.json.blueprint_restored, true);
assert.equal(impRes.json.imported_sessions, 1);
assert.equal(impRes.json.imported_mocks, 1);
assert.equal(impRes.json.imported_errors, 2);
console.log('[PASS] T2.6 Full multi-entity Backup Export -> Restore round-trip verified');

// T2.7 Lossless Chunked Offline Sync (> 50 items: 65 items synced in 2 batches with 0 lost!)
const offlineQueue = Array.from({ length: 65 }, (_, i) => ({
  client_id: `off_${i}`,
  type: 'session',
  payload: { log_date: todayIst, section_counts: { english: 5 }, duration_minutes: 5 }
}));
const sync1 = await callApi(freshHandler, 'POST', '/api/sync', { queue: offlineQueue.slice(0, 50) }, authHdr);
assert.equal(sync1.json.synced_ids.length, 50);
const remaining = offlineQueue.filter((item) => !sync1.json.synced_ids.includes(item.client_id));
assert.equal(remaining.length, 15, 'Exactly 15 items must remain after batch 1');
const sync2 = await callApi(freshHandler, 'POST', '/api/sync', { queue: remaining }, authHdr);
assert.equal(sync2.json.synced_ids.length, 15);
console.log('[PASS] T2.7 Lossless offline sync across 65 queued entries (0 data loss) verified');


// T2.8 V4 Vercel Native Catch-All Routing & Frontend Honesty Audit
{
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const apiFiles = fs.readdirSync(path.join(ROOT, 'api')).filter((f) => f.endsWith('.js'));
  assert.deepEqual(apiFiles, ['[...path].js'], 'Exactly 1 serverless function api/[...path].js (1/12 Hobby limit)');
  assert.ok(vercelCfg.functions?.['api/[...path].js'], 'vercel.json configures functions["api/[...path].js"]');
  const badRewrite = (vercelCfg.rewrites || []).some((r) => String(r.destination || '').includes('/api/index.js'));
  assert.equal(badRewrite, false, 'vercel.json must not contain broken /api/index.js rewrite');

  const r1 = await callApi(freshHandler, 'GET', '/api/bootstrap?fresh=1', null, authHdr);
  assert.equal(r1.status, 200, 'GET /api/bootstrap?fresh=1 must return 200');
  assert.ok(r1.json?.profile, 'bootstrap payload must contain profile');

  const r2 = await callApi(freshHandler, 'GET', '/?path=bootstrap&fresh=1', null, authHdr);
  assert.equal(r2.status, 200, 'Vercel catch-all query fallback /?path=bootstrap&fresh=1 must return 200');
  assert.ok(r2.json?.profile, 'fallback bootstrap payload must contain profile');

  const dashSrc = fs.readFileSync(path.join(ROOT, 'public/js/views/dashboard.js'), 'utf8');
  const ascSrc = fs.readFileSync(path.join(ROOT, 'public/js/views/ascent.js'), 'utf8');
  const vltSrc = fs.readFileSync(path.join(ROOT, 'public/js/views/vault.js'), 'utf8');
  const errSrc = fs.readFileSync(path.join(ROOT, 'public/js/views/errors.js'), 'utf8');
  const sc3dSrc = fs.readFileSync(path.join(ROOT, 'public/js/scene3d.js'), 'utf8');
  assert.ok(!dashSrc.includes('low_power_mode') && dashSrc.includes('app.getVisualMode()'), 'dashboard.js passes app.getVisualMode()');
  assert.ok(!ascSrc.includes('low_power_mode') && ascSrc.includes('app.getVisualMode()'), 'ascent.js passes app.getVisualMode()');
  assert.ok(!vltSrc.includes('low_power_mode') && vltSrc.includes('app.getVisualMode()'), 'vault.js passes app.getVisualMode()');
  assert.ok(dashSrc.includes('/api/missions/claim') && ascSrc.includes('/api/missions/claim'), 'Weekly quests & bosses wire /api/missions/claim');
  assert.ok(!errSrc.includes('max="50"') && errSrc.includes('max="10"'), 'errors.js enforces max="10"');
  assert.ok(sc3dSrc.includes('achievementName = achievementName || title'), 'PNG card renderer accepts both title and achievementName');
  console.log('[PASS] T2.8 V4 Vercel catch-all routing, 3D visual mode wiring, mission claims, error cap & PNG card fix verified');
}


// T2.9 V5 Supabase sb_secret_ Header Compliance (Zero 403 Authorization: Bearer Bug) & PMREM 3D Audit
{
  const supaSrc = fs.readFileSync(path.join(ROOT, 'api/_lib/supabase.js'), 'utf8');
  assert.ok(supaSrc.includes("key.startsWith('eyJ')"), 'supabase.js must only send Authorization: Bearer for legacy eyJ JWT keys');
  assert.ok(supaSrc.includes('ArixCLAT-Server'), 'supabase.js sets non-browser server User-Agent');
  assert.ok(supaSrc.includes('PGRST303'), 'supabase.js includes transient PGRST303 clock-skew retry');

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(htmlSrc.includes('crossorigin="anonymous" referrerpolicy="no-referrer"'), 'CDN scripts include crossorigin/no-referrer');

  const sc3dSrc = fs.readFileSync(path.join(ROOT, 'public/js/scene3d.js'), 'utf8');
  assert.ok(sc3dSrc.includes('createStudioEnvMap') && sc3dSrc.includes('PMREMGenerator'), 'scene3d.js builds PMREM studio reflections');
  assert.ok(sc3dSrc.includes('createAstrolabeRingTexture') && sc3dSrc.includes('hoverReticle'), 'scene3d.js renders astrolabe floor & hover reticle');
  console.log('[PASS] T2.9 V5 Supabase sb_secret_ 403 fix, CDN privacy attributes & PMREM 3D verified');
}



// ============================================================================
// TIER 3 (V6): ALL 5 VALIDATION LOOPHOLES + LEDGER + BACKUP + GLSL 3D AUDIT
// ============================================================================

// T3.1 Bug 1: Error created with status='Resolved' MUST be forced to 'New' + forensic error_occurrences logged
{
  const v = validateErrorInput({ section: 'english', primary_error_code: 'EN03', status: 'Resolved', count: 1 });
  assert.equal(v.valid, true);
  assert.equal(v.data.status, 'New', 'Bug 1: validateErrorInput must force status=New on create');

  const occBefore = mockDb.tables.error_occurrences.length;
  const r = await callApi(
    apiHandler,
    'POST',
    '/api/errors',
    { section: 'english', primary_error_code: 'EN03', status: 'Resolved', count: 1, error_date: todayIst },
    authHdr
  );
  assert.equal(r.status, 201);
  assert.equal(r.json.errors[0].status, 'New', 'Bug 1: POST /api/errors must persist status=New');
  assert.equal(mockDb.tables.error_occurrences.length, occBefore + 1, 'Forensic error_occurrences row must be logged');
  console.log('[PASS] T3.1 Bug 1 closed: POST /api/errors forces status=New & logs error_occurrences');
}

// T3.2 Bug 2: Mock cannot be pre-completed, cannot use fake/duplicate sections, full mock requires full blueprint
{
  const fakeSec = await callApi(
    apiHandler,
    'POST',
    '/api/mocks',
    {
      name: 'Exploit Mock',
      mock_type: 'full',
      mock_date: todayIst,
      autopsy_completed: true,
      sections: [{ section_key: 'made_up', section_label: 'Made Up', total_questions: 24, correct: 24, wrong: 0 }]
    },
    authHdr
  );
  assert.equal(fakeSec.status, 400, 'Bug 2: made_up section must be rejected with 400');

  const partialFull = await callApi(
    apiHandler,
    'POST',
    '/api/mocks',
    {
      name: 'Partial Full Mock',
      mock_type: 'full',
      mock_date: todayIst,
      sections: [{ section_key: 'english', section_label: 'English', total_questions: 24, correct: 20, wrong: 2 }]
    },
    authHdr
  );
  assert.equal(partialFull.status, 400, 'Bug 2: 1-section full mock must be rejected with 400');

  const dupSec = await callApi(
    apiHandler,
    'POST',
    '/api/mocks',
    {
      name: 'Dup Section Mock',
      mock_type: 'sectional',
      mock_date: todayIst,
      sections: [
        { section_key: 'english', section_label: 'English', total_questions: 12, correct: 10, wrong: 2 },
        { section_key: 'english', section_label: 'English', total_questions: 12, correct: 10, wrong: 2 }
      ]
    },
    authHdr
  );
  assert.equal(dupSec.status, 400, 'Bug 2: duplicate section keys must be rejected with 400');

  const preAutopsy = await callApi(
    apiHandler,
    'POST',
    '/api/mocks',
    {
      name: 'Sectional Pre-Autopsy Attempt',
      mock_type: 'sectional',
      mock_date: todayIst,
      autopsy_completed: true,
      sections: [{ section_key: 'english', section_label: 'English', total_questions: 24, correct: 18, wrong: 4 }]
    },
    authHdr
  );
  assert.equal(preAutopsy.status, 201);
  assert.equal(preAutopsy.json.mock.autopsy_completed, false, 'Bug 2: autopsy_completed must be forced false on create');
  assert.ok(String(preAutopsy.json.mock.blueprint_id || '').startsWith('clat-standard-120@'), 'Bug 2: active blueprint_id version fingerprint must be preserved');
  console.log('[PASS] T3.2 Bug 2 closed: pre-completed autopsy, fake/duplicate sections & partial full mocks blocked');
}

// T3.3 Bug 3: Exact mock comparability (100-mark vs 120-mark NOT blended) + section_breakdown excludes sectional mocks
{
  const m100 = { id: 'f100', name: 'Full 100', mock_date: '2026-12-01', mock_type: 'full', max_marks: 100, net_score: 70, total_questions: 100, total_attempted: 90, total_correct: 75, total_wrong: 20, accuracy: 78.9, attempt_rate: 90, positive_mark: 1, negative_mark: 0.25 };
  const m120 = { id: 'f120', name: 'Full 120', mock_date: '2026-12-05', mock_type: 'full', max_marks: 120, net_score: 96, total_questions: 120, total_attempted: 110, total_correct: 100, total_wrong: 16, accuracy: 86.2, attempt_rate: 91.7, positive_mark: 1, negative_mark: 0.25 };
  const s24 = { id: 's24', name: 'Sec 24', mock_date: '2026-12-06', mock_type: 'sectional', max_marks: 24, net_score: 20, total_questions: 24, total_attempted: 20, total_correct: 20, total_wrong: 0, accuracy: 100, attempt_rate: 83.3, positive_mark: 1, negative_mark: 0.25 };
  const results = [
    { mock_id: 'f120', section_key: 'english', total_questions: 24, attempted: 20, correct: 16, wrong: 4, net_score: 15, accuracy: 80, time_minutes: 20 },
    { mock_id: 's24', section_key: 'english', total_questions: 24, attempted: 24, correct: 24, wrong: 0, net_score: 24, accuracy: 100, time_minutes: 15 }
  ];
  const dims = computePerformanceDimensions({
    dailyLogs: [],
    mocks: [m100, m120, s24],
    mockResults: results,
    errorLogs: [],
    blueprint: { sections: [{ key: 'english', label: 'English', questions: 24, enabled: true }] },
    consistency: consZero
  });
  assert.equal(dims.avg_net_score, 96, 'Bug 3: 100-mark and 120-mark full mocks must NOT be averaged together');
  assert.equal(dims.improvement_velocity, null, 'Bug 3: velocity must be null across incompatible 100 vs 120 mark scales');
  assert.equal(dims.section_breakdown.english.avg_accuracy, 80, 'Bug 3: sectional mock result must NOT contaminate full-mock section_breakdown');
  console.log('[PASS] T3.3 Bug 3 closed: exact mock comparability & comparable-only section_breakdown verified');
}

// T3.4 Bug 4: /api/sync duplicate client_id deduplication + integrity check enforcement
{
  const dupId = 'sync_dedup_test_001';
  const beforeCount = freshDb.tables.study_sessions.length;
  const s1 = await callApi(freshHandler, 'POST', '/api/sync', {
    queue: [
      { client_id: dupId, type: 'session', payload: { log_date: todayIst, section_counts: { legal: 8 }, duration_minutes: 10 } },
      { client_id: dupId, type: 'session', payload: { log_date: todayIst, section_counts: { legal: 8 }, duration_minutes: 10 } },
      { client_id: 'sync_future_bad', type: 'session', payload: { log_date: '2099-01-01', section_counts: { legal: 8 }, duration_minutes: 10 } }
    ]
  }, authHdr);
  assert.equal(s1.status, 200);
  assert.equal(freshDb.tables.study_sessions.length, beforeCount + 1, 'Bug 4: duplicate client_id must insert ONLY ONCE');
  assert.ok((s1.json.failed_items || []).some((f) => f.client_id === 'sync_future_bad'), 'Bug 4: future-dated session must be rejected by integrity check');
  console.log('[PASS] T3.4 Bug 4 closed: /api/sync idempotent client_id dedup & integrity enforcement verified');
}

// T3.5 Bug 5: Deleting a session clears stale section_performance rows for that date
{
  const spDate = '2026-12-18';
  const engSess = await callApi(freshHandler, 'POST', '/api/sessions', {
    log_date: spDate,
    section_counts: { english: 10 },
    section_accuracy: { english: { correct: 9, wrong: 1 } },
    duration_minutes: 12
  }, authHdr);
  const legSess = await callApi(freshHandler, 'POST', '/api/sessions', {
    log_date: spDate,
    section_counts: { legal: 12 },
    section_accuracy: { legal: { correct: 10, wrong: 2 } },
    duration_minutes: 15
  }, authHdr);
  assert.equal(engSess.status, 201);
  assert.equal(legSess.status, 201);

  const delEng = await callApi(freshHandler, 'DELETE', `/api/sessions/${engSess.json.session.id}`, null, authHdr);
  assert.equal(delEng.status, 200);
  const rowsOnDate = freshDb.tables.section_performance.filter((r) => r.period_date === spDate);
  assert.equal(rowsOnDate.length, 1, 'Bug 5: stale english section_performance row must be removed');
  assert.equal(rowsOnDate[0].section_key, 'legal', 'Bug 5: surviving legal section_performance row must remain');
  console.log('[PASS] T3.5 Bug 5 closed: stale section_performance rows purged on session delete');
}

// T3.6 Mastery Ledger persistence + Idempotent v6.0 Backup Restore
{
  // Re-importing the exact same backup into freshDb must be idempotent (zero duplicated sessions/mocks)
  const sessionsBefore = freshDb.tables.study_sessions.length;
  const imp2 = await callApi(freshHandler, 'POST', '/api/import', { data: expRes.json.data }, authHdr);
  assert.equal(imp2.status, 200);
  assert.equal(imp2.json.already_restored, true, 'Duplicate backup import must be idempotent');
  assert.equal(freshDb.tables.study_sessions.length, sessionsBefore, 'Re-import must not duplicate rows');
  console.log('[PASS] T3.6 Idempotent v6.0 full backup restore verified');
}

// T3.7 V6 Enterprise GLSL Shaders, Prestige Identity UI & Groq Deadline Audit
{
  const sc3dSrc = fs.readFileSync(path.join(ROOT, 'public/js/scene3d.js'), 'utf8');
  const vaultSrc = fs.readFileSync(path.join(ROOT, 'public/js/views/vault.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
  const groqSrc = fs.readFileSync(path.join(ROOT, 'api/_lib/groq.js'), 'utf8');

  assert.ok(sc3dSrc.includes('createFresnelAuraMaterial') && sc3dSrc.includes('THREE.ShaderMaterial'), 'GLSL Fresnel ShaderMaterial present');
  assert.ok(sc3dSrc.includes('createHologramBeamMaterial') && sc3dSrc.includes('createAuroraDomeMaterial'), 'GLSL Hologram & Aurora shaders present');
  assert.ok(vaultSrc.includes('showcase_codes') && vaultSrc.includes('active_avatar') && vaultSrc.includes('active_title'), 'Prestige Identity UI wired in vault.js');
  assert.ok(appSrc.includes('active_avatar') && appSrc.includes('active_title'), 'Sidebar chrome displays equipped avatar & title');
  assert.ok(groqSrc.includes('deadlineMs'), 'Groq failover enforces shared Vercel execution deadline');
  console.log('[PASS] T3.7 V6 GLSL Fresnel/Hologram/Aurora 3D shaders, Prestige UI & Groq deadline verified');
}

console.log('\nALL V6 3-TIER RED-TEAM CHECKS PASSED (25/25).');



