// ArixCLAT V10.1 — 12 Real Data-Integrity & Analytical-Validity Tests
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeTier1Analytics } from '../api/_lib/analytics_v10.js';
import { SKILL_TAXONOMY } from '../api/_lib/skills.js';
import { scoreQuestionBundle } from '../api/_lib/v9engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL: ${name}\n    ${err.message}`);
    failed++;
  }
}

console.log('\n=== ArixCLAT V10.3 CSV/JSON Import, Live Preview & Per-Mock Analysis Audit (19 Tests) ===');

// TEST 1: Default Root Cause & Cross-Section Discovery Guard (P0-A)
await runTest('1. Default root_cause is "Not sure" & never fabricates cross-section discoveries', () => {
  const dpSrc = fs.readFileSync(path.join(ROOT, 'public/js/views/dailyPulse.js'), 'utf8');
  assert.ok(!dpSrc.includes("root_cause: rootCauses[0] || 'Rushed reading'"), 'dailyPulse.js must NOT default root_cause to Rushed reading');
  assert.ok(dpSrc.includes("root_cause: 'Not sure'"), 'dailyPulse.js must default root_cause to Not sure');

  const qLogs = [];
  for (let i = 1; i <= 15; i++) {
    const sec = i <= 5 ? 'english' : i <= 10 ? 'legal' : 'logical';
    const sk = sec === 'english' ? 'rc_main_idea' : sec === 'legal' ? 'lr_principle_app' : 'cr_assumption';
    qLogs.push({
      id: `q-unclass-${i}`,
      logged_date: '2026-04-10',
      section: sec,
      skill_key: sk,
      outcome: 'wrong',
      primary_error_code: sec === 'english' ? 'RC01' : sec === 'legal' ? 'LR01' : 'CR01',
      root_cause: 'Not sure',
      answer_key_status: 'verified'
    });
  }
  const out = computeTier1Analytics({ questionLogs: qLogs, todayIso: '2026-04-15' });
  assert.equal(out.error_investigation.unclassified_root_cause_count, 15, 'Should count 15 unclassified root causes');
  assert.equal(out.error_investigation.confirmed_root_cause_count, 0, 'Should count 0 confirmed root causes');
  assert.equal(out.error_investigation.graph.skill_network.cross_section_discoveries.length, 0, 'Unclassified Not sure must NEVER create cross-section discoveries');
  const notSureNode = out.error_investigation.graph.error_network.nodes.find((n) => /not sure/i.test(n.label));
  assert.equal(notSureNode, undefined, 'Not sure must NEVER appear as a root-cause node in the error network');
});

// TEST 2: Strict Verified Keys Only + 3-Tier Evidence Classification (P0-B)
await runTest('2. Strict Verified Keys Only excludes null/self-reported & pending rows (3-tier)', () => {
  const qLogs = [
    { id: 'q1', logged_date: '2026-04-10', section: 'english', skill_key: 'rc_main_idea', outcome: 'correct', answer_key_status: 'verified' },
    { id: 'q2', logged_date: '2026-04-10', section: 'english', skill_key: 'rc_main_idea', outcome: 'wrong', answer_key_status: null },
    { id: 'q3', logged_date: '2026-04-10', section: 'english', skill_key: 'rc_main_idea', outcome: 'pending', answer_key_status: 'pending' }
  ];
  const unfiltered = computeTier1Analytics({ questionLogs: qLogs, todayIso: '2026-04-15' });
  const ei = unfiltered.readiness_and_experiments.evidence_integrity;
  assert.equal(ei.verified_key_questions, 1, 'Must count 1 verified_key question');
  assert.equal(ei.self_reported_questions, 1, 'Must count 1 self_reported (null status) question');
  assert.equal(ei.unverified_pending_questions, 1, 'Must count 1 unverified_pending question');

  const strict = computeTier1Analytics({ questionLogs: qLogs, filters: { verified_only: true }, todayIso: '2026-04-15' });
  assert.equal(strict.readiness_and_experiments.question_ledger.length, 1, 'Strict verified_only must return ONLY 1 verified-key row');
  assert.equal(strict.readiness_and_experiments.question_ledger[0].id, 'q1', 'Only verified row q1 may pass strict verified_only');
});

// TEST 3: Honest Difficulty Normalization & Zero Fake Medium Confidence (P0-C)
await runTest('3. Difficulty normalized (hard->advanced, medium->standard) & missing confidence stays unrecorded', () => {
  const plSrc = fs.readFileSync(path.join(ROOT, 'public/js/views/practiceLab.js'), 'utf8');
  assert.ok(!plSrc.includes("confidence: 'medium'"), 'practiceLab.js must NEVER default confidence to medium');
  assert.ok(!plSrc.includes("confidence || 'medium'"), 'practiceLab.js must NEVER fallback confidence to medium');

  const qLogs = [
    { id: 'q1', logged_date: '2026-04-10', section: 'legal', outcome: 'correct', difficulty_level: 'hard', confidence_level: null },
    { id: 'q2', logged_date: '2026-04-10', section: 'legal', outcome: 'wrong', difficulty_level: 'medium', confidence_level: 'high' },
    { id: 'q3', logged_date: '2026-04-10', section: 'legal', outcome: 'correct', difficulty_level: null, confidence_level: null }
  ];
  const out = computeTier1Analytics({ questionLogs: qLogs, todayIso: '2026-04-15' });
  const adv = out.exam_execution.difficulty_vs_accuracy.find((d) => d.level === 'advanced');
  const std = out.exam_execution.difficulty_vs_accuracy.find((d) => d.level === 'standard');
  const unr = out.exam_execution.difficulty_vs_accuracy.find((d) => d.level === 'unrecorded');
  assert.equal(adv.attempts, 1, 'hard must map to advanced');
  assert.equal(std.attempts, 1, 'medium must map to standard');
  assert.equal(unr.attempts, 1, 'null difficulty must stay unrecorded');

  const medConf = out.exam_execution.observed_confidence_matrix.find((c) => c.level === 'Medium');
  assert.equal(medConf.attempts, 0, 'Missing confidence must NEVER inflate Medium confidence');
  assert.equal(out.exam_execution.unrecorded_confidence_count, 2, '2 missing confidence rows must be counted as unrecorded');
});

// TEST 4: 100% Consistent Global Filter Scope Across Every Panel (P0-D)
await runTest('4. Global filters consistently recompute command_overview, heatmap, detectors, and dimensions', () => {
  const dailyLogs = [
    { log_date: '2026-03-01', total_questions: 50, section_counts: { english: 50 }, study_minutes: 90 },
    { log_date: '2026-04-12', total_questions: 20, section_counts: { legal: 20 }, study_minutes: 40 }
  ];
  const qLogs = [
    { id: 'q-old', logged_date: '2026-03-01', section: 'english', outcome: 'correct', time_seconds: 50 },
    { id: 'q-new', logged_date: '2026-04-12', section: 'legal', outcome: 'wrong', time_seconds: 80, primary_error_code: 'LR01' }
  ];
  const out = computeTier1Analytics({
    dailyLogs,
    questionLogs: qLogs,
    filters: { date_from: '2026-04-01', section: 'legal' },
    todayIso: '2026-04-15'
  });
  assert.equal(out.command_overview.question_analytics.totals.logged_questions, 1, 'Filtered question_analytics must have 1 question');
  assert.equal(out.command_overview.question_analytics.totals.wrong, 1, 'Filtered question_analytics must reflect only legal wrong Q');
  assert.equal(out.command_overview.filtered_daily_logs.length, 1, 'filtered_daily_logs must only include post-Apr-1 logs');
  assert.ok(out.active_scope_summary.includes('LEGAL'), 'active_scope_summary must disclose active section filter');
  assert.ok(out.active_scope_summary.includes('n=1 Qs'), 'active_scope_summary must disclose filtered question count');
});

// TEST 5: Topic Filter & Dataset Coverage Disclosure (P0-D / P0-E)
await runTest('5. Topic filter isolates matching topic & dataset_coverage discloses load counts and date span', () => {
  const qLogs = [
    { id: 't1', logged_date: '2026-04-05', section: 'legal', topic_key: 'Constitutional Law', outcome: 'correct' },
    { id: 't2', logged_date: '2026-04-12', section: 'legal', topic_key: 'Contract Law', outcome: 'wrong' }
  ];
  const out = computeTier1Analytics({
    questionLogs: qLogs,
    datasetCoverage: { question_logs_loaded: 2, question_logs_truncated: false, daily_logs_loaded: 0, mocks_loaded: 0, revision_reviews_loaded: 0 },
    filters: { topic_key: 'Constitutional Law' },
    todayIso: '2026-04-15'
  });
  assert.equal(out.readiness_and_experiments.question_ledger.length, 1);
  assert.equal(out.readiness_and_experiments.question_ledger[0].topic_key, 'Constitutional Law');
  assert.equal(out.dataset_coverage.question_logs_loaded, 2);
  assert.equal(out.dataset_coverage.question_logs_truncated, false);
  assert.equal(out.dataset_coverage.filtered_questions_n, 1);
  assert.ok(out.filter_options.topics.includes('Constitutional Law'));
});

// TEST 6: Actual Elapsed-Day Retention Curve + True Post-Revision Error Recurrence (P1-F)
await runTest('6. Actual elapsed-day retention curve from timestamps + true post-revision error recurrence', () => {
  const revItems = [
    { id: 'rev1', item_type: 'error_fix', section: 'legal', skill_key: 'lr_principle_app', prompt: 'Strict liability rule', due_date: '2026-04-20', interval_days: 7, ease_factor: 2.5, lapses: 0 }
  ];
  const revReviews = [
    { id: 'rr1', revision_item_id: 'rev1', review_date: '2026-04-01', created_at: '2026-04-01T10:00:00Z', quality: 4, prev_interval_days: 1 },
    { id: 'rr2', revision_item_id: 'rev1', review_date: '2026-04-04', created_at: '2026-04-04T10:00:00Z', quality: 5, prev_interval_days: 99 }, // actual elapsed = 3d (not 99d!)
    { id: 'rr3', revision_item_id: 'rev1', review_date: '2026-04-18', created_at: '2026-04-18T10:00:00Z', quality: 1, prev_interval_days: 1 }   // actual elapsed = 14d (not 1d!)
  ];
  const qLogs = [
    { id: 'q-after', logged_date: '2026-04-10', section: 'legal', skill_key: 'lr_principle_app', outcome: 'wrong', primary_error_code: 'LR01' }
  ];
  const out = computeTier1Analytics({ revisionItems: revItems, revisionReviews: revReviews, questionLogs: qLogs, todayIso: '2026-04-19' });
  const ret = out.retention_intelligence;
  assert.equal(ret.elapsed_basis.actual_timestamps_n, 2, 'Two chronological reviews must use actual elapsed timestamps');
  const b3 = ret.retention_curve.find((b) => b.bucket === '3d');
  const b14 = ret.retention_curve.find((b) => b.bucket === '14d');
  assert.equal(b3.reviews, 1, '3-day actual elapsed review must land in 3d bucket');
  assert.equal(b3.retention_pct, 100, 'Quality 5 review is retained (100%)');
  assert.equal(b14.reviews, 1, '14-day actual elapsed review must land in 14d bucket');
  assert.equal(b14.retention_pct, 0, 'Quality 1 review is forgotten (0%)');
  assert.equal(ret.same_skill_post_revision_occurrence_pct, 33.3, '1 unique subsequent wrong question must NOT be double-counted across multiple reviews (1/3 = 33.3%)');
});

// TEST 7: True ISO Weekly Buckets (YYYY-Www) + Deduplicated Study ROI (P1-G)
await runTest('7. ISO weekly buckets (YYYY-Www) & deduplicated study minutes + session_id linkage', () => {
  const dailyLogs = [
    { log_date: '2026-04-06', total_questions: 30, study_minutes: 60 }, // ISO W15
    { log_date: '2026-04-13', total_questions: 25, study_minutes: 45 }  // ISO W16
  ];
  const sessions = [
    { id: 'sess-1', log_date: '2026-04-06', duration_minutes: 60, created_at: '2026-04-06T08:00:00Z' }
  ];
  const timerSessions = [
    { id: 'tm-1', started_at: '2026-04-06T08:00:00Z', duration_seconds: 3600 } // same 60m day -> deduped max(60, 60) = 60, NOT 120!
  ];
  const qLogs = [
    { id: 'ql-1', session_id: 'sess-1', logged_date: '2026-04-06', section: 'english', outcome: 'correct' },
    { id: 'ql-2', session_id: null, logged_date: '2026-04-13', section: 'english', outcome: 'wrong' }
  ];
  const out = computeTier1Analytics({ dailyLogs, sessions, timerSessions, questionLogs: qLogs, todayIso: '2026-04-15' });
  const roi = out.study_roi;
  assert.equal(roi.weekly_series.length, 2, 'Should produce 2 distinct ISO week buckets');
  assert.ok(/^\d{4}-W\d{2}$/.test(roi.weekly_series[0].week), `Expected YYYY-Www format, got ${roi.weekly_series[0].week}`);
  assert.equal(roi.deduped_study_minutes, 60, 'Overlapping 60m session + 60m timer on same day must dedupe to 60m, not 120m');
  assert.equal(roi.session_linked_questions, 1, 'Should accurately count 1 session_id-linked question');
});

// TEST 8: Strict passage_ref Grouping (Never Fallback to source_name) (P1-H)
await runTest('8. Strict passage_ref grouping excludes unlinked source_name rows & discloses count', () => {
  const qLogs = [
    { id: 'p1q1', logged_date: '2026-04-10', section: 'english', source_name: 'Practice Lab', passage_ref: 'passage:p-alpha', passage_word_count: 455, passage_read_seconds: 120, question_number: 1, outcome: 'correct' },
    { id: 'p1q2', logged_date: '2026-04-10', section: 'english', source_name: 'Practice Lab', passage_ref: 'passage:p-alpha', passage_word_count: 455, passage_read_seconds: 120, question_number: 2, outcome: 'wrong', primary_error_code: 'RC04' },
    { id: 'u1', logged_date: '2026-04-10', section: 'english', source_name: 'Generic Book', passage_ref: null, question_number: 1, outcome: 'correct' },
    { id: 'u2', logged_date: '2026-04-10', section: 'english', source_name: 'Generic Book', passage_ref: '', question_number: 2, outcome: 'wrong' }
  ];
  const out = computeTier1Analytics({ questionLogs: qLogs, todayIso: '2026-04-15' });
  const pi = out.passage_intelligence;
  assert.equal(pi.register.length, 1, 'Only explicit passage_ref rows may create passage register entries');
  assert.equal(pi.register[0].passage_ref, 'passage:p-alpha');
  assert.equal(pi.unlinked_passage_questions, 2, '2 unlinked questions must be disclosed separately');
});

// TEST 9: Un-Truncated 31-Skill Graph + Clickable Edge Evidence + Enhanced GK Graph (P1-I)
await runTest('9. All 31 skills in graph (no 22-node cap), edges carry evidence_records, & GK graph links themes->events->topics', () => {
  const qLogs = [
    { id: 'e1', logged_date: '2026-04-10', section: 'english', skill_key: 'rc_main_idea', outcome: 'wrong', primary_error_code: 'RC01', root_cause: 'Misread scope' },
    { id: 'e2', logged_date: '2026-04-10', section: 'legal', skill_key: 'lr_principle_app', outcome: 'wrong', primary_error_code: 'LR01', root_cause: 'Misread scope' },
    { id: 'g1', logged_date: '2026-04-10', section: 'gk', skill_key: 'gk_static_link', topic_key: 'Uniform Civil Code', outcome: 'wrong', primary_error_code: 'GK01' }
  ];
  const currentAffairs = [
    { id: 'ca1', theme: 'Polity & Constitution', title: 'UCC Constitutional Debate', connected_topics: ['Uniform Civil Code', 'Article 44'] }
  ];
  const out = computeTier1Analytics({ questionLogs: qLogs, currentAffairs, todayIso: '2026-04-15' });
  const g = out.error_investigation.graph;
  assert.equal(g.skill_network.nodes.length, SKILL_TAXONOMY.length, `Skill network must contain all ${SKILL_TAXONOMY.length} skills`);
  assert.ok(g.skill_network.edges.length >= 1, 'Confirmed cross-section root cause must create skill network edge');
  assert.ok(Array.isArray(g.skill_network.edges[0].evidence_records) && g.skill_network.edges[0].evidence_records.length > 0, 'Edges must include evidence_records for click inspection');
  assert.ok(g.gk_network.nodes.some((n) => n.kind === 'gk_theme'), 'GK network must include theme nodes');
  assert.ok(g.gk_network.nodes.some((n) => n.kind === 'gk_event'), 'GK network must include event nodes');
  assert.ok(g.gk_network.nodes.some((n) => n.kind === 'gk_topic'), 'GK network must include connected topic nodes');
});

// TEST 10: Mathematically Exact Mock Score Bridge & Per-Mock Marking Schemes (P1-J)
await runTest('10. Exact algebraic Score Bridge (Gross - Neg = Net) with per-mock marking schemes & separate counterfactuals', () => {
  const mocks = [
    { id: 'm1', name: 'Full Mock 1', mock_date: '2026-04-01', mock_type: 'full', max_marks: 120, total_questions: 120, total_correct: 80, total_wrong: 20, total_skipped: 20, net_score: 75, positive_mark: 1, negative_mark: 0.25, sections: [{ section: 'english', correct: 20, wrong: 4, skipped: 0 }] },
    { id: 'm2', name: 'Full Mock 2', mock_date: '2026-04-08', mock_type: 'full', max_marks: 120, total_questions: 120, total_correct: 90, total_wrong: 12, total_skipped: 18, net_score: 87, positive_mark: 1, negative_mark: 0.25, sections: [{ section: 'english', correct: 22, wrong: 2, skipped: 0 }] },
    { id: 'm3', name: 'Sectional English', mock_date: '2026-04-10', mock_type: 'sectional', max_marks: 24, total_questions: 24, total_correct: 20, total_wrong: 4, total_skipped: 0, net_score: 19, positive_mark: 1, negative_mark: 0.25, sections: [{ section: 'english', correct: 20, wrong: 4, skipped: 0 }] }
  ];
  const out = computeTier1Analytics({ mocks, todayIso: '2026-04-15' });
  const mi = out.mock_intelligence;
  assert.equal(mi.comparable_count, 2, 'Must isolate 2 comparable full mocks');
  assert.equal(mi.excluded_count, 1, 'Must exclude 1 sectional mock');
  const sb = mi.score_bridge;
  // Avg gross = (80+90)/2 = 85; Avg neg = (5+3)/2 = 4; Net = 85 - 4 = 81
  assert.equal(sb.gross_correct_marks, 85);
  assert.equal(sb.negative_penalty_marks, 4);
  assert.equal(sb.net_score, 81);
  assert.equal(Number((sb.gross_correct_marks - sb.negative_penalty_marks).toFixed(2)), sb.net_score, 'Gross - Neg MUST equal Net Score');
  // Counterfactuals separate: avg wrong = 16 -> wrong_to_correct = 16 * 1.25 = 20; avg skipped = 19 -> skipped_potential = 19
  assert.equal(sb.wrong_to_correct_potential, 20);
  assert.equal(sb.skipped_question_potential, 19);
});

// TEST 11: High-Value Additions (Lifecycle, Attempt/Skipping, Delayed Transfer, Longitudinal Skill Chart)
await runTest('11. Error Lifecycle, Attempt/Skipping Intel, Delayed Learning-Transfer & Skill Longitudinal Progression', () => {
  const errorLogs = [
    { id: 'err1', error_code: 'RC01', status: 'Resolved', error_date: '2026-04-01', resolved_at: '2026-04-06T00:00:00Z' },
    { id: 'err2', error_code: 'LR01', status: 'Reopened', error_date: '2026-04-05' },
    { id: 'err3', error_code: 'CR01', status: 'New', error_date: '2026-04-10' }
  ];
  const qLogs = [
    { id: 'tr1', logged_date: '2026-04-02', section: 'english', skill_key: 'en_inference', mock_id: null, outcome: 'correct', confidence_level: 'high', time_seconds: 40 },
    { id: 'tr2', logged_date: '2026-04-03', section: 'english', skill_key: 'en_inference', mock_id: null, outcome: 'correct', confidence_level: 'high', time_seconds: 42 },
    { id: 'tr2b', logged_date: '2026-04-04', section: 'english', skill_key: 'en_inference', mock_id: null, outcome: 'correct', confidence_level: 'high', time_seconds: 38 },
    { id: 'tr3', logged_date: '2026-04-10', section: 'english', skill_key: 'en_inference', mock_id: 'm1', outcome: 'wrong', confidence_level: 'high', time_seconds: 95 },
    { id: 'tr3b', logged_date: '2026-04-11', section: 'english', skill_key: 'en_inference', mock_id: 'm2', outcome: 'wrong', confidence_level: 'low', time_seconds: 85 },
    { id: 'tr4', logged_date: '2026-04-10', section: 'english', skill_key: 'en_inference', mock_id: 'm1', outcome: 'skipped', confidence_level: null, time_seconds: 25 }
  ];
  const out = computeTier1Analytics({ errorLogs, questionLogs: qLogs, todayIso: '2026-04-15' });
  assert.equal(out.error_investigation.lifecycle.resolved_count, 1);
  assert.equal(out.error_investigation.lifecycle.reopened_count, 1);
  assert.equal(out.error_investigation.lifecycle.avg_days_to_resolve, 5);
  assert.equal(out.exam_execution.attempt_skipping_intelligence.high_conf_blindspots, 1);
  assert.equal(out.exam_execution.attempt_skipping_intelligence.skipped_total, 1);
  const transfer = out.study_roi.delayed_transfer_skills.find((t) => t.skill_key === 'en_inference');
  assert.ok(transfer, 'Delayed transfer must track practice->subsequent mock on same skill');
  assert.equal(transfer.practice_accuracy_pct, 100);
  assert.equal(transfer.subsequent_mock_accuracy_pct, 0);
  const sk = out.skill_intelligence.skills.find((s) => s.skill_key === 'en_inference');
  assert.ok(Array.isArray(sk.progression_series) && sk.progression_series.length >= 2, 'Skill must include multi-date progression_series');
});

// TEST 12: Zero Fabricated AIR & Byte-for-Byte Untouched api/_lib/groq.js
await runTest('12. Zero fabricated AIR/percentile & api/_lib/groq.js remains byte-for-byte untouched', () => {
  const out = computeTier1Analytics({ todayIso: '2026-04-15' });
  assert.equal(out.readiness_and_experiments.predicted_air, undefined);
  assert.equal(out.readiness_and_experiments.percentile, undefined);
  assert.ok(/No AIR or percentile/i.test(out.readiness_and_experiments.disclaimer));

  const groqBytes = fs.readFileSync(path.join(ROOT, 'api/_lib/groq.js'));
  const sha = crypto.createHash('sha256').update(groqBytes).digest('hex');
  assert.equal(sha, 'b26cefc0634320ff75a62fab404edbd475b3a8270685810d4f6a2eddeb6aa3a5', 'api/_lib/groq.js SHA-256 MUST remain byte-for-byte untouched!');
});


// TEST 13: P0 Runtime Execution — actually execute renderPracticeLab() with DOM stub!
await runTest('13. P0 Runtime stability: renderPracticeLab() executes without TDZ ReferenceError', async () => {
  const noopEl = () => ({
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    dataset: {},
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    scrollIntoView() {}
  });
  globalThis.document = {
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  globalThis.window = { location: { origin: 'http://localhost' } };
  const { renderPracticeLab } = await import('../public/js/views/practiceLab.js');
  const root = noopEl();
  const state = { skill_taxonomy: SKILL_TAXONOMY, profile: { openrouter_key_count: 1 }, analytics: {} };
  const app = { toast() {}, navigate() {}, openModal() {}, refreshState: async () => {} };
  renderPracticeLab(root, state, app);
  assert.ok(root.innerHTML.includes('Practice Lab'), 'renderPracticeLab must render HTML without throwing ReferenceError');
});

// TEST 14: P1-A + P1-B + P1-G — 5-Tier Provenance, No Auto-Verified Promotion, & Full Practice Lab DB Persistence
await runTest('14. 5-tier provenance (ai_generated != verified), no auto-promotion, & Practice Lab DB persistence + daily rollup', async () => {
  const scored = scoreQuestionBundle([
    { question_number: 1, section: 'legal', selected_option: 'A', correct_option: 'A' },
    { question_number: 2, section: 'legal', selected_option: 'B', correct_option: 'A', answer_key_status: 'ai_generated' },
    { question_number: 3, section: 'legal', selected_option: 'C', correct_option: 'C', answer_key_status: 'official_key' }
  ]);
  assert.equal(scored.rows[0].answer_key_status, 'self_reported', 'Missing provenance with correct_option must default to self_reported, NEVER verified');
  assert.equal(scored.rows[1].answer_key_status, 'ai_generated', 'ai_generated provenance must be preserved');
  assert.equal(scored.rows[2].answer_key_status, 'official_key', 'official_key provenance must be preserved');

  const outStrict = computeTier1Analytics({
    questionLogs: [
      { id: 'v1', logged_date: '2026-04-10', section: 'legal', outcome: 'correct', answer_key_status: 'official_key' },
      { id: 'v2', logged_date: '2026-04-10', section: 'legal', outcome: 'correct', answer_key_status: 'ai_generated' },
      { id: 'v3', logged_date: '2026-04-10', section: 'legal', outcome: 'wrong', answer_key_status: 'self_reported' }
    ],
    filters: { verified_only: true },
    todayIso: '2026-04-15'
  });
  assert.equal(outStrict.readiness_and_experiments.question_ledger.length, 1, 'Strict verified_only must exclude ai_generated and self_reported');
  assert.equal(outStrict.readiness_and_experiments.question_ledger[0].id, 'v1');

  const v9rSrc = fs.readFileSync(path.join(ROOT, 'api/_lib/v9routes.js'), 'utf8');
  for (const col of ['topic_key:', 'passage_ref:', 'passage_word_count:', 'passage_read_seconds:', 'response_order:', 'first_selected_option:', 'recomputeDailyLog(todayIso)']) {
    assert.ok(v9rSrc.includes(col), `v9routes.js must persist/call ${col}`);
  }
});

// TEST 15: P1-C Overlap-Aware Study Time Deduplication + P1-F Section-Only Mock Mode
await runTest('15. Overlap-aware timer dedupe (120m+30m non-overlapping = 150m) & Section-Only mock mode (no full-paper leak)', async () => {
  const sessions = [
    { id: 's1', log_date: '2026-04-10', created_at: '2026-04-10T08:00:00Z', duration_minutes: 60 },
    { id: 's2', log_date: '2026-04-10', created_at: '2026-04-10T14:00:00Z', duration_minutes: 60 }
  ];
  const timerSessions = [
    { id: 't1', started_at: '2026-04-10T19:00:00Z', duration_seconds: 1800 } // non-overlapping 30m -> total 150m!
  ];
  const roiOut = computeTier1Analytics({ sessions, timerSessions, todayIso: '2026-04-15' });
  assert.equal(roiOut.study_roi.deduped_study_minutes, 150, 'Two 60m sessions + non-overlapping 30m timer on same day MUST sum to 150m, not 120m');

  const mocks = [
    { id: 'm1', name: 'Full 1', mock_date: '2026-04-01', mock_type: 'full', max_marks: 120, total_questions: 120, total_correct: 92, total_wrong: 8, total_unattempted: 20, net_score: 90, positive_mark: 1, negative_mark: 0.25 },
    { id: 'm2', name: 'Full 2', mock_date: '2026-04-08', mock_type: 'full', max_marks: 120, total_questions: 120, total_correct: 82, total_wrong: 8, total_unattempted: 30, net_score: 80, positive_mark: 1, negative_mark: 0.25 }
  ];
  const mockResults = [
    { mock_id: 'm1', section_key: 'english', correct: 20, wrong: 4, unattempted: 0, marks: 19, max_marks: 24 },
    { mock_id: 'm2', section_key: 'english', correct: 16, wrong: 4, unattempted: 4, marks: 15, max_marks: 24 }
  ];
  const secOut = computeTier1Analytics({ mocks, mockResults, filters: { section: 'english' }, todayIso: '2026-04-15' });
  assert.equal(secOut.mock_intelligence.analysis_mode, 'section_only', 'Section filter must switch mock_intelligence to section_only mode');
  assert.equal(secOut.mock_intelligence.score_bridge.net_score, 17, 'English-only avg net must be (19+15)/2 = 17, NEVER full-paper 85!');
});

// TEST 16: P1-E Chronological Delayed Transfer (Pre-Practice Mocks Excluded) + Section 5 Un-Truncated Ledger & Per-Table Coverage
await runTest('16. Chronological delayed transfer excludes pre-practice mocks & un-truncated ledger + per-table coverage', async () => {
  const qLogs = [
    // Pre-practice mock on Apr 01 (must NOT be counted as post-practice transfer!)
    { id: 'pre1', logged_date: '2026-04-01', section: 'english', skill_key: 'en_inference', mock_id: 'm0', outcome: 'wrong' },
    { id: 'pre2', logged_date: '2026-04-01', section: 'english', skill_key: 'en_inference', mock_id: 'm0', outcome: 'wrong' },
    // Practice window Apr 05-07
    { id: 'pr1', logged_date: '2026-04-05', section: 'english', skill_key: 'en_inference', mock_id: null, outcome: 'correct' },
    { id: 'pr2', logged_date: '2026-04-06', section: 'english', skill_key: 'en_inference', mock_id: null, outcome: 'correct' },
    { id: 'pr3', logged_date: '2026-04-07', section: 'english', skill_key: 'en_inference', mock_id: null, outcome: 'correct' },
    // Subsequent independent mocks AFTER practice (Apr 12-13)
    { id: 'po1', logged_date: '2026-04-12', section: 'english', skill_key: 'en_inference', mock_id: 'm1', outcome: 'correct' },
    { id: 'po2', logged_date: '2026-04-13', section: 'english', skill_key: 'en_inference', mock_id: 'm2', outcome: 'correct' }
  ];
  const out = computeTier1Analytics({ questionLogs: qLogs, todayIso: '2026-04-15' });
  const tr = out.study_roi.delayed_transfer_skills.find((x) => x.skill_key === 'en_inference');
  assert.ok(tr, 'Chronological transfer must be computed for en_inference');
  assert.equal(tr.pre_practice_mock_accuracy_pct, 0, 'Pre-practice mock baseline should be 0%');
  assert.equal(tr.subsequent_mock_accuracy_pct, 100, 'Post-practice independent mocks should be 100% (excluding Apr 01 pre-practice mock)');
  assert.equal(tr.transfer_basis, 'chronological_post_practice');
  assert.ok(out.dataset_coverage.tables && out.dataset_coverage.tables.question_logs, 'dataset_coverage must expose per-table completeness');
  assert.ok(out.methodology_notes && out.methodology_notes.bayesian_mastery, 'methodology_notes must disclose heuristic assumptions');
});


// TEST 17: V10.2.1 Mistake Tracker Edit Button, Notes Display, Under Investigation Lifecycle & Bootstrap Cache Invalidation
await runTest('17. Mistake Tracker Edit modal, inline notes, Under Investigation lifecycle & bootstrap cache invalidation', async () => {
  const { pathToFileURL } = await import('node:url');
  const { renderErrors } = await import(pathToFileURL(path.join(ROOT, 'public/js/views/errors.js')).href);
  let capturedHtml = '';
  const fakeEl = {
    set innerHTML(v) { capturedHtml = String(v); },
    get innerHTML() { return capturedHtml; },
    querySelector: () => null,
    querySelectorAll: () => []
  };
  const fakeState = {
    error_logs: [
      {
        id: 'err-1',
        error_date: '2026-04-12',
        section: 'legal',
        primary_error_code: 'LG_PRINCIPLE_MISREAD',
        secondary_error_code: null,
        root_cause: 'Not sure',
        status: 'Open',
        source_name: 'Mock 4',
        question_ref: 'Q14',
        notes: 'Re-read exception clause before eliminating options.'
      }
    ],
    mocks: [],
    taxonomy: {
      codes: [
        { code: 'LG_PRINCIPLE_MISREAD', label: 'Misread legal principle', section: 'legal' }
      ],
      root_causes: ['Not sure', 'Rushed reading', 'Overthinking'],
      status_flow: ['Open', 'Under Investigation', 'Action Taken', 'Resolved']
    }
  };
  renderErrors(fakeEl, fakeState, {
    openModal: () => {},
    closeModal: () => {},
    refreshState: async () => {},
    toast: () => {}
  });
  assert.ok(capturedHtml.includes('data-edit-err="err-1"'), 'Mistake row must render Edit button with data-edit-err');
  assert.ok(capturedHtml.includes('Re-read exception clause before eliminating options.'), 'Saved corrective note must be displayed inline');

  const idxSrc = fs.readFileSync(path.join(ROOT, 'api/index.js'), 'utf8');
  assert.ok(idxSrc.includes("rootRedis.del(`${ns}arix:cache:bootstrap`)"), 'invalidateAnalyticsCache must delete arix:cache:bootstrap');
  assert.ok(idxSrc.includes('patch.primary_error_code = cleanCode'), 'PATCH /api/errors/:id must persist primary_error_code');
  assert.ok(idxSrc.includes('patch.source_name = cleanSrc'), 'PATCH /api/errors/:id must persist source_name');
  assert.ok(idxSrc.includes('patch.question_ref = cleanText'), 'PATCH /api/errors/:id must persist question_ref');

  const out = computeTier1Analytics({
    errorLogs: [
      { id: 'e1', error_date: '2026-04-10', section: 'legal', primary_error_code: 'LG_PRINCIPLE_MISREAD', root_cause: 'Rushed reading', status: 'Under Investigation', notes: '' }
    ],
    todayIso: '2026-04-15'
  });
  assert.equal(out.error_investigation.lifecycle.diagnosed_count, 1, 'Under Investigation errors must be counted in diagnosed_count');
});


// TEST 18: V10.3 Daily Practice & Mock CSV/JSON Import Parser + Backend Validator/Scorer Compatibility
await runTest('18. CSV/JSON import parser (Daily Practice + Mocks), in-app samples, multi-section validation & direct-outcome mock scoring', async () => {
  const { pathToFileURL } = await import('node:url');
  const imp = await import(pathToFileURL(path.join(ROOT, 'public/js/importParser.js')).href);
  const { validateQuestionItems } = await import(pathToFileURL(path.join(ROOT, 'api/_lib/validator.js')).href);
  const { SKILL_TAXONOMY } = await import(pathToFileURL(path.join(ROOT, 'api/_lib/skills.js')).href);
  const { ERROR_TAXONOMY } = await import(pathToFileURL(path.join(ROOT, 'api/_lib/taxonomy.js')).href);

  const taxObj = { codes: ERROR_TAXONOMY };

  // Daily Practice CSV & JSON samples
  const dpCsv = imp.parseQuestionImport({ text: imp.DAILY_PRACTICE_SAMPLE_CSV, format: 'csv', mode: 'practice', taxonomy: taxObj, skillTaxonomy: SKILL_TAXONOMY });
  assert.equal(dpCsv.errors.length, 0, `Daily Practice CSV sample had errors: ${dpCsv.errors.join('; ')}`);
  assert.equal(dpCsv.rows.length, 6);
  assert.equal(dpCsv.summary.bySection.length, 4, 'Daily Practice CSV sample spans 4 sections');
  assert.equal(dpCsv.summary.mistakesLinked, 3);
  assert.equal(dpCsv.rows[3].primary_error_code, 'LE03');
  assert.equal(dpCsv.rows[3].secondary_error_code, 'LE02');
  assert.equal(dpCsv.rows[3].passage_ref, 'LE-P1');
  assert.equal(dpCsv.rows[3].difficulty_level, 'advanced');

  const dpJson = imp.parseQuestionImport({ text: imp.DAILY_PRACTICE_SAMPLE_JSON, format: 'json', mode: 'practice', taxonomy: taxObj, skillTaxonomy: SKILL_TAXONOMY });
  assert.equal(dpJson.errors.length, 0);
  assert.equal(dpJson.rows.length, 6);

  // Backend validator accepts multi-section imported Daily Practice rows directly
  const valRes = validateQuestionItems(dpJson.rows);
  assert.equal(valRes.valid, true, `validateQuestionItems rejected sample: ${(valRes.errors || []).join('; ')}`);
  assert.equal(valRes.items.length, 6);
  assert.equal(valRes.sectionCounts.qt, 1);

  // Mock CSV & JSON samples
  const mkCsv = imp.parseQuestionImport({ text: imp.MOCK_SAMPLE_CSV, format: 'csv', mode: 'mock', taxonomy: taxObj, skillTaxonomy: SKILL_TAXONOMY });
  assert.equal(mkCsv.errors.length, 0, `Mock CSV sample had errors: ${mkCsv.errors.join('; ')}`);
  assert.equal(mkCsv.rows.length, 6);
  assert.equal(mkCsv.summary.bySection.length, 5, 'Mock CSV sample spans all 5 CLAT sections');
  assert.equal(mkCsv.summary.mistakesLinked, 3);

  const mkJson = imp.parseQuestionImport({ text: imp.MOCK_SAMPLE_JSON, format: 'json', mode: 'mock', taxonomy: taxObj, skillTaxonomy: SKILL_TAXONOMY });
  assert.equal(mkJson.errors.length, 0);
  assert.equal(mkJson.rows.length, 6);

  // scoreQuestionBundle handles both option-based mock rows and direct-outcome rows
  const scoredOpt = scoreQuestionBundle(mkJson.rows, { positive: 1, negative: 0.25 });
  assert.equal(scoredOpt.summary.correct, 2);
  assert.equal(scoredOpt.summary.wrong, 3);
  assert.equal(scoredOpt.summary.skipped, 1);
  assert.equal(scoredOpt.summary.net_score, 1.25);

  const scoredDirect = scoreQuestionBundle([
    { question_number: 1, section: 'legal', outcome: 'correct', skill_key: 'le_rule_extraction', difficulty_level: 'standard', passage_ref: 'LE-P1', confidence_level: 'high' },
    { question_number: 2, section: 'legal', outcome: 'wrong', skill_key: 'le_fact_application', difficulty_level: 'advanced', passage_ref: 'LE-P1', confidence_level: 'high', primary_error_code: 'LE03', secondary_error_code: 'LE02', root_cause: 'Rushed reading' }
  ], { positive: 1, negative: 0.25 });
  assert.equal(scoredDirect.summary.correct, 1);
  assert.equal(scoredDirect.summary.wrong, 1);
  assert.equal(scoredDirect.summary.net_score, 0.75);
  assert.equal(scoredDirect.rows[1].secondary_error_code, 'LE02');
});

// TEST 19: V10.3 Per-Mock Question Analysis + Runtime Render Stability for renderDailyPulse() & renderMocks()
await runTest('19. Per-Mock Question Analysis (skill/difficulty/passage/confidence/errors) & runtime render of DailyPulse + Mocks', async () => {
  const { pathToFileURL } = await import('node:url');
  const imp = await import(pathToFileURL(path.join(ROOT, 'public/js/importParser.js')).href);
  const { renderDailyPulse } = await import(pathToFileURL(path.join(ROOT, 'public/js/views/dailyPulse.js')).href);
  const { renderMocks } = await import(pathToFileURL(path.join(ROOT, 'public/js/views/mocks.js')).href);
  const { SKILL_TAXONOMY } = await import(pathToFileURL(path.join(ROOT, 'api/_lib/skills.js')).href);
  const { ERROR_TAXONOMY } = await import(pathToFileURL(path.join(ROOT, 'api/_lib/taxonomy.js')).href);

  const mkParsed = imp.parseQuestionImport({ text: imp.MOCK_SAMPLE_JSON, format: 'json', mode: 'mock', taxonomy: { codes: ERROR_TAXONOMY }, skillTaxonomy: SKILL_TAXONOMY });
  const analysis = imp.computeMockQuestionAnalysis(mkParsed.rows, SKILL_TAXONOMY, ERROR_TAXONOMY);
  assert.equal(analysis.total_questions, 6);
  assert.equal(analysis.wrong_count, 3);
  assert.equal(analysis.high_conf_wrong, 1, 'Q3 is high-confidence wrong');
  assert.equal(analysis.low_conf_correct, 1, 'Q4 is low-confidence correct');
  assert.ok(analysis.by_skill.length >= 5);
  assert.ok(analysis.by_passage.length >= 4);
  assert.ok(analysis.primary_errors.some((e) => e.code === 'LE03'));
  assert.ok(analysis.secondary_errors.some((e) => e.code === 'LE02'));
  assert.ok(analysis.root_causes.some((r) => r.cause === 'Rushed reading'));

  // Minimal DOM stub for runtime render verification
  const origDoc = globalThis.document;
  globalThis.document = { getElementById: () => null };
  try {
    let dpHtml = '';
    const fakeEl1 = { set innerHTML(v) { dpHtml = String(v); }, get innerHTML() { return dpHtml; }, querySelector: () => null, querySelectorAll: () => [] };
    const sharedState = {
      local_today: '2026-12-26',
      blueprint: { positive_mark: 1, negative_mark: 0.25, duration_minutes: 120, total_questions: 120, sections: [{ key: 'english', label: 'English', questions: 24, enabled: true }] },
      sessions: [],
      question_logs: mkParsed.rows.map((r, i) => ({ ...r, id: `q-${i}`, mock_id: 'm-1', logged_date: '2026-12-26' })),
      mocks: [{ id: 'm-1', name: 'Mock 1', provider: 'LE', mock_date: '2026-12-26', mock_type: 'mini', net_score: 1.25, max_marks: 6, accuracy: 40, attempt_rate: 83.3, negative_marks: 0.75 }],
      analytics: { detectors: [], question_analytics: { totals: { logged_questions: 6, correct: 2, wrong: 3, skipped: 1, accuracy_pct: 40 } } },
      taxonomy: { codes: ERROR_TAXONOMY, root_causes: ['Not sure', 'Rushed reading'], status_flow: ['Open', 'Resolved'] },
      skill_taxonomy: SKILL_TAXONOMY
    };
    const fakeApp = { navigate: () => {}, toast: () => {}, openModal: () => {}, closeModal: () => {}, refreshState: async () => {} };

    renderDailyPulse(fakeEl1, sharedState, fakeApp);
    assert.ok(dpHtml.includes('data-mode="import_file"'), 'Daily Pulse must render Import CSV / JSON mode button');

    let mkHtml = '';
    const fakeEl2 = { set innerHTML(v) { mkHtml = String(v); }, get innerHTML() { return mkHtml; }, querySelector: () => null, querySelectorAll: () => [] };
    renderMocks(fakeEl2, sharedState, fakeApp);
    assert.ok(mkHtml.includes('v9-load-sample-json'), 'Mocks must render Load Sample JSON button');
    assert.ok(mkHtml.includes('mk-imp-live-preview'), 'Mocks must render Live Preview container');
    assert.ok(mkHtml.includes('v9-mock-analysis-body'), 'Mocks must render Per-Mock Question Analysis container');
  } finally {
    if (origDoc === undefined) delete globalThis.document;
    else globalThis.document = origDoc;
  }
});

console.log(`\nResult: ${passed}/${passed + failed} V10.3 evidence-integrity & runtime tests passed.\n`);
if (failed > 0) process.exit(1);
