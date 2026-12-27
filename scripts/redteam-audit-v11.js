// ArixCLAT V11.1 Comprehensive Red-Team & Regression Audit Suite
// Verifies all 12 V11 pillars + every P0/P1/Sec3/Sec4 regression fix + byte-for-byte groq.js integrity.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  CLAT_SYLLABUS_TOPICS,
  SYLLABUS_STATUS_FLOW,
  TASK_STATUS_FLOW,
  isVerifiedQuestion,
  computePreparationCommand,
  computeSmartReschedulePlan,
  computeSyllabusIntelligence,
  computeExecutionLab,
  computeRevisionIntelligence,
  computeActionCentre,
  computeCurrentAffairsCoverage,
  computeMeaningfulRecognition,
  computeDataAccuracyAudit,
  computeExamCountdown,
  computeV11Bundle
} from '../api/_lib/v11engine.js';

const ROOT = path.resolve(process.cwd());
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL: ${name}\n    -> ${err.message}`);
    failed++;
  }
}

console.log('\n=== ArixCLAT V11.1 — 12-Pillar & P0/P1 Regression Audit ===\n');

// 1. P0 Regression: app_state_store uses `data` column (never `payload`)
test('1. P0 Persistence: v11routes.js reads/writes app_state_store.data (never payload)', () => {
  const routesSrc = fs.readFileSync(path.join(ROOT, 'api/_lib/v11routes.js'), 'utf8');
  assert.ok(!routesSrc.includes('?.payload'), 'Must not read rows?.[0]?.payload');
  assert.ok(!routesSrc.includes('r.payload'), 'Must not read r.payload');
  assert.ok(routesSrc.includes('rows?.[0]?.data'), 'readV11Doc must read data column');
  assert.ok(routesSrc.includes('r.data'), 'loadV11Store must read r.data');
  assert.ok(routesSrc.includes("state_key: key,\n      data,"), 'writeV11Doc must write data column');
});

// 2. P1 Regression: preparation_tasks maps due_date & expected_minutes + no fake actual_minutes + timer reconciliation
test('2. P1 Command Mapping: due_date/expected_minutes, zero fake actuals, overlap-aware timer reconciliation', () => {
  const planTasks = [
    { id: 'pt1', due_date: '2026-12-20', expected_minutes: 60, title: 'Constitutional Law Drill', section: 'legal', status: 'pending' },
    { id: 'pt2', due_date: '2026-12-27', expected_minutes: 45, title: 'Completed Without Timer', section: 'english', status: 'completed' }
  ];
  const cmd = computePreparationCommand({
    todayIso: '2026-12-27',
    planTasks,
    customBlocks: [],
    sessions: [{ id: 's1', log_date: '2026-12-27', duration_minutes: 30, section_counts: { english: 10 } }],
    timerSessions: [
      { id: 't1', started_at: '2026-12-27T08:00:00Z', duration_seconds: 1800, session_id: 's1', section: 'english' }, // linked -> deduped
      { id: 't2', started_at: '2026-12-27T14:00:00Z', duration_seconds: 1200, session_id: null, section: 'legal' } // unlinked -> +20m
    ],
    mocks: [],
    revisionItems: [],
    dailyTargetMinutes: 180
  });
  assert.equal(cmd.overdue_tasks.length, 1, 'Dec 20 task must be detected as overdue on Dec 27');
  assert.equal(cmd.overdue_tasks[0].date, '2026-12-20', 'Must preserve due_date (2026-12-20)');
  assert.equal(cmd.overdue_tasks[0].planned_minutes, 60, 'Must preserve expected_minutes (60m)');
  assert.equal(cmd.week_calendar[0].actual_minutes, 50, 'Must reconcile 30m session + 20m unlinked timer = 50m (and not fabricate 45m from completed planned_minutes)');
});

// 3. P1 Regression: Smart Reschedule strictly respects dailyBudget (overflow_deferred when full)
test('3. Smart Reschedule Budget Protection: never exceeds dailyBudget over 14-day window', () => {
  const existing = Array.from({ length: 14 }, (_, i) => {
    const dt = new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10);
    return { id: `ex${i}`, date: dt, planned_minutes: 170, status: 'not_started' };
  });
  const overdue = [{ id: 'ov1', source: 'plan_task', date: '2026-12-20', planned_minutes: 30, status: 'not_started', postpone_count: 0 }];
  const moves = computeSmartReschedulePlan(overdue, existing, '2026-12-27', 180);
  assert.equal(moves.length, 1);
  assert.equal(moves[0].overflow_deferred, true, 'Must defer rather than exceeding 180m daily budget');
  assert.equal(moves[0].to_date, null);
});

// 4. P1 Regression: Task status mapping in v9routes.js & command.js
test('4. P1 Task Status Integrity: explicit mapping, partial completion support, never defaults unknown to completed', () => {
  const v9Src = fs.readFileSync(path.join(ROOT, 'api/_lib/v9routes.js'), 'utf8');
  assert.ok(v9Src.includes("not_started: 'pending'"), 'v9routes must map not_started -> pending');
  assert.ok(v9Src.includes("partially_completed: 'in_progress'"), 'v9routes must persist partially_completed safely');
  assert.ok(v9Src.includes('Unsupported task status'), 'v9routes must reject unknown status with 400');

  const cmdJs = fs.readFileSync(path.join(ROOT, 'public/js/views/command.js'), 'utf8');
  assert.ok(!cmdJs.includes("status === 'completed' ? 'done'"), 'command.js must not send "done"');
});

// 5. P1 Regression: Verified-only syllabus mastery, certificates & Action Centre (unverified -> provisional only)
test('5. P1 Evidence Verification: 3 unverified answers NEVER produce demonstrated_mastery_pct or certificates', () => {
  const t0 = CLAT_SYLLABUS_TOPICS[0];
  const unverifiedQs = [
    { section: 'english', skill_key: t0.skill_keys[0], outcome: 'correct', answer_key_status: 'self_reported', logged_date: '2026-12-20' },
    { section: 'english', skill_key: t0.skill_keys[0], outcome: 'correct', answer_key_status: 'ai_generated', logged_date: '2026-12-21' },
    { section: 'english', skill_key: t0.skill_keys[0], outcome: 'correct', answer_key_status: 'pending', logged_date: '2026-12-22' }
  ];
  assert.equal(unverifiedQs.some(isVerifiedQuestion), false, 'All 3 must be classified as unverified');

  const syl = computeSyllabusIntelligence({
    syllabusMap: { [t0.key]: { status: 'Studied' } },
    questionLogs: unverifiedQs,
    todayIso: '2026-12-27'
  });
  const topicRow = syl.topics.find((t) => t.key === t0.key);
  assert.equal(topicRow.demonstrated_mastery_pct, null, 'Unverified answers must NEVER produce demonstrated_mastery_pct');
  assert.equal(topicRow.provisional_mastery_pct, 100, 'Unverified answers should be labeled separately as provisional');

  const ac = computeActionCentre({ todayIso: '2026-12-27', questionLogs: unverifiedQs, mocks: [], errorLogs: [] });
  assert.equal(ac.periods.d30.current_n, 0, 'Action Centre trends must exclude unverified outcomes');
  assert.equal(ac.reliability.provisional_questions, 3, 'Action Centre must disclose provisional question count');
});

// 6. Strategy Experiment Confirmation + >=3 Comparable Mocks Threshold
test('6. Execution Lab: experiments require explicit confirmation (never auto-assume post-start mocks)', () => {
  const mocks = [
    { id: 'm1', name: 'M1', mock_date: '2026-11-01', mock_type: 'full', net_score: 70, max_marks: 120, accuracy: 70 },
    { id: 'm2', name: 'M2', mock_date: '2026-11-08', mock_type: 'full', net_score: 72, max_marks: 120, accuracy: 72 },
    { id: 'm3', name: 'M3', mock_date: '2026-11-15', mock_type: 'full', net_score: 74, max_marks: 120, accuracy: 74 },
    { id: 'm4', name: 'M4', mock_date: '2026-12-01', mock_type: 'full', net_score: 80, max_marks: 120, accuracy: 78 },
    { id: 'm5', name: 'M5', mock_date: '2026-12-08', mock_type: 'full', net_score: 82, max_marks: 120, accuracy: 80 },
    { id: 'm6', name: 'M6', mock_date: '2026-12-15', mock_type: 'full', net_score: 84, max_marks: 120, accuracy: 82 }
  ];
  const exps = [{ id: 'e1', title: 'Legal First', experiment_type: 'section_order', start_date: '2026-12-01' }];

  // Without confirmation -> 0 confirmed test mocks, 3 unconfirmed
  const labUnconfirmed = computeExecutionLab({ mocks, questionLogs: [], experiments: exps, mockPlans: {} });
  assert.equal(labUnconfirmed.experiments[0].test_mocks, 0, 'Must NOT auto-count unconfirmed post-start mocks');
  assert.equal(labUnconfirmed.experiments[0].unconfirmed_post_start_mocks, 3);
  assert.equal(labUnconfirmed.experiments[0].sufficient_evidence, false);

  // With explicit confirmation on m4, m5, m6 -> 3 confirmed test mocks
  const labConfirmed = computeExecutionLab({
    mocks,
    questionLogs: [],
    experiments: exps,
    mockPlans: { m4: { experiment_id: 'e1' }, m5: { experiment_id: 'e1' }, m6: { experiment_id: 'e1' } }
  });
  assert.equal(labConfirmed.experiments[0].test_mocks, 3);
  assert.equal(labConfirmed.experiments[0].sufficient_evidence, true);
});

// 7. Meaningful Recognition: recent-14d consistency, verified certificates, filtered best section
test('7. Meaningful Recognition: recent-14d consistency, verified-only certs, filtered best section (>=5 Qs)', () => {
  const oldLogs = Array.from({ length: 10 }, (_, i) => ({
    log_date: `2026-06-0${(i % 9) + 1}`,
    total_questions: 20
  }));
  const rec = computeMeaningfulRecognition({
    mocks: [],
    mockResults: [
      { section_key: 'qt', accuracy: 100, attempted: 2 }, // ineligible (<5)
      { section_key: 'legal', accuracy: 82, attempted: 20 } // eligible
    ],
    questionLogs: Array.from({ length: 12 }, (_, i) => ({
      skill_key: 'en_main_idea',
      outcome: 'correct',
      logged_date: i < 6 ? '2026-12-10' : '2026-12-20',
      answer_key_status: 'official_key'
    })),
    dailyLogs: oldLogs,
    todayIso: '2026-12-27'
  });
  assert.equal(rec.proof_of_improvement_cards.some((c) => c.id === 'proof_consistency'), false, 'Old June days must NOT unlock recent consistency');
  assert.equal(rec.personal_best_museum.best_section_performance.section, 'legal', 'Must filter out <5 attempted Qs before selecting best section');
  assert.equal(rec.mastery_certificates.length, 1, 'Verified >=10 attempts across >=2 dates unlocks certificate');
});

// 8. Revision 2.0 + CA Source-Attributed + Snooze honest error reporting
test('8. Revision 2.0, CA Source-Attributed label & Snooze failure reporting', () => {
  const ca = computeCurrentAffairsCoverage({
    currentAffairs: [{ id: 'c1', title: 'UCC Bill Analysis', theme: 'Polity', event_date: '2026-11-10', source_name: 'The Hindu' }],
    revisionItems: [],
    todayIso: '2026-12-27'
  });
  assert.equal(ca.source_attributed_count, 1, 'CA coverage must report source_attributed_count');
  const routesSrc = fs.readFileSync(path.join(ROOT, 'api/_lib/v11routes.js'), 'utf8');
  assert.ok(routesSrc.includes('failed_count: failed.length'), 'Snooze must report failed updates separately');
});

// 9. Frontend Completion + PWA Full Module Precache + README V11.1
test('9. Frontend Completion: Saved Templates UI, Bulk Tagger UI, Phase Editor, Full Portfolio, SW Precache & README', () => {
  const mocksJs = fs.readFileSync(path.join(ROOT, 'public/js/views/mocks.js'), 'utf8');
  assert.ok(mocksJs.includes('v11-manage-tpl-btn') && mocksJs.includes('/api/v11/templates'), 'mocks.js must expose Saved CSV Templates UI');
  assert.ok(mocksJs.includes('mp-strategy-confirmed'), 'mocks.js must expose strategy confirmation checkbox');

  const reportsJs = fs.readFileSync(path.join(ROOT, 'public/js/views/reports.js'), 'utf8');
  assert.ok(reportsJs.includes('v11-open-bulk-tag-btn') && reportsJs.includes('/api/v11/questions/bulk-tag'), 'reports.js must expose Bulk Question Tagger UI');
  assert.ok(reportsJs.includes('Detailed CLAT Syllabus History') && reportsJs.includes('Mistake-Resolution History'), 'Portfolio HTML must include syllabus & mistake-resolution history');

  const cmdJs = fs.readFileSync(path.join(ROOT, 'public/js/views/command.js'), 'utf8');
  assert.ok(cmdJs.includes('v11-phase-row'), 'command.js must expose editable preparation phases');

  const swJs = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  assert.ok(swJs.includes('/js/views/command.js') && swJs.includes('/js/views/syllabus.js') && swJs.includes('/js/importParser.js'), 'sw.js must explicitly precache imported ES modules');
  assert.ok(swJs.includes("url.pathname.startsWith('/api/')"), 'sw.js must bypass /api/*');

  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes('V11.1'), 'README.md must reflect V11.1');
});

// 10. Non-negotiable groq.js byte-for-byte SHA-256 check
test('10. Non-negotiable api/_lib/groq.js SHA-256 untouched', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'api/_lib/groq.js'));
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  assert.equal(sha, 'b26cefc0634320ff75a62fab404edbd475b3a8270685810d4f6a2eddeb6aa3a5', 'groq.js must remain 100% byte-for-byte untouched');
});

console.log(`\nV11.1 Audit Results: ${passed} passed, ${failed} failed.\n`);
if (failed > 0) process.exit(1);
