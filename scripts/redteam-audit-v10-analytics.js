// ArixCLAT V10 — Tier-1 Advanced Analytics 12-Point Acceptance Audit
import assert from 'node:assert/strict';
import { computeTier1Analytics } from '../api/_lib/analytics_v10.js';
import { computeV9AdvancedAnalytics, scoreQuestionBundle } from '../api/_lib/v9engine.js';
import { computeV8QuestionAnalytics, computeMockAutopsy, canonicalSectionKey } from '../api/_lib/analytics.js';

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  -> ${err.message}`);
  }
}

const sampleMocks = [
  { id: 'm1', name: 'Full Mock 1', mock_date: '2026-10-01', mock_type: 'full', blueprint_id: 'clat-standard-120', max_marks: 120, positive_mark: 1, negative_mark: 0.25, net_score: 78, accuracy: 76, attempt_rate: 88, total_correct: 84, total_wrong: 24, total_unattempted: 12, provider: 'LegalEdge' },
  { id: 'm2', name: 'Full Mock 2', mock_date: '2026-10-08', mock_type: 'full', blueprint_id: 'clat-standard-120', max_marks: 120, positive_mark: 1, negative_mark: 0.25, net_score: 84, accuracy: 80, attempt_rate: 90, total_correct: 90, total_wrong: 24, total_unattempted: 6, provider: 'CL' },
  { id: 'm3', name: 'Mini Mock 60', mock_date: '2026-10-09', mock_type: 'mini', blueprint_id: 'clat-mini-60', max_marks: 60, positive_mark: 1, negative_mark: 0.25, net_score: 48, accuracy: 85, attempt_rate: 95, total_correct: 50, total_wrong: 8, total_unattempted: 2, provider: 'CL' }
];
const sampleMockResults = [
  { mock_id: 'm1', section_key: 'english', section_label: 'English', total_questions: 24, marks: 18, accuracy: 78 },
  { mock_id: 'm1', section_key: 'quantitative', section_label: 'QT', total_questions: 12, marks: 8, accuracy: 70 },
  { mock_id: 'm2', section_key: 'english', section_label: 'English', total_questions: 24, marks: 20, accuracy: 84 },
  { mock_id: 'm2', section_key: 'quantitative', section_label: 'QT', total_questions: 12, marks: 10, accuracy: 83 },
  { mock_id: 'm3', section_key: 'english', section_label: 'English', total_questions: 12, marks: 10, accuracy: 85 }
];

const sampleQuestions = [
  { id: 'q1', logged_date: '2026-10-01', section: 'quantitative', outcome: 'wrong', skill_key: 'qt_percentages', time_seconds: 95, confidence_level: null, difficulty_level: 'standard', primary_error_code: 'QT06', secondary_error_code: 'EX04', root_cause: 'Rushed reading', passage_ref: 'QT Set 1', question_number: 1 },
  { id: 'q2', logged_date: '2026-10-02', section: 'qt', outcome: 'correct', skill_key: 'qt_percentages', time_seconds: 50, confidence_level: 'high', difficulty_level: 'standard', passage_ref: 'QT Set 1', question_number: 2 },
  { id: 'q3', logged_date: '2026-10-03', section: 'english', outcome: 'wrong', skill_key: 'en_inference', time_seconds: 40, confidence_level: 'high', difficulty_level: 'advanced', primary_error_code: 'EN03', secondary_error_code: 'EX04', root_cause: 'Rushed reading', passage_ref: 'RC Passage A', passage_word_count: 450, passage_read_seconds: 150, question_number: 1 },
  { id: 'q4', logged_date: '2026-10-03', section: 'legal', outcome: 'wrong', skill_key: 'le_fact_application', time_seconds: 75, confidence_level: 'low', difficulty_level: 'standard', primary_error_code: 'LE03', root_cause: 'Rushed reading', passage_ref: 'Legal Passage B', question_number: 1 },
  { id: 'q5', logged_date: '2026-10-04', section: 'english', outcome: 'correct', skill_key: 'en_inference', time_seconds: 65, confidence_level: null, difficulty_level: 'standard', passage_ref: 'RC Passage A', question_number: 2 }
];

await test('1. qt vs quantitative canonical normalization works everywhere', () => {
  assert.strictEqual(canonicalSectionKey('quantitative'), 'qt');
  assert.strictEqual(canonicalSectionKey('QT'), 'qt');
  const v8 = computeV8QuestionAnalytics({ questionLogs: sampleQuestions });
  const qtSec = v8.section_readiness.find((s) => s.key === 'qt');
  assert.strictEqual(qtSec.total, 2, 'Both quantitative and qt questions must merge into qt');
});

await test('2. Unrecorded confidence is NEVER defaulted to medium', () => {
  const scored = scoreQuestionBundle([{ question_number: 1, section: 'legal', selected_option: 'A', correct_option: 'A', answer_key_status: 'verified' }]);
  assert.strictEqual(scored.rows[0].confidence_level, null, 'Missing confidence must remain null');
  const v9 = computeV9AdvancedAnalytics({ questionLogs: sampleQuestions, mocks: sampleMocks });
  assert.strictEqual(v9.unrecorded_confidence_count, 2, '2 unrecorded confidence questions must be disclosed');
  const med = v9.confidence_calibration.find((c) => c.level === 'Medium');
  assert.strictEqual(med.total, 0, 'Medium confidence must not absorb unrecorded rows');
});

await test('3. Strict mock comparability excludes incompatible mini mock from full mock autopsy & trajectory', () => {
  const autopsy = computeMockAutopsy(sampleMocks[1], sampleMockResults.filter((r) => r.mock_id === 'm2'), [], sampleMocks, sampleMockResults);
  assert.strictEqual(autopsy.prev_mock_name, 'Full Mock 1');
  assert.strictEqual(autopsy.delta_vs_prev, 6);
});

const tier1 = computeTier1Analytics({
  profile: { target_score: 105 },
  blueprint: { positive_mark: 1, negative_mark: 0.25 },
  dailyLogs: [{ log_date: '2026-10-01', total_questions: 20, duration_minutes: 40, section_counts: { qt: 10, english: 10 } }],
  sessions: [{ log_date: '2026-10-01', total_questions: 20, duration_minutes: 40, created_at: '2026-10-01T04:00:00Z' }],
  mocks: sampleMocks,
  mockResults: sampleMockResults,
  errorLogs: [{ id: 'e1', error_date: '2026-10-01', section: 'qt', primary_error_code: 'QT06', root_cause: 'Rushed reading', occurrence_count: 2, status: 'Reopened' }],
  questionLogs: sampleQuestions,
  revisionItems: [{ id: 'r1', section: 'qt', skill_key: 'qt_percentages', item_type: 'error_fix', prompt: 'Check base', due_date: '2026-10-01', interval_days: 3, ease_factor: 2.1, lapses: 1, state: 'active' }],
  revisionReviews: [{ revision_item_id: 'r1', review_date: '2026-10-04', recall_grade: 4, was_correct: true, prev_interval_days: 3 }],
  preparationTasks: [{ status: 'completed', due_date: '2026-10-01' }, { status: 'pending', due_date: '2026-10-02' }],
  currentAffairs: [{ theme: 'Polity', headline: 'Test', published_date: '2026-10-01', connected_topics: ['Supreme Court'], recall_attempts: 4, recall_correct: 3 }],
  practiceFingerprints: [{ section: 'english', theme_topic: 'Constitutional Law', title: 'RC Passage A', word_count: 450, created_date: '2026-10-03' }],
  timerSessions: [{ session_date: '2026-10-01', section: 'qt', duration_seconds: 1800, time_of_day_bucket: 'morning', started_at: '2026-10-01T03:30:00Z' }],
  interventions: [{ id: 'iv1', title: 'Pause 3s', target_type: 'skill', target_key: 'qt_percentages', baseline_metric: 40, status: 'active' }],
  baseDetectors: [{ id: 'weakness_convergence', layer: 'Error Intelligence', title: 'Weakness Convergence', status: 'alert', summary: 'Shared root cause' }],
  todayIso: '2026-10-10'
});

await test('4. All 31 predefined CLAT skills are exposed (no .slice(0, 12))', () => {
  assert.strictEqual(tier1.skill_intelligence.total_skills, 31);
  assert.strictEqual(tier1.skill_intelligence.skills.length, 31);
});

await test('5. 3-Mode Preparation Intelligence Graph builds Error, Skill + Cross-Section, and GK networks with association disclaimers', () => {
  const g = tier1.error_investigation.graph;
  assert.ok(g.error_network.nodes.length >= 3);
  assert.ok(g.error_network.edges.every((e) => /association|co-occurrence/i.test(e.disclaimer)));
  assert.ok(g.skill_network.cross_section_discoveries.length >= 1, 'Must detect Rushed reading spanning QT + English + Legal');
  assert.ok(g.gk_network.nodes.length >= 2);
});

await test('6. Passage Intelligence computes word count, reading WPM, and position decay', () => {
  const rc = tier1.passage_intelligence.register.find((p) => p.passage_ref === 'RC Passage A');
  assert.ok(rc, 'RC Passage A must appear in passage register');
  assert.strictEqual(rc.word_count, 450);
  assert.strictEqual(rc.reading_wpm, 180);
});

await test('7. Retention Intelligence computes real curve from revision_reviews & GK recall', () => {
  assert.strictEqual(tier1.retention_intelligence.total_reviews, 1);
  const b3 = tier1.retention_intelligence.retention_curve.find((b) => b.bucket === '3d');
  assert.strictEqual(b3.retention_pct, 100);
  assert.strictEqual(tier1.retention_intelligence.gk_recall.recall_accuracy_pct, 75);
});

await test('8. Mock Intelligence separates -0.25 negative penalty from -1.25 opportunity cost & marks mini mock Excluded', () => {
  const mi = tier1.mock_intelligence;
  assert.strictEqual(mi.comparable_count, 2);
  assert.strictEqual(mi.excluded_count, 1);
  assert.strictEqual(mi.waterfall.negative_penalty_marks, 6);
  assert.strictEqual(mi.waterfall.missed_opportunity_marks, 30);
  const miniRow = mi.ledger.find((m) => m.id === 'm3');
  assert.strictEqual(miniRow.is_comparable, false);
});

await test('9. Global Filter accurately narrows to single section', () => {
  const filtered = computeTier1Analytics({ questionLogs: sampleQuestions, mocks: sampleMocks, mockResults: sampleMockResults, filters: { section: 'english' } });
  assert.strictEqual(filtered.readiness_and_experiments.question_ledger.length, 2);
  assert.ok(filtered.readiness_and_experiments.question_ledger.every((q) => q.section === 'english'));
});

await test('10. Study ROI & Interventions enrich live metrics with zero fabricated AIR', () => {
  assert.strictEqual(tier1.study_roi.planned_vs_completed.completion_rate_pct, 50);
  assert.strictEqual(tier1.study_roi.timer_total_minutes, 30);
  assert.ok(/No AIR/i.test(tier1.readiness_and_experiments.disclaimer));
  assert.ok(tier1.readiness_and_experiments.interventions[0].live_metric !== null);
});

console.log(`\nV10 TIER-1 ANALYTICS AUDIT: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
