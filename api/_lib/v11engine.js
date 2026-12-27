// ArixCLAT V11 — Complete Preparation Operating System Engine (Zero External Dependencies, Pure & Deterministic)
// Covers: Preparation Command, CLAT Syllabus Intelligence, Mock Review 2.0, Exam Execution Lab,
// Revision Intelligence 2.0, Analytics Action Centre, CA Coverage Tracker, Meaningful Recognition,
// Personal Performance Portfolio, Data Accuracy Audit, and Configurable Exam Countdown & Phases.

import { SKILL_TAXONOMY, normalizeSectionKey } from './skills.js';
import { ERROR_TAXONOMY, TAXONOMY_MAP } from './taxonomy.js';

export const SYLLABUS_STATUS_FLOW = Object.freeze([
  'Not Started',
  'Learning',
  'Studied',
  'Practiced',
  'Revised',
  'Mock Tested',
  'Retained'
]);

const SYLLABUS_COMPLETION_WEIGHT = Object.freeze({
  'Not Started': 0,
  Learning: 0.2,
  Studied: 0.45,
  Practiced: 0.65,
  Revised: 0.8,
  'Mock Tested': 0.9,
  Retained: 1.0
});

export const TASK_STATUS_FLOW = Object.freeze([
  'not_started',
  'in_progress',
  'completed',
  'partially_completed',
  'skipped'
]);

export const CLAT_SYLLABUS_TOPICS = Object.freeze([
  // English Language (8)
  { key: 'en_rc_main_idea', section: 'english', title: 'Main Idea & Central Theme', skill_keys: ['en_main_idea'] },
  { key: 'en_rc_inference', section: 'english', title: 'Inference & Implied Meaning', skill_keys: ['en_inference'] },
  { key: 'en_rc_tone', section: 'english', title: 'Author Tone, Attitude & Style', skill_keys: ['en_tone'] },
  { key: 'en_rc_vocab', section: 'english', title: 'Contextual Vocabulary & Idioms', skill_keys: ['en_vocab_context'] },
  { key: 'en_rc_structure', section: 'english', title: 'Passage & Paragraph Structure', skill_keys: ['en_arg_structure'] },
  { key: 'en_rc_viewpoints', section: 'english', title: 'Competing Viewpoints & Contrast', skill_keys: ['en_comparison'] },
  { key: 'en_rc_editorial', section: 'english', title: 'Editorial & Opinion Comprehension', skill_keys: ['en_main_idea', 'en_tone'] },
  { key: 'en_rc_legal_literary', section: 'english', title: 'Abstract, Philosophical & Literary Passages', skill_keys: ['en_inference', 'en_arg_structure'] },

  // Legal Reasoning (9)
  { key: 'le_constitutional', section: 'legal', title: 'Constitutional Law & Fundamental Rights', skill_keys: ['le_rule_extraction', 'le_element_id'] },
  { key: 'le_contracts', section: 'legal', title: 'Law of Contracts (Offer, Breach, Void)', skill_keys: ['le_element_id', 'le_fact_application'] },
  { key: 'le_torts', section: 'legal', title: 'Law of Torts (Negligence, Strict Liability, Defamation)', skill_keys: ['le_fact_application', 'le_exception_handling'] },
  { key: 'le_criminal', section: 'legal', title: 'Criminal Law (BNS / Mens Rea / Exceptions)', skill_keys: ['le_exception_handling', 'le_changed_fact'] },
  { key: 'le_family', section: 'legal', title: 'Family Law & Personal Laws', skill_keys: ['le_rule_extraction', 'le_fact_application'] },
  { key: 'le_ipr_cyber', section: 'legal', title: 'IPR, Cyber Law & Data Protection', skill_keys: ['le_rule_extraction', 'le_changed_fact'] },
  { key: 'le_international', section: 'legal', title: 'Public International Law & Treaties', skill_keys: ['le_rule_extraction', 'le_element_id'] },
  { key: 'le_statutory', section: 'legal', title: 'Statutory Interpretation & Provisos', skill_keys: ['le_exception_handling'] },
  { key: 'le_current_legal', section: 'legal', title: 'Current Legal Developments & Landmark SC Judgments', skill_keys: ['le_fact_application', 'le_changed_fact'] },

  // Logical Reasoning (8)
  { key: 'lr_conclusion', section: 'logical', title: 'Main Conclusion & Sub-Conclusion', skill_keys: ['lr_conclusion'] },
  { key: 'lr_assumptions', section: 'logical', title: 'Necessary & Sufficient Assumptions', skill_keys: ['lr_assumption'] },
  { key: 'lr_inferences', section: 'logical', title: 'Deductive & Inductive Inferences', skill_keys: ['lr_inference'] },
  { key: 'lr_strengthen', section: 'logical', title: 'Strengthening Arguments', skill_keys: ['lr_strengthen'] },
  { key: 'lr_weaken', section: 'logical', title: 'Weakening & Counter-Examples', skill_keys: ['lr_weaken'] },
  { key: 'lr_flaws', section: 'logical', title: 'Logical Flaws & Fallacies', skill_keys: ['lr_flaw'] },
  { key: 'lr_evaluate', section: 'logical', title: 'Evaluate, Paradox & Parallel Reasoning', skill_keys: ['lr_evaluate'] },
  { key: 'lr_principle_app', section: 'logical', title: 'Argument Principle & Boldface Roles', skill_keys: ['lr_conclusion', 'lr_evaluate'] },

  // Quantitative Techniques (7)
  { key: 'qt_tables_charts', section: 'qt', title: 'Tables, Bar, Line & Pie Caselets', skill_keys: ['qt_data_extraction'] },
  { key: 'qt_percentages', section: 'qt', title: 'Percentages, Growth & Markup/Discount', skill_keys: ['qt_percentage'] },
  { key: 'qt_ratios', section: 'qt', title: 'Ratios, Proportions & Mixtures', skill_keys: ['qt_ratio'] },
  { key: 'qt_averages', section: 'qt', title: 'Averages & Weighted Means', skill_keys: ['qt_average'] },
  { key: 'qt_profit_interest', section: 'qt', title: 'Profit-Loss, SI/CI & Time-Work-Speed', skill_keys: ['qt_arithmetic'] },
  { key: 'qt_venn_mensuration', section: 'qt', title: 'Venn Diagrams & Mensuration Caselets', skill_keys: ['qt_multi_step'] },
  { key: 'qt_comparison', section: 'qt', title: 'Data Comparison & Estimation Speed', skill_keys: ['qt_comparison'] },

  // Current Affairs & GK (8)
  { key: 'gk_national_polity', section: 'gk', title: 'National Affairs, Polity & Governance', skill_keys: ['gk_event_recall', 'gk_constitutional'] },
  { key: 'gk_international', section: 'gk', title: 'International Relations, Summits & Bodies', skill_keys: ['gk_international', 'gk_event_recall'] },
  { key: 'gk_economy', section: 'gk', title: 'Indian Economy, RBI, Budget & Banking', skill_keys: ['gk_economy'] },
  { key: 'gk_legal_judgments', section: 'gk', title: 'Constitutional Amendments & Key SC Cases', skill_keys: ['gk_constitutional'] },
  { key: 'gk_sci_tech', section: 'gk', title: 'Science, Space, Defence & Environment', skill_keys: ['gk_sci_env'] },
  { key: 'gk_awards_sports', section: 'gk', title: 'Awards, Appointments, Reports & Indices', skill_keys: ['gk_event_recall'] },
  { key: 'gk_static_history', section: 'gk', title: 'Static Linkage: Modern History & Polity', skill_keys: ['gk_static_link'] },
  { key: 'gk_static_geo_econ', section: 'gk', title: 'Static Linkage: Geography & Institutions', skill_keys: ['gk_static_link'] }
]);

function round1(n) {
  return Math.round(Number(n || 0) * 10) / 10;
}

function addDaysIso(iso, delta) {
  const [y, m, d] = String(iso || '2026-01-01').slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + Number(delta || 0)));
  return dt.toISOString().slice(0, 10);
}

function daysBetween(isoA, isoB) {
  if (!isoA || !isoB) return null;
  const a = Date.parse(`${String(isoA).slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${String(isoB).slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

function canonicalSec(raw) {
  const s = normalizeSectionKey(raw || 'general');
  return s === 'quantitative' ? 'qt' : s;
}

export function isVerifiedQuestion(q) {
  if (!q || typeof q !== 'object') return false;
  const status = String(q.answer_key_status || '').toLowerCase().trim();
  if (['official_key', 'human_verified', 'verified'].includes(status)) return true;
  if (q.answer_key_verified === true && !['ai_generated', 'self_reported', 'pending', 'unverified'].includes(status)) {
    return true;
  }
  return false;
}

// === 1. PREPARATION COMMAND SYSTEM ===
export function computePreparationCommand({
  todayIso,
  planTasks = [],
  customBlocks = [],
  taskOverrides = {},
  sessions = [],
  timerSessions = [],
  mocks = [],
  revisionItems = [],
  dailyTargetMinutes = 180
}) {
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysIso(todayIso, i));
  const pastWeekDates = Array.from({ length: 7 }, (_, i) => addDaysIso(todayIso, -6 + i));

  // Normalize all tasks (study_plan_tasks + V11 custom blocks)
  const normalizedTasks = [];
  for (const t of planTasks || []) {
    const ov = (taskOverrides && taskOverrides[String(t.id)]) || {};
    const rawSt = ov.status || t.status;
    const normSt = TASK_STATUS_FLOW.includes(rawSt)
      ? rawSt
      : (rawSt === 'done' ? 'completed' : (rawSt === 'pending' ? 'not_started' : 'not_started'));
    normalizedTasks.push({
      id: t.id,
      source: 'plan_task',
      date: String(t.due_date || t.plan_date || todayIso).slice(0, 10),
      title: t.title || 'Planned Task',
      section: canonicalSec(t.section || 'general'),
      category: t.task_type || 'adaptive_plan',
      planned_minutes: Math.max(5, Number(t.expected_minutes ?? t.estimated_minutes ?? 25)),
      actual_minutes: Number(ov.actual_minutes ?? t.actual_minutes ?? 0),
      status: normSt,
      postpone_count: Number(ov.postpone_count ?? t.postpone_count ?? 0),
      notes: t.reason || t.notes || t.rationale || ''
    });
  }
  for (const b of customBlocks || []) {
    normalizedTasks.push({
      id: b.id,
      source: 'custom_block',
      date: String(b.date || todayIso).slice(0, 10),
      title: b.title || 'Study Block',
      section: canonicalSec(b.section || 'general'),
      category: b.category || 'self_study',
      planned_minutes: Math.max(5, Number(b.planned_minutes || 30)),
      actual_minutes: Number(b.actual_minutes || 0),
      status: TASK_STATUS_FLOW.includes(b.status) ? b.status : 'not_started',
      postpone_count: Number(b.postpone_count || 0),
      notes: b.notes || ''
    });
  }

  // Actual study minutes by date & section from study_sessions
  const actualByDate = {};
  const actualBySection = { english: 0, legal: 0, logical: 0, qt: 0, gk: 0, general: 0 };
  for (const s of sessions || []) {
    const dt = String(s.log_date || '').slice(0, 10);
    const mins = Math.max(0, Number(s.duration_minutes || 0));
    if (dt) actualByDate[dt] = (actualByDate[dt] || 0) + mins;
    if (pastWeekDates.includes(dt)) {
      const counts = s.section_counts && typeof s.section_counts === 'object' ? s.section_counts : {};
      const entries = Object.entries(counts).filter(([, v]) => Number(v) > 0);
      const totalQ = entries.reduce((acc, [, v]) => acc + Number(v), 0);
      if (totalQ > 0) {
        for (const [k, v] of entries) {
          const sec = canonicalSec(k);
          actualBySection[sec] = (actualBySection[sec] || 0) + Math.round((mins * Number(v)) / totalQ);
        }
      } else {
        actualBySection.general += mins;
      }
    }
  }
  // Overlap-aware timer reconciliation: include timer sessions not already linked to a logged study_session
  const loggedSessionIds = new Set((sessions || []).map((s) => String(s.id || '')).filter(Boolean));
  for (const ts of timerSessions || []) {
    const dt = String(ts.started_at || '').slice(0, 10);
    const mins = Math.round(Number(ts.duration_seconds || 0) / 60);
    if (!dt || mins <= 0) continue;
    if (ts.session_id && loggedSessionIds.has(String(ts.session_id))) continue;
    actualByDate[dt] = (actualByDate[dt] || 0) + mins;
    if (pastWeekDates.includes(dt)) {
      const sec = canonicalSec(ts.section || 'general');
      actualBySection[sec] = (actualBySection[sec] || 0) + mins;
    }
  }

  const dueRevByDate = {};
  for (const r of revisionItems || []) {
    if (r.state === 'withdrawn') continue;
    const due = String(r.due_date || todayIso).slice(0, 10);
    const bucket = due < todayIso ? todayIso : due;
    dueRevByDate[bucket] = (dueRevByDate[bucket] || 0) + 1;
  }

  const mocksByDate = {};
  for (const m of mocks || []) {
    const dt = String(m.mock_date || '').slice(0, 10);
    if (dt) {
      if (!mocksByDate[dt]) mocksByDate[dt] = [];
      mocksByDate[dt].push({ id: m.id, name: m.name, mock_type: m.mock_type, net_score: m.net_score });
    }
  }

  const weekCalendar = weekDates.map((date) => {
    const dayTasks = normalizedTasks.filter((t) => t.date === date);
    const plannedMins = dayTasks.reduce((a, t) => a + t.planned_minutes, 0);
    // Never fabricate actual study time from planned_minutes without explicit actual_minutes evidence
    const explicitTaskActualMins = dayTasks
      .filter((t) => t.status === 'completed' || t.status === 'partially_completed')
      .reduce((a, t) => a + (Number(t.actual_minutes) > 0 ? Number(t.actual_minutes) : 0), 0);
    const actualMins = Math.max(actualByDate[date] || 0, explicitTaskActualMins);
    const dObj = new Date(`${date}T00:00:00Z`);
    const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dObj.getUTCDay()];
    return {
      date,
      weekday,
      is_today: date === todayIso,
      planned_minutes: plannedMins,
      actual_minutes: actualMins,
      budget_minutes: dailyTargetMinutes,
      tasks: dayTasks,
      due_revisions: dueRevByDate[date] || 0,
      mocks: mocksByDate[date] || []
    };
  });

  // Overdue unfinished tasks
  const overdueTasks = normalizedTasks.filter(
    (t) => t.date < todayIso && ['not_started', 'in_progress', 'partially_completed'].includes(t.status)
  );

  // Completion history (last 14 days)
  const recent14 = normalizedTasks.filter((t) => {
    const diff = daysBetween(t.date, todayIso);
    return diff !== null && diff >= 0 && diff <= 14;
  });
  const completedCount = recent14.filter((t) => t.status === 'completed').length;
  const partialCount = recent14.filter((t) => t.status === 'partially_completed').length;
  const skippedCount = recent14.filter((t) => t.status === 'skipped').length;
  const plannedTotal14 = recent14.reduce((a, t) => a + t.planned_minutes, 0);
  const actualTotal14 = pastWeekDates.reduce((a, dt) => a + (actualByDate[dt] || 0), 0);

  const repeatedlyPostponed = normalizedTasks
    .filter((t) => t.postpone_count >= 2 && t.status !== 'completed')
    .sort((a, b) => b.postpone_count - a.postpone_count)
    .slice(0, 8);

  const plannedBySection = { english: 0, legal: 0, logical: 0, qt: 0, gk: 0, general: 0 };
  for (const t of normalizedTasks.filter((x) => weekDates.includes(x.date))) {
    plannedBySection[t.section] = (plannedBySection[t.section] || 0) + t.planned_minutes;
  }

  return {
    today_iso: todayIso,
    daily_target_minutes: dailyTargetMinutes,
    week_calendar: weekCalendar,
    overdue_tasks: overdueTasks,
    repeatedly_postponed: repeatedlyPostponed,
    section_allocation: {
      planned_week_minutes: plannedBySection,
      actual_past_7d_minutes: actualBySection
    },
    completion_history: {
      total_recent_tasks: recent14.length,
      completed: completedCount,
      partially_completed: partialCount,
      skipped: skippedCount,
      completion_rate_pct: recent14.length ? Math.round(((completedCount + partialCount * 0.5) / recent14.length) * 100) : null,
      planned_minutes_14d: plannedTotal14,
      actual_minutes_7d: actualTotal14
    }
  };
}

// Smart Reschedule helper: spreads overdue/unfinished tasks (custom + adaptive) across up to 14 days without EVER exceeding dailyBudget
export function computeSmartReschedulePlan(overdueBlocks = [], existingBlocks = [], todayIso, dailyBudget = 180) {
  const loadByDate = {};
  const candidateDates = Array.from({ length: 14 }, (_, i) => addDaysIso(todayIso, i));
  for (const d of candidateDates) loadByDate[d] = 0;
  for (const b of existingBlocks || []) {
    const dt = String(b.date || b.due_date || '').slice(0, 10);
    if (loadByDate[dt] !== undefined && b.status !== 'completed' && b.status !== 'skipped') {
      loadByDate[dt] += Number(b.planned_minutes ?? b.expected_minutes ?? 30);
    }
  }

  const moves = [];
  for (const task of overdueBlocks) {
    const mins = Number(task.planned_minutes ?? task.expected_minutes ?? 30);
    let bestDate = null;
    let bestLoad = Infinity;
    for (const d of candidateDates) {
      if (loadByDate[d] + mins <= dailyBudget && loadByDate[d] < bestLoad) {
        bestLoad = loadByDate[d];
        bestDate = d;
      }
    }
    if (!bestDate) {
      // Strict budget protection: do NOT silently overload any day beyond dailyBudget
      moves.push({
        id: task.id,
        source: task.source || 'custom_block',
        from_date: task.date || task.due_date,
        to_date: null,
        overflow_deferred: true,
        reason: `Cannot fit ${mins}m within ${dailyBudget}m/day budget over next 14 days`,
        postpone_count: Number(task.postpone_count || 0)
      });
      continue;
    }
    loadByDate[bestDate] += mins;
    moves.push({
      id: task.id,
      source: task.source || 'custom_block',
      from_date: task.date || task.due_date,
      to_date: bestDate,
      overflow_deferred: false,
      postpone_count: Number(task.postpone_count || 0) + 1
    });
  }
  return moves;
}

// === 2. COMPLETE CLAT SYLLABUS INTELLIGENCE ===
export function computeSyllabusIntelligence({
  syllabusMap = {},
  questionLogs = [],
  currentAffairs = [],
  todayIso
}) {
  // Aggregate verified vs provisional question performance by skill_key & topic_key
  const verifiedSkillStats = {};
  const provisionalSkillStats = {};
  const mockSkillStats = {};
  for (const q of questionLogs || []) {
    if (!['correct', 'wrong'].includes(q.outcome)) continue;
    const verified = isVerifiedQuestion(q);
    const targetBucket = verified ? verifiedSkillStats : provisionalSkillStats;
    const keys = [q.skill_key, q.topic_key].filter(Boolean);
    for (const k of keys) {
      if (!targetBucket[k]) targetBucket[k] = { total: 0, correct: 0, wrong: 0, dates: new Set() };
      targetBucket[k].total++;
      if (q.outcome === 'correct') targetBucket[k].correct++;
      else targetBucket[k].wrong++;
      if (q.logged_date) targetBucket[k].dates.add(String(q.logged_date).slice(0, 10));

      if (q.mock_id && verified) {
        if (!mockSkillStats[k]) mockSkillStats[k] = { total: 0, correct: 0, wrong: 0, mocks: new Set() };
        mockSkillStats[k].total++;
        if (q.outcome === 'correct') mockSkillStats[k].correct++;
        else mockSkillStats[k].wrong++;
        mockSkillStats[k].mocks.add(String(q.mock_id));
      }
    }
  }

  const topics = CLAT_SYLLABUS_TOPICS.map((t) => {
    const saved = syllabusMap[t.key] || {};
    const status = SYLLABUS_STATUS_FLOW.includes(saved.status) ? saved.status : 'Not Started';
    const completionWeight = SYLLABUS_COMPLETION_WEIGHT[status] ?? 0;

    let attempts = 0;
    let correct = 0;
    let wrong = 0;
    let provAttempts = 0;
    let provCorrect = 0;
    let mockAttempts = 0;
    let mockWrong = 0;
    let mockCorrect = 0;
    const distinctDates = new Set();

    const lookupKeys = new Set([t.key, ...(t.skill_keys || [])]);
    for (const k of lookupKeys) {
      if (verifiedSkillStats[k]) {
        attempts += verifiedSkillStats[k].total;
        correct += verifiedSkillStats[k].correct;
        wrong += verifiedSkillStats[k].wrong;
        for (const dt of verifiedSkillStats[k].dates) distinctDates.add(dt);
      }
      if (provisionalSkillStats[k]) {
        provAttempts += provisionalSkillStats[k].total;
        provCorrect += provisionalSkillStats[k].correct;
      }
      if (mockSkillStats[k]) {
        mockAttempts += mockSkillStats[k].total;
        mockCorrect += mockSkillStats[k].correct;
        mockWrong += mockSkillStats[k].wrong;
      }
    }

    // Demonstrated mastery strictly requires VERIFIED answer-key question evidence (min 3 verified attempts)
    const demonstratedMasteryPct = attempts >= 3 ? Math.round((correct / attempts) * 100) : null;
    const provisionalMasteryPct = provAttempts >= 3 ? Math.round((provCorrect / provAttempts) * 100) : null;
    const mockAccuracyPct = mockAttempts >= 2 ? Math.round((mockCorrect / mockAttempts) * 100) : null;
    const daysSinceRevised = saved.last_revised ? daysBetween(saved.last_revised, todayIso) : null;

    const studiedNeverTested = ['Studied', 'Practiced', 'Revised'].includes(status) && mockAttempts === 0;
    const repeatedlyFailingInMocks = mockAttempts >= 3 && mockWrong >= 2 && (mockAccuracyPct !== null && mockAccuracyPct < 60);
    const testedNotRetained =
      (status === 'Mock Tested' && (daysSinceRevised === null || daysSinceRevised > 21)) ||
      (status === 'Retained' && demonstratedMasteryPct !== null && demonstratedMasteryPct < 65);

    return {
      ...t,
      status,
      completion_pct: Math.round(completionWeight * 100),
      demonstrated_mastery_pct: demonstratedMasteryPct,
      provisional_mastery_pct: provisionalMasteryPct,
      provisional_attempts: provAttempts,
      evidence_attempts: attempts,
      evidence_dates: distinctDates.size,
      mock_attempts: mockAttempts,
      mock_accuracy_pct: mockAccuracyPct,
      last_studied: saved.last_studied || null,
      last_revised: saved.last_revised || null,
      notes: saved.notes || '',
      resource_ref: saved.resource_ref || '',
      flags: {
        studied_never_tested: studiedNeverTested,
        repeatedly_failing_in_mocks: repeatedlyFailingInMocks,
        tested_not_retained: testedNotRetained
      }
    };
  });

  const sections = ['english', 'legal', 'logical', 'qt', 'gk'].map((sec) => {
    const secTopics = topics.filter((t) => t.section === sec);
    const completionPct = secTopics.length
      ? Math.round(secTopics.reduce((a, t) => a + t.completion_pct, 0) / secTopics.length)
      : 0;
    const withMastery = secTopics.filter((t) => t.demonstrated_mastery_pct !== null);
    const masteryPct = withMastery.length
      ? Math.round(withMastery.reduce((a, t) => a + t.demonstrated_mastery_pct, 0) / withMastery.length)
      : null;
    return {
      section: sec,
      topic_count: secTopics.length,
      retained_count: secTopics.filter((t) => t.status === 'Retained').length,
      completion_pct: completionPct,
      demonstrated_mastery_pct: masteryPct,
      evidence_topics: withMastery.length
    };
  });

  const overallCompletionPct = topics.length
    ? Math.round(topics.reduce((a, t) => a + t.completion_pct, 0) / topics.length)
    : 0;
  const allWithMastery = topics.filter((t) => t.demonstrated_mastery_pct !== null);
  const overallMasteryPct = allWithMastery.length
    ? Math.round(allWithMastery.reduce((a, t) => a + t.demonstrated_mastery_pct, 0) / allWithMastery.length)
    : null;

  // CA coverage by month & theme
  const caByMonth = {};
  const caByTheme = {};
  for (const item of currentAffairs || []) {
    const mo = String(item.event_date || item.created_at || todayIso).slice(0, 7);
    caByMonth[mo] = (caByMonth[mo] || 0) + 1;
    const th = item.theme || 'General';
    caByTheme[th] = (caByTheme[th] || 0) + 1;
  }

  return {
    status_flow: SYLLABUS_STATUS_FLOW,
    overall_completion_pct: overallCompletionPct,
    overall_demonstrated_mastery_pct: overallMasteryPct,
    completion_vs_mastery_gap:
      overallMasteryPct !== null ? overallCompletionPct - overallMasteryPct : null,
    honest_disclosure:
      'Syllabus Completion % tracks study stages logged by you; Demonstrated Mastery % is computed strictly from verified answer-key evidence (min 3 verified attempts/topic). Unverified outcomes are labeled separately as provisional.',
    sections,
    topics,
    alerts: {
      repeatedly_failing_in_mocks: topics.filter((t) => t.flags.repeatedly_failing_in_mocks),
      studied_never_tested: topics.filter((t) => t.flags.studied_never_tested),
      tested_not_retained: topics.filter((t) => t.flags.tested_not_retained)
    },
    ca_coverage_snapshot: {
      by_month: Object.entries(caByMonth).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12),
      by_theme: Object.entries(caByTheme).sort((a, b) => b[1] - a[1])
    }
  };
}

// === 3 & 4. MOCK REVIEW 2.0 + EXAM EXECUTION STRATEGY LABORATORY ===
export function computeExecutionLab({
  mocks = [],
  mockResults = [],
  questionLogs = [],
  experiments = [],
  mockPlans = {}
}) {
  const sortedMocks = [...(mocks || [])].sort((a, b) => String(a.mock_date || '').localeCompare(String(b.mock_date || '')));
  const qsByMock = {};
  for (const q of questionLogs || []) {
    if (!q.mock_id) continue;
    const k = String(q.mock_id);
    if (!qsByMock[k]) qsByMock[k] = [];
    qsByMock[k].push(q);
  }

  // First-answer vs Changed-answer analysis
  let changedTotal = 0;
  let changedToRight = 0;
  let changedToWrong = 0;
  let highTimeLowReturn = [];

  for (const q of questionLogs || []) {
    if (!q.mock_id) continue;
    if (q.first_selected_option && q.selected_option && q.first_selected_option !== q.selected_option) {
      changedTotal++;
      if (q.outcome === 'correct') changedToRight++;
      else if (q.outcome === 'wrong') changedToWrong++;
    }
    if (Number(q.time_seconds) >= 90 && q.outcome !== 'correct') {
      highTimeLowReturn.push({
        mock_id: q.mock_id,
        source_name: q.source_name || 'Mock',
        question_number: q.question_number,
        section: canonicalSec(q.section),
        time_seconds: Number(q.time_seconds),
        outcome: q.outcome,
        skill_key: q.skill_key || null
      });
    }
  }
  highTimeLowReturn.sort((a, b) => b.time_seconds - a.time_seconds);

  // Attempt rate vs accuracy & negative mark impact per mock
  const executionSeries = sortedMocks.map((m) => {
    const plan = mockPlans[String(m.id)] || {};
    return {
      mock_id: m.id,
      name: m.name,
      mock_date: m.mock_date,
      mock_type: m.mock_type,
      net_score: Number(m.net_score || 0),
      max_marks: Number(m.max_marks || 120),
      accuracy: Number(m.accuracy || 0),
      attempt_rate: Number(m.attempt_rate || 0),
      negative_marks: Number(m.negative_marks || 0),
      unattempted: Number(m.total_unattempted || 0),
      strategy_label: plan.section_order || plan.purpose || 'Standard'
    };
  });

  // Personal best execution records
  const fullMocks = sortedMocks.filter((m) => m.mock_type === 'full');
  const pool = fullMocks.length ? fullMocks : sortedMocks;
  const bestNet = pool.length ? pool.reduce((b, m) => (Number(m.net_score) > Number(b.net_score) ? m : b), pool[0]) : null;
  const bestAcc = pool.length ? pool.reduce((b, m) => (Number(m.accuracy) > Number(b.accuracy) ? m : b), pool[0]) : null;
  const lowestNeg = pool.length
    ? pool.reduce((b, m) => (Number(m.negative_marks) < Number(b.negative_marks) ? m : b), pool[0])
    : null;

  // Evaluate user strategy experiments strictly with >=3 baseline AND >=3 strategy-confirmed comparable test mocks
  const evaluatedExperiments = (experiments || []).map((exp) => {
    const start = String(exp.start_date || '1970-01-01').slice(0, 10);
    const explicitIds = new Set((Array.isArray(exp.mock_ids) ? exp.mock_ids : []).map((x) => String(x)));
    const targetOrder = String(exp.section_order || '').trim().toLowerCase();
    const before = pool.filter((m) => String(m.mock_date || '') < start);
    const postStart = pool.filter((m) => String(m.mock_date || '') >= start);
    const during = postStart.filter((m) => {
      const mp = mockPlans[String(m.id)] || {};
      if (explicitIds.has(String(m.id))) return true;
      if (mp.experiment_id && String(mp.experiment_id) === String(exp.id)) return true;
      if (mp.strategy_confirmed && targetOrder && String(mp.section_order || '').trim().toLowerCase() === targetOrder) return true;
      return false;
    });
    const unconfirmedPostStart = postStart.length - during.length;
    const avgBefore = before.length ? round1(before.reduce((a, m) => a + Number(m.net_score || 0), 0) / before.length) : null;
    const avgDuring = during.length ? round1(during.reduce((a, m) => a + Number(m.net_score || 0), 0) / during.length) : null;
    const delta = avgBefore !== null && avgDuring !== null ? round1(avgDuring - avgBefore) : null;
    const sufficientEvidence = before.length >= 3 && during.length >= 3;
    const verdict = !sufficientEvidence
      ? `Insufficient evidence (${before.length} baseline / ${during.length} confirmed test mocks — need ≥3 each; ${unconfirmedPostStart} post-start mock(s) unconfirmed)`
      : delta >= 2
        ? `Positive signal (+${delta} net marks across ${during.length} confirmed mocks)`
        : delta <= -2
          ? `Negative signal (${delta} net marks across ${during.length} confirmed mocks)`
          : `Neutral (${delta >= 0 ? '+' : ''}${delta} net marks — no clear separation yet)`;

    return {
      ...exp,
      baseline_mocks: before.length,
      test_mocks: during.length,
      unconfirmed_post_start_mocks: unconfirmedPostStart,
      avg_before: avgBefore,
      avg_during: avgDuring,
      delta_net: delta,
      sufficient_evidence: sufficientEvidence,
      verdict
    };
  });

  // Next-3-comparable-mocks post-review tracker for mocks with saved improvement plans
  const reviewCycles = Object.entries(mockPlans || {}).map(([mockId, plan]) => {
    const mIdx = sortedMocks.findIndex((m) => String(m.id) === String(mockId));
    const mObj = mIdx >= 0 ? sortedMocks[mIdx] : null;
    const next3 = mObj
      ? sortedMocks
          .slice(mIdx + 1)
          .filter((x) => x.mock_type === mObj.mock_type)
          .slice(0, 3)
      : [];
    const next3Avg = next3.length ? round1(next3.reduce((a, x) => a + Number(x.net_score || 0), 0) / next3.length) : null;
    return {
      mock_id: mockId,
      mock_name: mObj?.name || 'Mock',
      mock_date: mObj?.mock_date || null,
      mock_score: mObj ? Number(mObj.net_score || 0) : null,
      target_score: plan.target_score ?? null,
      purpose: plan.purpose || 'benchmark',
      section_order: plan.section_order || '',
      corrective_actions: plan.corrective_actions || [],
      next3_comparable_count: next3.length,
      next3_avg_score: next3Avg,
      delta_after_review: next3Avg !== null && mObj ? round1(next3Avg - Number(mObj.net_score || 0)) : null
    };
  });

  return {
    execution_series: executionSeries.slice(-15),
    answer_changes: {
      total_changed: changedTotal,
      changed_to_right: changedToRight,
      changed_to_wrong: changedToWrong,
      net_benefit: changedToRight - changedToWrong
    },
    high_time_low_return: highTimeLowReturn.slice(0, 20),
    personal_bests: {
      best_net: bestNet ? { name: bestNet.name, date: bestNet.mock_date, score: bestNet.net_score, max: bestNet.max_marks } : null,
      best_accuracy: bestAcc ? { name: bestAcc.name, date: bestAcc.mock_date, accuracy: bestAcc.accuracy } : null,
      lowest_negative: lowestNeg ? { name: lowestNeg.name, date: lowestNeg.mock_date, negative_marks: lowestNeg.negative_marks } : null
    },
    experiments: evaluatedExperiments,
    review_cycles: reviewCycles
  };
}

// === 5. REVISION INTELLIGENCE 2.0 ===
export function computeRevisionIntelligence({
  revisionItems = [],
  questionLogs = [],
  todayIso
}) {
  const active = (revisionItems || []).filter((r) => r.state !== 'withdrawn');
  const due = active
    .filter((r) => String(r.due_date || todayIso).slice(0, 10) <= todayIso)
    .map((r) => {
      const overdueDays = Math.max(0, daysBetween(r.due_date || todayIso, todayIso) || 0);
      const lapses = Number(r.lapses || 0);
      const priorityScore = overdueDays * 2 + lapses * 5 + (r.item_type === 'mock_mistake' ? 4 : 1);
      return { ...r, overdue_days: overdueDays, priority_score: priorityScore };
    })
    .sort((a, b) => b.priority_score - a.priority_score);

  // Timed sessions (~1.5 min per card)
  const sessions = {
    '10m': due.slice(0, 7),
    '20m': due.slice(0, 14),
    '30m': due.slice(0, 22)
  };

  const difficultCards = active
    .filter((r) => Number(r.lapses || 0) >= 2 || Number(r.ease_factor || 2.5) <= 1.8)
    .sort((a, b) => Number(b.lapses || 0) - Number(a.lapses || 0))
    .slice(0, 15);

  // 7-day workload forecast
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const dt = addDaysIso(todayIso, i);
    const cnt = active.filter((r) => {
      const d = String(r.due_date || todayIso).slice(0, 10);
      return i === 0 ? d <= dt : d === dt;
    }).length;
    return { date: dt, due_count: cnt, est_minutes: Math.round(cnt * 1.5) };
  });

  // Section-wise retention comparison & 3-stage distinction:
  // 1. Reviewed (reps >= 1)
  // 2. Recalled Correctly (reps >= 1 && lapses === 0 || interval_days >= 7)
  // 3. Applied Successfully Later (later mock/practice question on same skill_key answered correctly)
  const secMap = {};
  let stageReviewed = 0;
  let stageRecalled = 0;
  let stageApplied = 0;

  const qsBySkill = {};
  for (const q of questionLogs || []) {
    if (q.skill_key && q.outcome === 'correct') {
      if (!qsBySkill[q.skill_key]) qsBySkill[q.skill_key] = [];
      qsBySkill[q.skill_key].push(String(q.logged_date || '').slice(0, 10));
    }
  }

  const correctedMistakes = [];
  for (const r of active) {
    const sec = canonicalSec(r.section || 'general');
    if (!secMap[sec]) secMap[sec] = { section: sec, total: 0, due: 0, reviewed: 0, recalled: 0, applied: 0, lapses: 0 };
    secMap[sec].total++;
    secMap[sec].lapses += Number(r.lapses || 0);
    if (String(r.due_date || todayIso).slice(0, 10) <= todayIso) secMap[sec].due++;

    const isReviewed = Number(r.reps || 0) >= 1 || r.last_reviewed_at;
    const isRecalled = isReviewed && (Number(r.interval_days || 0) >= 6 || (Number(r.reps || 0) >= 2 && Number(r.lapses || 0) === 0));
    const revDate = String(r.last_reviewed_at || r.updated_at || '').slice(0, 10);
    const laterCorrect = r.skill_key && revDate
      ? (qsBySkill[r.skill_key] || []).some((d) => d > revDate)
      : false;

    if (isReviewed) { stageReviewed++; secMap[sec].reviewed++; }
    if (isRecalled) { stageRecalled++; secMap[sec].recalled++; }
    if (isRecalled && laterCorrect) {
      stageApplied++;
      secMap[sec].applied++;
      if (r.item_type === 'mock_mistake') {
        correctedMistakes.push({ id: r.id, source_ref: r.source_ref, section: sec, skill_key: r.skill_key });
      }
    }
  }

  // 7 / 14 / 30 day effectiveness buckets
  const effectiveness = [7, 14, 30].map((days) => {
    const cohort = active.filter((r) => Number(r.interval_days || 0) >= days);
    const solid = cohort.filter((r) => Number(r.lapses || 0) <= 1).length;
    return {
      horizon_days: days,
      cards_reached: cohort.length,
      retained_pct: cohort.length ? Math.round((solid / cohort.length) * 100) : null
    };
  });

  return {
    total_active: active.length,
    due_now: due.length,
    overdue_count: due.filter((d) => d.overdue_days > 0).length,
    priority_queue: due.slice(0, 30),
    timed_sessions: {
      '10m_count': sessions['10m'].length,
      '20m_count': sessions['20m'].length,
      '30m_count': sessions['30m'].length
    },
    difficult_cards: difficultCards,
    workload_forecast_7d: forecast,
    section_retention: Object.values(secMap).map((s) => ({
      ...s,
      recall_rate_pct: s.reviewed ? Math.round((s.recalled / s.reviewed) * 100) : null
    })),
    effectiveness_windows: effectiveness,
    three_stage_mastery: {
      stage_1_reviewed: stageReviewed,
      stage_2_recalled: stageRecalled,
      stage_3_applied_later: stageApplied,
      corrected_mistakes: correctedMistakes.slice(0, 12)
    }
  };
}

// === 6. ANALYTICS ACTION CENTRE ===
export function computeActionCentre({
  todayIso,
  questionLogs = [],
  mocks = [],
  errorLogs = [],
  revisionIntel = null
}) {
  const verifiedLogs = (questionLogs || []).filter((q) => isVerifiedQuestion(q));
  const provisionalLogsCount = (questionLogs || []).filter((q) => ['correct', 'wrong'].includes(q.outcome) && !isVerifiedQuestion(q)).length;

  const windowStats = (days) => {
    const cutoff = addDaysIso(todayIso, -days);
    const prevCutoff = addDaysIso(todayIso, -days * 2);
    const currQs = verifiedLogs.filter((q) => String(q.logged_date || '') >= cutoff && ['correct', 'wrong'].includes(q.outcome));
    const prevQs = verifiedLogs.filter((q) => String(q.logged_date || '') >= prevCutoff && String(q.logged_date || '') < cutoff && ['correct', 'wrong'].includes(q.outcome));
    const currAcc = currQs.length ? round1((currQs.filter((q) => q.outcome === 'correct').length / currQs.length) * 100) : null;
    const prevAcc = prevQs.length ? round1((prevQs.filter((q) => q.outcome === 'correct').length / prevQs.length) * 100) : null;
    return {
      days,
      current_n: currQs.length,
      previous_n: prevQs.length,
      current_acc: currAcc,
      previous_acc: prevAcc,
      delta_acc: currAcc !== null && prevAcc !== null ? round1(currAcc - prevAcc) : null
    };
  };

  const periods = { d7: windowStats(7), d30: windowStats(30), d90: windowStats(90) };

  // Section deltas (last 14d vs prior 14d)
  const c14 = addDaysIso(todayIso, -14);
  const p14 = addDaysIso(todayIso, -28);
  const improved = [];
  const deteriorated = [];

  for (const sec of ['english', 'legal', 'logical', 'qt', 'gk']) {
    const curr = verifiedLogs.filter((q) => canonicalSec(q.section) === sec && String(q.logged_date || '') >= c14 && ['correct', 'wrong'].includes(q.outcome));
    const prev = verifiedLogs.filter((q) => canonicalSec(q.section) === sec && String(q.logged_date || '') >= p14 && String(q.logged_date || '') < c14 && ['correct', 'wrong'].includes(q.outcome));
    if (curr.length >= 3 && prev.length >= 3) {
      const ca = round1((curr.filter((q) => q.outcome === 'correct').length / curr.length) * 100);
      const pa = round1((prev.filter((q) => q.outcome === 'correct').length / prev.length) * 100);
      const d = round1(ca - pa);
      if (d >= 3) improved.push({ area: sec.toUpperCase(), current: `${ca}%`, previous: `${pa}%`, delta: `+${d}%`, n: curr.length });
      else if (d <= -3) deteriorated.push({ area: sec.toUpperCase(), current: `${ca}%`, previous: `${pa}%`, delta: `${d}%`, n: curr.length });
    }
  }

  // What is costing marks?
  const openErrors = (errorLogs || []).filter((e) => e.status !== 'Resolved');
  const errCounts = {};
  for (const e of openErrors) {
    const code = e.primary_error_code || 'NOT_SURE';
    errCounts[code] = (errCounts[code] || 0) + Number(e.occurrence_count || 1);
  }
  const topRecurringError = Object.entries(errCounts).sort((a, b) => b[1] - a[1])[0] || null;
  const totalNegLost = round1((mocks || []).reduce((a, m) => a + Number(m.negative_marks || 0), 0));
  const totalSkipped = (questionLogs || []).filter((q) => q.outcome === 'skipped').length;
  const timeWastedQs = (questionLogs || []).filter((q) => Number(q.time_seconds) >= 90 && q.outcome !== 'correct').length;

  const costingMarks = [];
  if (topRecurringError) {
    const label = TAXONOMY_MAP[topRecurringError[0]]?.label || topRecurringError[0];
    costingMarks.push({
      label: `Recurring Mistake: ${topRecurringError[0]} (${label})`,
      impact: `${topRecurringError[1]} open occurrences`,
      route: 'errors'
    });
  }
  if (totalNegLost > 0) {
    costingMarks.push({
      label: 'Negative Marking Drain across Mocks',
      impact: `-${totalNegLost} marks lost total`,
      route: 'mocks'
    });
  }
  if (timeWastedQs > 0) {
    costingMarks.push({
      label: 'High-Time / Zero-Return Questions (≥90s)',
      impact: `${timeWastedQs} slow wrong/skipped questions`,
      route: 'mocks'
    });
  }
  if (totalSkipped > 0) {
    costingMarks.push({
      label: 'Skipped Opportunity Volume',
      impact: `${totalSkipped} skipped questions logged`,
      route: 'daily-pulse'
    });
  }

  // Evidence reliability
  const totalQs = (questionLogs || []).length;
  const verifiedQs = verifiedLogs.length;
  const reliabilityTier = totalQs >= 80 && mocks.length >= 3 ? 'HIGH' : totalQs >= 25 || mocks.length >= 1 ? 'MODERATE' : 'LOW';

  // Top 3 highest-impact priorities with direct links
  const priorities = [];
  if (deteriorated.length) {
    priorities.push({
      rank: 1,
      title: `Stabilize ${deteriorated[0].area} (${deteriorated[0].delta} drop)`,
      why: `Recent accuracy dipped from ${deteriorated[0].previous} to ${deteriorated[0].current} across ${deteriorated[0].n} questions.`,
      action_label: 'Log Targeted Practice',
      route: 'daily-pulse'
    });
  }
  if (topRecurringError) {
    priorities.push({
      rank: priorities.length + 1,
      title: `Eliminate ${topRecurringError[0]} (${topRecurringError[1]}× open)`,
      why: 'Fixing your top recurring mistake recovers both gross marks and -0.25 negative penalties.',
      action_label: 'Open Mistake Tracker',
      route: 'errors'
    });
  }
  if (revisionIntel && revisionIntel.due_now > 0) {
    priorities.push({
      rank: priorities.length + 1,
      title: `Clear ${revisionIntel.due_now} Due Revision Card(s)`,
      why: `${revisionIntel.overdue_count} overdue card(s) risk decay before your next mock.`,
      action_label: 'Start 10m Revision',
      route: 'revision'
    });
  }
  if (priorities.length < 3) {
    priorities.push({
      rank: priorities.length + 1,
      title: 'Update Weekly Plan & Syllabus Coverage',
      why: 'Map your next 7 days in Preparation Command and test studied topics in a timed mock.',
      action_label: 'Open Preparation Command',
      route: 'command'
    });
  }

  return {
    periods,
    improved,
    deteriorated,
    costing_marks: costingMarks,
    reliability: {
      tier: reliabilityTier,
      total_questions: totalQs,
      verified_questions: verifiedQs,
      provisional_questions: provisionalLogsCount,
      verified_pct: totalQs ? Math.round((verifiedQs / totalQs) * 100) : 0,
      mocks_count: (mocks || []).length
    },
    top_priorities: priorities.slice(0, 3)
  };
}

// === 7. CURRENT AFFAIRS COVERAGE & RETENTION TRACKER ===
export function computeCurrentAffairsCoverage({
  currentAffairs = [],
  revisionItems = [],
  todayIso
}) {
  const revByRef = {};
  for (const r of revisionItems || []) {
    if (r.source_entity_type === 'current_affairs' && r.source_entity_id) {
      revByRef[String(r.source_entity_id)] = r;
    }
  }

  const byMonth = {};
  const byTheme = {};
  const unreviewedAlerts = [];
  const oldBacklog = [];
  const normalizedTitles = new Map();
  const duplicatePairs = [];

  let studiedCount = 0;
  let revisedCount = 0;
  let retainedCount = 0;
  let staticLinked = 0;
  let sourceVerified = 0;

  for (const item of currentAffairs || []) {
    const dt = String(item.event_date || item.created_at || todayIso).slice(0, 10);
    const mo = dt.slice(0, 7);
    const th = item.theme || 'General';
    byMonth[mo] = (byMonth[mo] || 0) + 1;
    byTheme[th] = (byTheme[th] || 0) + 1;

    const rev = revByRef[String(item.id)];
    const hasStatic = Boolean(item.static_background && String(item.static_background).trim().length >= 10);
    const hasSource = Boolean(item.source_url || (item.source_name && String(item.source_name).trim().length >= 3));
    if (hasStatic) staticLinked++;
    if (hasSource) sourceVerified++;

    let status = 'Studied';
    if (rev && Number(rev.interval_days || 0) >= 14 && Number(rev.lapses || 0) <= 1) {
      status = 'Retained';
      retainedCount++;
    } else if (rev && Number(rev.reps || 0) >= 1) {
      status = 'Revised';
      revisedCount++;
    } else {
      studiedCount++;
    }

    const ageDays = daysBetween(dt, todayIso) || 0;
    if (status === 'Studied' && ageDays >= 14) {
      unreviewedAlerts.push({ id: item.id, title: item.title, theme: th, event_date: dt, age_days: ageDays });
    }
    if (status !== 'Retained' && ageDays >= 30) {
      oldBacklog.push({ id: item.id, title: item.title, theme: th, event_date: dt, age_days: ageDays, status });
    }

    // Simple normalized title duplicate check
    const norm = String(item.title || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 36);
    if (norm.length >= 8) {
      if (normalizedTitles.has(norm)) {
        duplicatePairs.push({ original: normalizedTitles.get(norm), duplicate: item.title });
      } else {
        normalizedTitles.set(norm, item.title);
      }
    }
  }

  return {
    total_topics: (currentAffairs || []).length,
    status_counts: { studied: studiedCount, revised: revisedCount, retained: retainedCount },
    static_linked_count: staticLinked,
    source_attributed_count: sourceVerified,
    by_month: Object.entries(byMonth)
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => b.month.localeCompare(a.month)),
    by_theme: Object.entries(byTheme)
      .map(([theme, count]) => ({ theme, count }))
      .sort((a, b) => b.count - a.count),
    unreviewed_alerts: unreviewedAlerts.slice(0, 10),
    old_revision_backlog: oldBacklog.slice(0, 10),
    duplicate_warnings: duplicatePairs.slice(0, 8)
  };
}

// === 8. MEANINGFUL ACHIEVEMENT & REWARD EVOLUTION ===
export function computeMeaningfulRecognition({
  mocks = [],
  mockResults = [],
  questionLogs = [],
  errorLogs = [],
  dailyLogs = [],
  revisionIntel = null,
  todayIso = new Date().toISOString().slice(0, 10)
}) {
  const proofCards = [];
  const certificates = [];

  // 1. Recurring mistake eliminated
  const resolvedErrors = (errorLogs || []).filter((e) => e.status === 'Resolved');
  if (resolvedErrors.length > 0) {
    proofCards.push({
      id: 'proof_mistake_eliminated',
      title: 'Mistake Eliminated',
      evidence: `${resolvedErrors.length} verified mistake(s) resolved with subsequent practice/mock proof (latest: ${resolvedErrors[0].primary_error_code}).`,
      unlocked: true
    });
  }

  // 2. Comparable mock jump
  const fulls = [...(mocks || [])].filter((m) => m.mock_type === 'full').sort((a, b) => String(a.mock_date).localeCompare(String(b.mock_date)));
  const pool = fulls.length >= 2 ? fulls : [...(mocks || [])].sort((a, b) => String(a.mock_date).localeCompare(String(b.mock_date)));
  let biggestJump = null;
  for (let i = 1; i < pool.length; i++) {
    const delta = round1(Number(pool[i].net_score || 0) - Number(pool[i - 1].net_score || 0));
    if (!biggestJump || delta > biggestJump.delta) {
      biggestJump = { from: pool[i - 1].name, to: pool[i].name, delta, date: pool[i].mock_date };
    }
  }
  if (biggestJump && biggestJump.delta >= 3) {
    proofCards.push({
      id: 'proof_mock_jump',
      title: 'Measurable Mock Surge',
      evidence: `+${biggestJump.delta} net marks from ${biggestJump.from} to ${biggestJump.to} (${biggestJump.date}).`,
      unlocked: true
    });
  }

  // 3. Consistent retention
  if (revisionIntel && revisionIntel.three_stage_mastery.stage_3_applied_later >= 1) {
    proofCards.push({
      id: 'proof_retention_applied',
      title: 'Retention Applied Under Test',
      evidence: `${revisionIntel.three_stage_mastery.stage_3_applied_later} revised skill(s) successfully applied in later scored questions.`,
      unlocked: true
    });
  }

  // 4. Sustained consistency (strictly within last 14 days so rest days remain protected, never all-time sum)
  const recentCutoff14 = addDaysIso(todayIso, -13);
  const recentActiveDays = new Set(
    (dailyLogs || [])
      .filter((d) => {
        const dt = String(d.log_date || '').slice(0, 10);
        return dt >= recentCutoff14 && dt <= todayIso && (Number(d.total_questions || 0) > 0 || Number(d.study_minutes || 0) >= 15 || Number(d.duration_minutes || 0) >= 15 || Number(d.questions_attempted || 0) > 0);
      })
      .map((d) => String(d.log_date || '').slice(0, 10))
  ).size;
  if (recentActiveDays >= 7) {
    proofCards.push({
      id: 'proof_consistency',
      title: 'Sustained Recent Cadence',
      evidence: `${recentActiveDays} active preparation days in the last 14 days (rest days stay protected).`,
      unlocked: true
    });
  }

  // Evidence-Backed Mastery Certificates (strictly VERIFIED outcomes: >= 10 verified attempts, >= 2 distinct dates, >= 75% verified accuracy)
  const bySkill = {};
  for (const q of questionLogs || []) {
    if (!q.skill_key || !['correct', 'wrong'].includes(q.outcome) || !isVerifiedQuestion(q)) continue;
    if (!bySkill[q.skill_key]) bySkill[q.skill_key] = { total: 0, correct: 0, dates: new Set() };
    bySkill[q.skill_key].total++;
    if (q.outcome === 'correct') bySkill[q.skill_key].correct++;
    if (q.logged_date) bySkill[q.skill_key].dates.add(String(q.logged_date).slice(0, 10));
  }
  const skillLabel = new Map(SKILL_TAXONOMY.map((s) => [s.key, s.label]));
  for (const [key, st] of Object.entries(bySkill)) {
    const acc = Math.round((st.correct / st.total) * 100);
    if (st.total >= 10 && st.dates.size >= 2 && acc >= 75) {
      const sortedDates = [...st.dates].sort();
      certificates.push({
        skill_key: key,
        skill_label: skillLabel.get(key) || key,
        accuracy_pct: acc,
        sample_size: st.total,
        distinct_dates: st.dates.size,
        first_date: sortedDates[0],
        latest_date: sortedDates[sortedDates.length - 1]
      });
    }
  }

  // Personal Best Museum
  const bestMock = pool.length ? pool.reduce((b, m) => (Number(m.net_score) > Number(b.net_score) ? m : b), pool[0]) : null;
  const eligibleSectionRows = (mockResults || []).filter((r) => Number(r.attempted || 0) >= 5);
  const bestSectionRow = eligibleSectionRows.length
    ? eligibleSectionRows.reduce((b, r) => (Number(r.accuracy || 0) > Number(b.accuracy || 0) ? r : b), eligibleSectionRows[0])
    : null;

  return {
    proof_of_improvement_cards: proofCards,
    mastery_certificates: certificates.sort((a, b) => b.accuracy_pct - a.accuracy_pct),
    personal_best_museum: {
      best_comparable_mock: bestMock ? { name: bestMock.name, date: bestMock.mock_date, net_score: bestMock.net_score, max_marks: bestMock.max_marks } : null,
      best_section_performance: bestSectionRow ? { section: bestSectionRow.section_label || bestSectionRow.section_key, accuracy: bestSectionRow.accuracy, marks: bestSectionRow.marks } : null,
      greatest_improvement: biggestJump,
      resolved_mistakes_total: resolvedErrors.length
    }
  };
}

// === 10. DATA ACCURACY & INTEGRITY AUDIT ===
export function computeDataAccuracyAudit({
  mocks = [],
  questionLogs = [],
  mockResults = [],
  undoLog = []
}) {
  const qsByMock = {};
  for (const q of questionLogs || []) {
    if (!q.mock_id) continue;
    const k = String(q.mock_id);
    if (!qsByMock[k]) qsByMock[k] = [];
    qsByMock[k].push(q);
  }

  const incompleteMocks = [];
  const missingQuestionMocks = [];
  const mismatchMocks = [];

  for (const m of mocks || []) {
    const mQs = qsByMock[String(m.id)] || [];
    if (mQs.length === 0) {
      incompleteMocks.push({ id: m.id, name: m.name, mock_date: m.mock_date, reason: 'Aggregate-only (no question-level rows attached)' });
    } else {
      const nums = new Set(mQs.map((q) => Number(q.question_number || 0)).filter((n) => n > 0));
      const maxNum = Math.max(...nums, 0);
      if (maxNum > nums.size && maxNum <= 200) {
        const missing = [];
        for (let n = 1; n <= maxNum && missing.length < 10; n++) {
          if (!nums.has(n)) missing.push(n);
        }
        if (missing.length) {
          missingQuestionMocks.push({ id: m.id, name: m.name, missing_numbers: missing });
        }
      }
      if (Number(m.total_questions || 0) !== mQs.length) {
        mismatchMocks.push({
          id: m.id,
          name: m.name,
          aggregate_total: Number(m.total_questions || 0),
          question_log_count: mQs.length
        });
      }
    }
  }

  const verifiedKeys = (questionLogs || []).filter((q) => ['official_key', 'human_verified', 'verified'].includes(q.answer_key_status)).length;
  const untaggedSkillQs = (questionLogs || []).filter((q) => !q.skill_key).length;

  return {
    total_mocks: (mocks || []).length,
    question_level_mocks: (mocks || []).length - incompleteMocks.length,
    incomplete_mocks: incompleteMocks.slice(0, 12),
    missing_question_mocks: missingQuestionMocks.slice(0, 10),
    reconciliation_mismatches: mismatchMocks.slice(0, 10),
    verified_key_questions: verifiedKeys,
    total_questions: (questionLogs || []).length,
    untagged_skill_questions: untaggedSkillQs,
    undo_history_count: (undoLog || []).length
  };
}

// === 12. CONFIGURABLE EXAM COUNTDOWN & PREPARATION PHASES ===
export function computeExamCountdown({
  profile = {},
  examPlan = null,
  syllabusIntel = null,
  mocks = [],
  todayIso
}) {
  const targetDate = String(examPlan?.exam_date || profile?.target_exam_date || '2027-12-05').slice(0, 10);
  const daysRemaining = daysBetween(todayIso, targetDate);
  const weeksRemaining = daysRemaining !== null ? Math.max(0, Math.ceil(daysRemaining / 7)) : null;

  const defaultPhases = [
    { key: 'foundation', name: 'Phase 1: Concept & Reading Foundation', target_date: addDaysIso(targetDate, -270), target_syllabus_pct: 40, target_mocks: 5 },
    { key: 'mastery', name: 'Phase 2: Core Skill Mastery & Sectional Drills', target_date: addDaysIso(targetDate, -150), target_syllabus_pct: 80, target_mocks: 18 },
    { key: 'intensive', name: 'Phase 3: Full-Mock Intensive & Execution Lab', target_date: addDaysIso(targetDate, -45), target_syllabus_pct: 95, target_mocks: 40 },
    { key: 'consolidation', name: 'Phase 4: Final Revision & Peak Consolidation', target_date: targetDate, target_syllabus_pct: 100, target_mocks: 50 }
  ];

  const phases = Array.isArray(examPlan?.phases) && examPlan.phases.length ? examPlan.phases : defaultPhases;
  const currentPhase = phases.find((p) => String(p.target_date || '') >= todayIso) || phases[phases.length - 1];

  return {
    exam_name: examPlan?.exam_name || 'CLAT UG 2028',
    exam_date: targetDate,
    days_remaining: daysRemaining,
    weeks_remaining: weeksRemaining,
    weekly_mock_target: Number(examPlan?.weekly_mock_target || 2),
    daily_minutes_target: Number(examPlan?.daily_minutes_target || 180),
    current_phase: currentPhase,
    phases,
    progress: {
      syllabus_completion_pct: syllabusIntel?.overall_completion_pct ?? 0,
      mocks_completed: (mocks || []).length
    }
  };
}

// === MASTER V11 BUNDLE ===
export function computeV11Bundle({
  todayIso,
  profile = {},
  sessions = [],
  timerSessions = [],
  dailyLogs = [],
  mocks = [],
  mockResults = [],
  questionLogs = [],
  errorLogs = [],
  revisionItems = [],
  currentAffairs = [],
  planTasks = [],
  v11Store = {}
}) {
  const customBlocks = Array.isArray(v11Store.command_blocks) ? v11Store.command_blocks : [];
  const syllabusMap = v11Store.syllabus && typeof v11Store.syllabus === 'object' ? v11Store.syllabus : {};
  const mockPlans = v11Store.mock_plans && typeof v11Store.mock_plans === 'object' ? v11Store.mock_plans : {};
  const experiments = Array.isArray(v11Store.strategy_experiments) ? v11Store.strategy_experiments : [];
  const csvTemplates = Array.isArray(v11Store.csv_templates) ? v11Store.csv_templates : [];
  const examPlan = v11Store.exam_plan && typeof v11Store.exam_plan === 'object' ? v11Store.exam_plan : null;
  const undoLog = Array.isArray(v11Store.undo_log) ? v11Store.undo_log : [];
  const taskOverrides = v11Store.task_overrides && typeof v11Store.task_overrides === 'object' ? v11Store.task_overrides : {};

  const dailyTargetMinutes = Number(examPlan?.daily_minutes_target || 180);

  const command = computePreparationCommand({
    todayIso,
    planTasks,
    customBlocks,
    taskOverrides,
    sessions,
    timerSessions,
    mocks,
    revisionItems,
    dailyTargetMinutes
  });

  const syllabus = computeSyllabusIntelligence({
    syllabusMap,
    questionLogs,
    currentAffairs,
    todayIso
  });

  const execution_lab = computeExecutionLab({
    mocks,
    mockResults,
    questionLogs,
    experiments,
    mockPlans
  });

  const revision_intel = computeRevisionIntelligence({
    revisionItems,
    questionLogs,
    todayIso
  });

  const action_centre = computeActionCentre({
    todayIso,
    questionLogs,
    mocks,
    errorLogs,
    revisionIntel: revision_intel
  });

  const ca_coverage = computeCurrentAffairsCoverage({
    currentAffairs,
    revisionItems,
    todayIso
  });

  const recognition = computeMeaningfulRecognition({
    mocks,
    mockResults,
    questionLogs,
    errorLogs,
    dailyLogs,
    revisionIntel: revision_intel,
    todayIso
  });

  const data_accuracy = computeDataAccuracyAudit({
    mocks,
    questionLogs,
    mockResults,
    undoLog
  });

  const countdown = computeExamCountdown({
    profile,
    examPlan,
    syllabusIntel: syllabus,
    mocks,
    todayIso
  });

  return {
    version: '11.0',
    command,
    syllabus,
    execution_lab,
    revision_intel,
    action_centre,
    ca_coverage,
    recognition,
    data_accuracy,
    countdown,
    mock_plans: mockPlans,
    csv_templates: csvTemplates,
    undo_log: undoLog.slice(0, 15)
  };
}
