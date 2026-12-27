// ArixCLAT V11 Comprehensive Red-Team Audit Suite
// Tests all 12 V11 pillars, strict separation of completion vs mastery, >=3 comparable mocks evidence gate,
// 3-stage revision distinction, PWA files, and byte-for-byte groq.js integrity.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  CLAT_SYLLABUS_TOPICS,
  SYLLABUS_STATUS_FLOW,
  TASK_STATUS_FLOW,
  computePreparationCommand,
  computeSmartReschedulePlan,
  computeSyllabusIntelligence,
  computeExecutionLab,
  computeRevisionIntelligence,
  computeCurrentAffairsCoverage,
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

console.log('\n=== ArixCLAT V11 — 12-Pillar Red-Team Audit ===\n');

// 1. Preparation Command System + Smart Rescheduling
test('1. Preparation Command System: 7-day calendar, lifecycle, planned vs actual, smart reschedule', () => {
  const customBlocks = [
    { id: 'b1', date: '2026-12-24', title: 'Old Legal Drill', section: 'legal', block_type: 'practice', planned_minutes: 45, actual_minutes: 0, status: 'not_started', postpone_count: 2 },
    { id: 'b2', date: '2026-12-26', title: 'Today RC Set', section: 'english', block_type: 'practice', planned_minutes: 30, actual_minutes: 35, status: 'completed', postpone_count: 0 },
    { id: 'b3', date: '2026-12-26', title: 'Newspaper Editorial', section: 'gk', block_type: 'newspaper', planned_minutes: 40, actual_minutes: 20, status: 'partially_completed', postpone_count: 1 }
  ];
  const cmd = computePreparationCommand({
    todayIso: '2026-12-26',
    customBlocks,
    sessions: [{ session_date: '2026-12-26', section: 'english', duration_minutes: 35 }],
    mocks: [{ mock_date: '2026-12-27', name: 'LE Mock 12', mock_type: 'full' }],
    revisionItems: [{ due_date: '2026-12-26', state: 'active' }],
    dailyTargetMinutes: 180
  });
  assert.equal(cmd.week_calendar.length, 7, 'Must produce 7-day weekly calendar');
  assert.ok(TASK_STATUS_FLOW.includes('partially_completed'), 'Lifecycle must include partially_completed');
  assert.equal(cmd.overdue_tasks.length, 1, 'Overdue unfinished block must be detected');
  assert.equal(cmd.repeatedly_postponed.length, 1, 'Repeatedly postponed (>=2) must be detected');

  const moves = computeSmartReschedulePlan(cmd.overdue_tasks, customBlocks, '2026-12-26', 180);
  assert.equal(moves.length, 1, 'Overdue unfinished block b1 must be rescheduled');
  assert.ok(moves[0].to_date >= '2026-12-26', 'Rescheduled date must be today or future');
});

// 2. Complete CLAT Syllabus Intelligence (Completion vs Mastery separation)
test('2. CLAT Syllabus Intelligence: 40 topics, 7-stage lifecycle, strict Completion % vs Mastery % separation', () => {
  assert.equal(CLAT_SYLLABUS_TOPICS.length, 40, 'Must have 40 predefined CLAT topics');
  assert.equal(SYLLABUS_STATUS_FLOW.length, 7, 'Must have 7-stage lifecycle');
  const t0 = CLAT_SYLLABUS_TOPICS[0]; // en_rc_main_idea
  const t1 = CLAT_SYLLABUS_TOPICS[1]; // en_rc_inference
  const syl = computeSyllabusIntelligence({
    syllabusMap: {
      [t0.key]: { status: 'Mock Tested', notes: 'Completed notes' },
      [t1.key]: { status: 'Studied', notes: 'Read chapter' }
    },
    questionLogs: [
      { section: 'english', skill_key: t0.skill_keys[0], outcome: 'wrong', mock_id: 'm1', logged_date: '2026-12-20' },
      { section: 'english', skill_key: t0.skill_keys[0], outcome: 'wrong', mock_id: 'm1', logged_date: '2026-12-21' },
      { section: 'english', skill_key: t0.skill_keys[0], outcome: 'wrong', mock_id: 'm2', logged_date: '2026-12-22' }
    ],
    currentAffairs: [],
    todayIso: '2026-12-26'
  });
  assert.ok(syl.overall_completion_pct > 0, 'Completion % should reflect Studied / Mock Tested topics');
  assert.equal(syl.overall_demonstrated_mastery_pct, 0, 'Demonstrated mastery % must remain 0% when failing in mocks (never conflated with completion %)');
  assert.ok(syl.alerts.repeatedly_failing_in_mocks.length >= 1, 'Must flag topics failing in mocks');
  assert.ok(syl.alerts.studied_never_tested.length >= 1, 'Must flag studied-but-never-tested topics');
});

// 3. Exam Execution Strategy Laboratory (>=3 comparable mocks threshold)
test('3. Execution Strategy Lab: >=3 baseline & test comparable mocks threshold, answer changes, >=90s zero-return Qs', () => {
  const questionLogs = [
    { id: 'q1', outcome: 'wrong', time_seconds: 110, first_selected_option: 'A', selected_option: 'B', section: 'legal', skill_key: 'principle_application', mock_id: 'm1' },
    { id: 'q2', outcome: 'correct', time_seconds: 95, first_selected_option: 'C', selected_option: 'C', section: 'legal', skill_key: 'principle_application', mock_id: 'm1' },
    { id: 'q3', outcome: 'wrong', time_seconds: 60, first_selected_option: 'B', selected_option: 'D', section: 'english', skill_key: 'main_idea', mock_id: 'm2' }
  ];
  const mocks = [
    { id: 'm1', name: 'M1', mock_date: '2026-11-01', mock_type: 'full', net_score: 70, max_marks: 120, accuracy: 70 },
    { id: 'm2', name: 'M2', mock_date: '2026-11-08', mock_type: 'full', net_score: 72, max_marks: 120, accuracy: 72 },
    { id: 'm3', name: 'M3', mock_date: '2026-11-15', mock_type: 'full', net_score: 74, max_marks: 120, accuracy: 74 },
    { id: 'm4', name: 'M4', mock_date: '2026-12-01', mock_type: 'full', net_score: 79, max_marks: 120, accuracy: 77 },
    { id: 'm5', name: 'M5', mock_date: '2026-12-08', mock_type: 'full', net_score: 81, max_marks: 120, accuracy: 79 },
    { id: 'm6', name: 'M6', mock_date: '2026-12-15', mock_type: 'full', net_score: 83, max_marks: 120, accuracy: 81 }
  ];
  const experiments = [
    { id: 'e1', title: 'Too Early', strategy_type: 'section_order', start_date: '2026-12-10' }, // only 1 during
    { id: 'e2', title: 'Legal First', strategy_type: 'section_order', start_date: '2026-12-01' } // 3 before, 3 during
  ];
  const lab = computeExecutionLab({ mocks, questionLogs, experiments, mockPlans: {} });
  assert.equal(lab.high_time_low_return.length, 1, 'Must isolate >=90s non-correct questions');
  assert.equal(lab.answer_changes.total_changed, 2, 'Must count changed answers');
  const exp1 = lab.experiments.find((e) => e.id === 'e1');
  const exp2 = lab.experiments.find((e) => e.id === 'e2');
  assert.equal(exp1.sufficient_evidence, false, 'Experiment with <3 test mocks must NOT declare winner');
  assert.equal(exp2.sufficient_evidence, true, 'Experiment with >=3 baseline & >=3 test comparable mocks can declare verdict');
});

// 4. Revision Intelligence 2.0 (3-stage distinction, timed queues, 7-day forecast)
test('4. Revision Intelligence 2.0: 3-stage distinction, 10/20/30m queues, 7-day forecast', () => {
  const revisionItems = [
    { id: 'r1', title: 'Torts Principle', section: 'legal', due_date: '2026-12-25', state: 'active', reps: 2, last_rating: 'again', interval_days: 3, ease_factor: 1.9, last_reviewed_at: '2026-12-22T10:00:00Z', lapses: 2 },
    { id: 'r2', title: 'Static GK Bill', section: 'gk', due_date: '2026-12-26', state: 'active', reps: 3, last_rating: 'good', interval_days: 10, ease_factor: 2.5, last_reviewed_at: '2026-12-16T10:00:00Z', skill_key: 'gk_polity', lapses: 0 },
    { id: 'r3', title: 'Syllogism Trap', section: 'logical', due_date: '2026-12-28', state: 'active', reps: 0, last_rating: null, interval_days: 1, ease_factor: 2.5, lapses: 0 }
  ];
  const questionLogs = [
    { section: 'gk', skill_key: 'gk_polity', outcome: 'correct', mock_id: 'm1', logged_date: '2026-12-26' }
  ];
  const rev = computeRevisionIntelligence({ revisionItems, questionLogs, todayIso: '2026-12-26' });
  assert.equal(rev.three_stage_mastery.stage_1_reviewed, 2, 'Stage 1 Reviewed count must match');
  assert.equal(rev.three_stage_mastery.stage_2_recalled, 1, 'Stage 2 Recalled count must match');
  assert.equal(rev.three_stage_mastery.stage_3_applied_later, 1, 'Stage 3 Applied Later in Test count must match');
  assert.equal(rev.workload_forecast_7d.length, 7, 'Must output 7-day revision workload forecast');
  assert.ok(rev.timed_sessions['10m_count'] >= 1, 'Must populate 10m timed queue');
});

// 5. Current Affairs Coverage & Retention Tracker (duplicate warnings + staleness)
test('5. Current Affairs Coverage & Retention: monthly/theme maps, staleness, duplicate detection', () => {
  const currentAffairs = [
    { id: 'c1', title: 'Uniform Civil Code Bill Analysis', theme: 'Polity', event_date: '2026-11-10', static_background: 'Article 44 DPSP constitutional history', source_name: 'The Hindu', source_url: 'https://example.com/1' },
    { id: 'c2', title: 'Uniform Civil Code Bill Analysis', theme: 'Polity', event_date: '2026-11-15', static_background: '', source_name: '', source_url: '' }
  ];
  const ca = computeCurrentAffairsCoverage({ currentAffairs, revisionItems: [], todayIso: '2026-12-26' });
  assert.equal(ca.total_topics, 2);
  assert.equal(ca.static_linked_count, 1);
  assert.equal(ca.source_verified_count, 1);
  assert.ok(ca.old_revision_backlog.length >= 1, 'Must detect >30d unrevised backlog');
  assert.ok(ca.duplicate_warnings.length >= 1, 'Must detect near-duplicate CA topics');
});

// 6. Configurable Exam Countdown & Dynamic Phases
test('6. Configurable Exam Countdown & Phases: replaces hardcoded 2027 assumptions', () => {
  const cd = computeExamCountdown({
    examPlan: { exam_name: 'CLAT UG 2028', exam_date: '2027-12-05', daily_minutes_target: 210, weekly_mock_target: 2 },
    todayIso: '2026-12-26',
    syllabusIntel: { overall_completion_pct: 25 },
    mocks: [{ id: 'm1' }, { id: 'm2' }]
  });
  assert.equal(cd.exam_date, '2027-12-05');
  assert.equal(cd.days_remaining, 344);
  assert.equal(cd.current_phase.key, 'foundation', 'At 344 days out, phase must be foundation');
  assert.equal(cd.phases.length, 4, 'Must define 4 dynamic phases');
});

// 7. Data Accuracy Audit (reconciliation mismatch + incomplete mocks)
test('7. Data Accuracy Audit: detects score mismatch and aggregate-only mocks', () => {
  const audit = computeDataAccuracyAudit({
    mocks: [
      { id: 'm1', name: 'Mock A', mock_date: '2026-12-10', mock_type: 'full', net_score: 85, attempted: 100, correct: 80, wrong: 20, marking_correct: 1, marking_wrong: -0.25 },
      { id: 'm2', name: 'Mock B', mock_date: '2026-12-15', mock_type: 'full', net_score: 75, attempted: 100, correct: 80, wrong: 20, marking_correct: 1, marking_wrong: -0.25 }
    ],
    questionLogs: [
      { mock_id: 'm1', outcome: 'correct' },
      { mock_id: 'm1', outcome: 'wrong' }
    ],
    undoLog: [{ id: 'u1', label: 'Test undo', at: '2026-12-26T10:00:00Z' }]
  });
  assert.equal(audit.reconciliation_mismatches.length, 1, 'Must flag reconciliation mismatch when question rows do not match summary');
  assert.equal(audit.incomplete_mocks.length, 1, 'Must flag aggregate-only full mock (Mock B)');
  assert.equal(audit.undo_history_count, 1);
});

// 8. Meaningful Recognition + Action Centre + Full V11 Bundle
test('8. Full V11 Bundle: Action Centre, Personal Best Museum, Evidence-Backed Mastery Certificates', () => {
  const questionLogs = Array.from({ length: 18 }, (_, i) => ({
    id: `q${i}`,
    section: 'english',
    skill_key: 'main_idea',
    outcome: i < 16 ? 'correct' : 'wrong',
    logged_date: i < 9 ? '2026-12-10' : '2026-12-20',
    mock_id: i < 9 ? 'm1' : 'm2',
    answer_key_verified: true
  }));
  const bundle = computeV11Bundle({
    todayIso: '2026-12-26',
    v11Store: {},
    dailyLogs: [{ log_date: '2026-12-25', section: 'english', duration_minutes: 40, questions_attempted: 20, correct_count: 16 }],
    mocks: [
      { id: 'm1', name: 'Mock 1', mock_date: '2026-11-15', mock_type: 'full', net_score: 70, max_marks: 120, accuracy: 72, attempted: 95, correct: 74, wrong: 16 },
      { id: 'm2', name: 'Mock 2', mock_date: '2026-12-20', mock_type: 'full', net_score: 82.5, max_marks: 120, accuracy: 80, attempted: 102, correct: 86, wrong: 14 }
    ],
    errorLogs: [{ id: 'e1', section: 'legal', error_code: 'LR-01', marks_lost: 5, status: 'Resolved', occurrence_date: '2026-12-20' }],
    revisionItems: [],
    currentAffairs: [],
    questionLogs
  });
  assert.ok(bundle.action_centre.top_priorities.length >= 1, 'Action Centre must surface top priorities');
  assert.equal(bundle.recognition.personal_best_museum.best_comparable_mock.net_score, 82.5, 'Personal best must capture highest full mock');
  assert.ok(bundle.recognition.proof_of_improvement_cards.length >= 1, 'Proof of Improvement cards must populate from verified gains/resolutions');
  assert.ok(bundle.recognition.mastery_certificates.length >= 1, 'Evidence-backed mastery certificate must unlock when attempts>=15 & accuracy>=80% across >=2 dates');
});

// 9. PWA Manifest & Service Worker integrity (never caches /api/*)
test('9. PWA Installable App Shell: manifest.json & sw.js valid and never caches /api/*', () => {
  const manifestRaw = fs.readFileSync(path.join(ROOT, 'public/manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestRaw);
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name.includes('ArixCLAT'));

  const swRaw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  assert.ok(swRaw.includes("url.pathname.startsWith('/api/')"), 'Service worker must explicitly bypass /api/* caching');
});

// 10. Non-negotiable groq.js byte-for-byte SHA-256 check + HTML/app.js wiring check
test('10. Non-negotiable api/_lib/groq.js SHA-256 untouched & V11 UI routes wired', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'api/_lib/groq.js'));
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  assert.equal(sha, 'b26cefc0634320ff75a62fab404edbd475b3a8270685810d4f6a2eddeb6aa3a5', 'groq.js must remain 100% byte-for-byte untouched');

  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.includes('href="/manifest.json"'), 'index.html must link manifest.json');
  assert.ok(html.includes('data-route="command"'), 'index.html must include Prep Command nav item');
  assert.ok(html.includes('data-route="syllabus"'), 'index.html must include CLAT Syllabus nav item');

  const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
  assert.ok(appJs.includes('renderCommand'), 'app.js must register command route');
  assert.ok(appJs.includes('renderSyllabus'), 'app.js must register syllabus route');
  assert.ok(appJs.includes("serviceWorker.register('/sw.js')"), 'app.js must register sw.js');
});

console.log(`\nV11 Audit Results: ${passed} passed, ${failed} failed.\n`);
if (failed > 0) process.exit(1);
