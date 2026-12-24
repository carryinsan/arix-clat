// ArixCLAT V10.1 — Tier-1 Preparation Intelligence & Data-Integrity Engine
// - Strict 3-tier evidence classification (verified_key / self_reported / unverified_pending)
// - Confirmed vs Unclassified root-cause separation (never builds false discoveries from defaults)
// - 100% consistent Global Filter scope across ALL 9 modules (including twin, balance, heatmap, detectors)
// - Actual elapsed-day retention curves & true post-revision error recurrence
// - True ISO weekly buckets (YYYY-Www), deduplicated timer/session Study ROI, and true delayed transfer
// - Strict passage_ref identity (never merges unrelated passages under generic source_name)
// - Full un-truncated 3-mode Intelligence Graph with node & edge evidence drilldown records
// - Mathematically exact Mock Score Bridge (Net = Correct - Neg Penalty) with per-mock marking schemes

import { SKILL_TAXONOMY, SKILL_MAP } from './skills.js';
import { TAXONOMY_MAP } from './taxonomy.js';
import {
  canonicalSectionKey,
  selectComparableMocks,
  getMockComparabilitySignature,
  computeMockAutopsy,
  computePerformanceDimensions,
  computeConsistency,
  computeEvidenceConfidence,
  computeAdvancedDetectors,
  computePersonalPerformanceTwin,
  computeWeeklyDiscovery,
  computePersonalRecords,
  computeJourneyArchive,
  computeV8QuestionAnalytics
} from './analytics.js';

function round2(n) {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}
function round1(n) {
  return Number((Number.isFinite(n) ? n : 0).toFixed(1));
}
function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}
function stdDev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((x) => (x - m) ** 2)));
}
function pct(num, den) {
  return den > 0 ? round1((num / den) * 100) : null;
}
function isoDateOf(val) {
  if (!val) return '';
  return String(val).slice(0, 10);
}
function daysBetween(dateA, dateB) {
  const a = new Date(`${isoDateOf(dateA)}T00:00:00Z`).getTime();
  const b = new Date(`${isoDateOf(dateB)}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.round((b - a) / 86400000));
}
export function isoWeekKey(dateStr) {
  const d = new Date(`${isoDateOf(dateStr)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  const tmp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function classifyEvidenceTier(q) {
  const out = String(q?.outcome || '').toLowerCase();
  const aks = String(q?.answer_key_status || '').trim().toLowerCase();
  if (aks === 'pending' || aks === 'unverified' || aks === 'unverified_pending' || out === 'pending' || !['correct', 'wrong', 'skipped'].includes(out)) {
    return 'unverified_pending';
  }
  if (aks === 'official_key' || aks === 'official') return 'official_key';
  if (aks === 'human_verified' || aks === 'verified') return 'human_verified';
  if (aks === 'ai_generated') return 'ai_generated';
  return 'self_reported';
}

export function isStrictlyVerifiedTier(tier) {
  return tier === 'official_key' || tier === 'human_verified';
}

export function isConfirmedRootCause(rc) {
  const s = String(rc || '').trim().toLowerCase();
  if (!s) return false;
  return !['not sure', 'not_sure', 'unclassified', 'other', 'unknown', 'none', 'n/a'].includes(s);
}

export function normalizeDifficulty(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'easy') return 'easy';
  if (s === 'standard' || s === 'medium') return 'standard';
  if (s === 'advanced' || s === 'hard') return 'advanced';
  return null;
}

const SECTION_LABELS = {
  english: 'English Language',
  legal: 'Legal Reasoning',
  logical: 'Logical Reasoning',
  qt: 'Quantitative Techniques',
  gk: 'Current Affairs & GK'
};

function normalizeFilters(raw = {}) {
  const f = raw && typeof raw === 'object' ? raw : {};
  return {
    date_from: f.date_from ? String(f.date_from).slice(0, 10) : '',
    date_to: f.date_to ? String(f.date_to).slice(0, 10) : '',
    section: f.section && f.section !== 'all' ? canonicalSectionKey(f.section) : 'all',
    skill_key: f.skill_key && f.skill_key !== 'all' ? String(f.skill_key) : 'all',
    topic_key: f.topic_key && f.topic_key !== 'all' ? String(f.topic_key).toLowerCase() : 'all',
    source_mode: ['mock', 'practice'].includes(String(f.source_mode || '').toLowerCase())
      ? String(f.source_mode).toLowerCase()
      : 'all',
    provider: f.provider && f.provider !== 'all' ? String(f.provider).toLowerCase() : 'all',
    difficulty: normalizeDifficulty(f.difficulty) || 'all',
    timed_mode: ['timed', 'untimed'].includes(String(f.timed_mode || '').toLowerCase())
      ? String(f.timed_mode).toLowerCase()
      : 'all',
    verified_only: Boolean(f.verified_only)
  };
}

function inDateRange(dateStr, f) {
  const d = isoDateOf(dateStr);
  if (!d) return !f.date_from && !f.date_to;
  if (f.date_from && d < f.date_from) return false;
  if (f.date_to && d > f.date_to) return false;
  return true;
}

export function applyGlobalFilters(dataset, rawFilters = {}) {
  const f = normalizeFilters(rawFilters);
  const mockById = new Map((dataset.mocks || []).map((m) => [String(m.id), m]));

  const filteredMocks = (dataset.mocks || []).filter((m) => {
    if (!inDateRange(m.mock_date, f)) return false;
    if (f.source_mode === 'practice') return false;
    if (f.provider !== 'all' && String(m.provider || 'Unspecified').toLowerCase() !== f.provider) return false;
    return true;
  });
  const allowedMockIds = new Set(filteredMocks.map((m) => String(m.id)));

  const filteredMockResults = (dataset.mockResults || []).filter((r) => {
    if (r.mock_id && !allowedMockIds.has(String(r.mock_id))) return false;
    if (f.section !== 'all' && canonicalSectionKey(r.section_key) !== f.section) return false;
    return true;
  });

  const filteredQuestions = (dataset.questionLogs || []).filter((q) => {
    if (!inDateRange(q.logged_date || q.created_at, f)) return false;
    const sec = canonicalSectionKey(q.section);
    if (f.section !== 'all' && sec !== f.section) return false;
    if (f.skill_key !== 'all' && q.skill_key !== f.skill_key) return false;
    if (f.topic_key !== 'all') {
      const tk = String(q.topic_key || '').toLowerCase();
      if (!tk.includes(f.topic_key)) return false;
    }
    const isMock = Boolean(q.mock_id);
    if (f.source_mode === 'mock' && !isMock) return false;
    if (f.source_mode === 'practice' && isMock) return false;
    if (f.provider !== 'all') {
      const m = q.mock_id ? mockById.get(String(q.mock_id)) : null;
      const prov = String(m?.provider || 'Practice').toLowerCase();
      if (prov !== f.provider) return false;
    }
    if (f.difficulty !== 'all' && normalizeDifficulty(q.difficulty_level) !== f.difficulty) return false;
    const hasTime = Number(q.time_seconds || 0) > 0;
    if (f.timed_mode === 'timed' && !hasTime) return false;
    if (f.timed_mode === 'untimed' && hasTime) return false;
    // P0-B: Strict Verified Keys Only — excludes BOTH pending AND null/missing/self_reported!
    if (f.verified_only && !isStrictlyVerifiedTier(classifyEvidenceTier(q))) return false;
    return true;
  });

  const filteredErrors = (dataset.errorLogs || []).filter((e) => {
    if (!inDateRange(e.error_date || e.created_at, f)) return false;
    if (f.section !== 'all' && canonicalSectionKey(e.section) !== f.section) return false;
    if (f.source_mode === 'mock' && !e.mock_id) return false;
    if (f.source_mode === 'practice' && e.mock_id) return false;
    if (f.provider !== 'all') {
      const m = e.mock_id ? mockById.get(String(e.mock_id)) : null;
      const prov = String(m?.provider || 'Practice').toLowerCase();
      if (prov !== f.provider) return false;
    }
    return true;
  });

  // Filter daily_logs by date AND section (when a section filter is active, project section_counts!)
  const filteredDailyLogs = (dataset.dailyLogs || [])
    .filter((d) => inDateRange(d.log_date, f))
    .map((d) => {
      if (f.section === 'all') return d;
      const sc = d.section_counts || {};
      let secQ = 0;
      for (const [k, v] of Object.entries(sc)) {
        if (canonicalSectionKey(k) === f.section) secQ += Number(v || 0);
      }
      return { ...d, total_questions: secQ, section_counts: { [f.section]: secQ } };
    });

  const filteredSessions = (dataset.sessions || []).filter((s) => {
    if (!inDateRange(s.log_date || s.created_at, f)) return false;
    if (f.section !== 'all') {
      const sc = s.section_counts || {};
      const hasSec = Object.entries(sc).some(([k, v]) => canonicalSectionKey(k) === f.section && Number(v || 0) > 0);
      if (!hasSec) return false;
    }
    return true;
  });

  const filteredRevisionItems = (dataset.revisionItems || []).filter((r) => {
    if (f.section !== 'all' && canonicalSectionKey(r.section) !== f.section) return false;
    if (f.skill_key !== 'all' && r.skill_key !== f.skill_key) return false;
    return true;
  });
  const allowedRevIds = new Set(filteredRevisionItems.map((r) => String(r.id)));
  const filteredRevisionReviews = (dataset.revisionReviews || []).filter((rv) => {
    if (!inDateRange(rv.review_date || rv.created_at, f)) return false;
    if ((f.section !== 'all' || f.skill_key !== 'all') && rv.revision_item_id) {
      return allowedRevIds.has(String(rv.revision_item_id));
    }
    return true;
  });

  return {
    filters: f,
    mocks: filteredMocks,
    mockResults: filteredMockResults,
    questionLogs: filteredQuestions,
    errorLogs: filteredErrors,
    errorOccurrences: (dataset.errorOccurrences || []).filter((eo) => inDateRange(eo.occurred_on || eo.created_at, f)),
    dailyLogs: filteredDailyLogs,
    sessions: filteredSessions,
    revisionItems: filteredRevisionItems,
    revisionReviews: filteredRevisionReviews,
    preparationTasks: (dataset.preparationTasks || []).filter((t) => {
      if (!inDateRange(t.due_date || t.created_at, f)) return false;
      if (f.section !== 'all' && t.section && canonicalSectionKey(t.section) !== f.section) return false;
      return true;
    }),
    currentAffairs: (dataset.currentAffairs || []).filter((c) => inDateRange(c.published_date || c.event_date, f)),
    practiceFingerprints: (dataset.practiceFingerprints || []).filter((p) => {
      if (!inDateRange(p.created_date || p.created_at, f)) return false;
      if (f.section !== 'all' && canonicalSectionKey(p.section) !== f.section) return false;
      return true;
    }),
    timerSessions: (dataset.timerSessions || []).filter((t) => {
      if (!inDateRange(t.session_date || t.started_at, f)) return false;
      if (f.section !== 'all' && t.section && canonicalSectionKey(t.section) !== f.section) return false;
      return true;
    }),
    interventions: dataset.interventions || []
  };
}

function buildEnrichedDetectors({ baseDetectors = [], questionLogs, errorLogs, mocks, compGroup, dailyLogs, skillLab }) {
  const allDates = [
    ...questionLogs.map((q) => isoDateOf(q.logged_date || q.created_at)),
    ...mocks.map((m) => isoDateOf(m.mock_date)),
    ...errorLogs.map((e) => isoDateOf(e.error_date))
  ].filter(Boolean).sort();
  const dateSpan = allDates.length ? `${allDates[0]} to ${allDates[allDates.length - 1]}` : 'No observations yet';

  return (baseDetectors || []).map((d) => {
    let sampleSize = 0;
    let supportingItems = [];
    let relatedSkills = [];
    let relatedRootCauses = [];
    let confirmOrDisprove = 'Log at least 15 tagged questions and 2 comparable mocks to validate this signal.';
    let strength = 'Inconclusive';
    let lifecycleStatus = d.status === 'clear' || d.status === 'positive' ? 'Resolved' : 'New';

    if (d.id === 'weakness_convergence') {
      const rcCounts = {};
      for (const e of errorLogs) {
        if (!isConfirmedRootCause(e.root_cause)) continue;
        rcCounts[e.root_cause] = (rcCounts[e.root_cause] || 0) + Number(e.occurrence_count || 1);
      }
      const topRc = Object.entries(rcCounts).sort((a, b) => b[1] - a[1])[0];
      sampleSize = errorLogs.filter((e) => isConfirmedRootCause(e.root_cause)).length;
      if (topRc) {
        relatedRootCauses = [topRc[0]];
        supportingItems = errorLogs.filter((e) => e.root_cause === topRc[0]).slice(0, 8).map((e) => ({
          type: 'error', id: e.id, label: `${e.primary_error_code} (${canonicalSectionKey(e.section).toUpperCase()})`, date: isoDateOf(e.error_date)
        }));
      }
      relatedSkills = skillLab.filter((s) => s.attempts > 0 && (s.bayesian_estimate_pct ?? 100) < 65).slice(0, 4).map((s) => s.skill_label);
      strength = sampleSize >= 12 ? 'Strong' : sampleSize >= 5 ? 'Tentative' : 'Inconclusive';
      lifecycleStatus = d.status === 'alert' ? (sampleSize >= 10 ? 'Persistent' : 'New') : 'Resolved';
      confirmOrDisprove = 'Run a 7-day targeted intervention on the confirmed root cause and check whether error frequency falls across >=2 sections.';
    } else if (d.id === 'confidence_calibration') {
      const tagged = questionLogs.filter((q) => ['high', 'medium', 'low'].includes(String(q.confidence_level || '').toLowerCase()) && (q.outcome === 'correct' || q.outcome === 'wrong'));
      sampleSize = tagged.length;
      supportingItems = tagged.filter((q) => String(q.confidence_level).toLowerCase() === 'high' && q.outcome === 'wrong').slice(0, 8).map((q) => ({
        type: 'question', id: q.id, label: `Q${q.question_number || '?'} · ${canonicalSectionKey(q.section).toUpperCase()} (High Conf Wrong)`, date: isoDateOf(q.logged_date)
      }));
      strength = sampleSize >= 20 ? 'Strong' : sampleSize >= 8 ? 'Tentative' : 'Inconclusive';
      confirmOrDisprove = 'Record explicit confidence on 20+ questions; High-confidence accuracy should exceed 85% and exceed Medium accuracy.';
    } else if (['trend_divergence', 'performance_stagnation', 'false_improvement', 'recovery_analysis', 'mock_provider_analysis', 'goal_realism'].includes(d.id)) {
      sampleSize = compGroup.mocks.length;
      supportingItems = compGroup.mocks.slice(-6).map((m) => ({
        type: 'mock', id: m.id, label: `${m.name}: ${m.net_score}/${m.max_marks} (${m.accuracy}% acc)`, date: isoDateOf(m.mock_date)
      }));
      strength = sampleSize >= 5 ? 'Strong' : sampleSize >= 2 ? 'Tentative' : 'Inconclusive';
      lifecycleStatus = d.status === 'warning' || d.status === 'alert' ? (sampleSize >= 4 ? 'Persistent' : 'New') : 'Resolved';
      confirmOrDisprove = 'Complete 2 additional comparable mocks under identical blueprint & timing conditions to confirm trend stability.';
    } else if (d.id === 'section_imbalance' || d.id === 'consistency_decay') {
      sampleSize = dailyLogs.length;
      supportingItems = dailyLogs.slice(0, 7).map((l) => ({
        type: 'daily_log', id: l.id, label: `${l.log_date}: ${l.total_questions || 0} Qs (${l.duration_minutes || 0}m)`, date: l.log_date
      }));
      strength = sampleSize >= 14 ? 'Strong' : sampleSize >= 5 ? 'Tentative' : 'Inconclusive';
      confirmOrDisprove = 'Track 14 consecutive calendar days against your blueprint section shares.';
    } else {
      sampleSize = errorLogs.length + mocks.length;
      strength = sampleSize >= 10 ? 'Strong' : sampleSize >= 4 ? 'Tentative' : 'Inconclusive';
      confirmOrDisprove = 'Complete pending autopsies, log timings, and verify all answer keys to raise evidence quality.';
    }

    return {
      ...d,
      sample_size: sampleSize,
      observation_dates: dateSpan,
      strength,
      lifecycle_status: lifecycleStatus,
      supporting_items: supportingItems,
      related_skills: relatedSkills,
      related_root_causes: relatedRootCauses,
      confirm_or_disprove: confirmOrDisprove
    };
  });
}

function build31SkillLab({ questionLogs, revisionItems, revisionReviews, marking }) {
  const pos = Number(marking?.positive ?? 1);
  const neg = Number(marking?.negative ?? 0.25);
  const opp = round2(pos + neg);
  const PRIOR_STRENGTH = 4;
  const PRIOR_MEAN = 0.5;

  const qBySkill = new Map();
  for (const q of questionLogs) {
    if (!q.skill_key || !SKILL_MAP[q.skill_key]) continue;
    if (classifyEvidenceTier(q) === 'unverified_pending') continue;
    if (!qBySkill.has(q.skill_key)) qBySkill.set(q.skill_key, []);
    qBySkill.get(q.skill_key).push(q);
  }

  const revBySkill = new Map();
  const revIdToSkill = new Map();
  for (const r of revisionItems || []) {
    if (r.skill_key && SKILL_MAP[r.skill_key]) {
      revIdToSkill.set(String(r.id), r.skill_key);
      if (!revBySkill.has(r.skill_key)) revBySkill.set(r.skill_key, { total: 0, correct: 0, lapses: 0 });
      revBySkill.get(r.skill_key).lapses += Number(r.lapses || 0);
    }
  }
  for (const rv of revisionReviews || []) {
    const sk = revIdToSkill.get(String(rv.revision_item_id));
    if (!sk) continue;
    if (!revBySkill.has(sk)) revBySkill.set(sk, { total: 0, correct: 0, lapses: 0 });
    revBySkill.get(sk).total++;
    if (rv.was_correct || Number(rv.recall_grade || 0) >= 3) revBySkill.get(sk).correct++;
  }

  return SKILL_TAXONOMY.map((s) => {
    const secCanon = canonicalSectionKey(s.section);
    const items = [...(qBySkill.get(s.key) || [])].sort((a, b) =>
      String(a.logged_date || a.created_at || '').localeCompare(String(b.logged_date || b.created_at || ''))
    );

    let correct = 0, wrong = 0, skipped = 0;
    let timedC = 0, timedA = 0, untimedC = 0, untimedA = 0;
    let mockC = 0, mockA = 0, pracC = 0, pracA = 0;
    let diffWeightSum = 0, diffCorrectSum = 0;
    const times = [];
    const dates = new Set();
    const errCodes = {};
    const progression = [];
    let runningC = 0, runningA = 0;

    for (const q of items) {
      const dt = isoDateOf(q.logged_date || q.created_at);
      if (dt) dates.add(dt);
      const out = String(q.outcome || '').toLowerCase();
      if (out === 'correct') correct++;
      else if (out === 'wrong') wrong++;
      else if (out === 'skipped') skipped++;

      const t = Number(q.time_seconds || 0);
      if (t > 0) times.push(t);

      if (out === 'correct' || out === 'wrong') {
        runningA++;
        if (out === 'correct') runningC++;
        const nd = normalizeDifficulty(q.difficulty_level);
        progression.push({
          date: dt,
          attempt_no: runningA,
          cum_accuracy_pct: round1((runningC / runningA) * 100),
          outcome: out,
          source: q.mock_id ? 'mock' : 'practice',
          timed: t > 0,
          difficulty: nd || 'unrecorded'
        });

        const diffW = nd === 'advanced' ? 1.35 : nd === 'easy' ? 0.75 : 1.0;
        diffWeightSum += diffW;
        if (out === 'correct') diffCorrectSum += diffW;

        if (t > 0) {
          timedA++;
          if (out === 'correct') timedC++;
        } else {
          untimedA++;
          if (out === 'correct') untimedC++;
        }

        if (q.mock_id) {
          mockA++;
          if (out === 'correct') mockC++;
        } else {
          pracA++;
          if (out === 'correct') pracC++;
        }

        if (out === 'wrong' && q.primary_error_code) {
          errCodes[q.primary_error_code] = (errCodes[q.primary_error_code] || 0) + 1;
        }
      }
    }

    const attempts = correct + wrong;
    const distinctDates = dates.size;
    let evidenceTier = 'insufficient_evidence';
    if (attempts >= 20 && distinctDates >= 2) evidenceTier = 'provisional_mastery';
    else if (attempts >= 8) evidenceTier = 'emerging_signal';

    const alpha = PRIOR_STRENGTH * PRIOR_MEAN;
    const bayesian = attempts > 0 ? round1(((correct + alpha) / (attempts + PRIOR_STRENGTH)) * 100) : null;
    const rawAcc = pct(correct, attempts);
    const p = (bayesian ?? 50) / 100;
    const se = Math.sqrt((p * (1 - p)) / (attempts + PRIOR_STRENGTH + 1));
    const ci = round1(Math.min(48, Math.max(4, se * 196)));

    let trend = 'stable';
    const attemptedItems = items.filter((q) => q.outcome === 'correct' || q.outcome === 'wrong');
    if (attemptedItems.length >= 6) {
      const mid = Math.floor(attemptedItems.length / 2);
      const older = attemptedItems.slice(0, mid);
      const recent = attemptedItems.slice(mid);
      const oPct = (older.filter((q) => q.outcome === 'correct').length / older.length) * 100;
      const rPct = (recent.filter((q) => q.outcome === 'correct').length / recent.length) * 100;
      if (rPct - oPct >= 8) trend = 'improving';
      else if (oPct - rPct >= 8) trend = 'declining';
    }

    let statusLabel = 'Unmeasured';
    if (evidenceTier === 'insufficient_evidence') statusLabel = attempts > 0 ? 'Low Evidence' : 'Unmeasured';
    else if ((bayesian ?? 0) >= 78) statusLabel = 'Strong';
    else if ((bayesian ?? 0) >= 62) statusLabel = 'Developing';
    else statusLabel = 'Weak';

    const revStat = revBySkill.get(s.key) || { total: 0, correct: 0, lapses: 0 };
    const topErrors = Object.entries(errCodes)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([code, count]) => ({ code, label: TAXONOMY_MAP[code]?.label || code, count }));

    return {
      skill_key: s.key,
      skill_label: s.label,
      section: secCanon,
      section_label: SECTION_LABELS[secCanon] || secCanon.toUpperCase(),
      bayesian_estimate_pct: bayesian,
      raw_accuracy_pct: rawAcc,
      confidence_interval: ci,
      correct,
      wrong,
      skipped,
      attempts,
      total_logged: items.length,
      distinct_dates: distinctDates,
      evidence_tier: evidenceTier,
      status_label: statusLabel,
      difficulty_adjusted_pct: diffWeightSum > 0 ? round1((diffCorrectSum / diffWeightSum) * 100) : null,
      timed_accuracy_pct: pct(timedC, timedA),
      timed_n: timedA,
      untimed_accuracy_pct: pct(untimedC, untimedA),
      untimed_n: untimedA,
      mock_accuracy_pct: pct(mockC, mockA),
      mock_n: mockA,
      practice_accuracy_pct: pct(pracC, pracA),
      practice_n: pracA,
      retention_rate_pct: pct(revStat.correct, revStat.total),
      retention_reviews_n: revStat.total,
      retention_lapses: revStat.lapses,
      avg_time_seconds: times.length ? Math.round(mean(times)) : null,
      marks_lost_neg: round2(wrong * neg),
      marks_lost_opp: round2(wrong * opp),
      trend,
      top_error_codes: topErrors,
      progression_series: progression.slice(-40),
      linked_question_ids: items.map((q) => q.id).filter(Boolean).slice(-40)
    };
  });
}

function buildIntelligenceGraph({ questionLogs, errorLogs, skillLab, currentAffairs, marking }) {
  const pos = Number(marking?.positive ?? 1);
  const neg = Number(marking?.negative ?? 0.25);
  const opp = round2(pos + neg);

  const mkEvidence = (q) => ({
    id: q.id || null,
    date: isoDateOf(q.logged_date || q.created_at),
    label: `${q.source_name || (q.mock_id ? 'Mock' : 'Practice')} Q${q.question_number || '?'}`,
    section: canonicalSectionKey(q.section),
    outcome: q.outcome,
    error_code: q.primary_error_code || '',
    root_cause: q.root_cause || ''
  });

  // --- MODE 1: ERROR NETWORK (Confirmed root causes ONLY; full evidence records on nodes AND edges) ---
  const errNodes = new Map();
  const errEdges = new Map();
  const addErrNode = (id, label, kind, meta = {}) => {
    if (!errNodes.has(id)) {
      errNodes.set(id, { id, label, kind, weight: 0, marks_lost_opp: 0, sample_size: 0, evidence_records: [], ...meta });
    }
    return errNodes.get(id);
  };
  const addErrEdge = (source, target, relation, evRec = null, oppLoss = 0) => {
    if (!source || !target || source === target) return;
    const key = source < target ? `${source}__${target}` : `${target}__${source}`;
    if (!errEdges.has(key)) {
      errEdges.set(key, {
        id: key,
        source,
        target,
        relation,
        weight: 0,
        marks_lost_opp: 0,
        evidence_records: [],
        disclaimer: 'Observed co-occurrence / association (not proven causation)'
      });
    }
    const e = errEdges.get(key);
    e.weight += 1;
    e.marks_lost_opp = round2(e.marks_lost_opp + oppLoss);
    if (evRec && e.evidence_records.length < 30) e.evidence_records.push(evRec);
  };

  for (const q of questionLogs) {
    if (q.outcome !== 'wrong' || !q.primary_error_code) continue;
    const sec = canonicalSectionKey(q.section);
    const evRec = mkEvidence(q);
    const pId = `err:${q.primary_error_code}`;
    const pNode = addErrNode(pId, `${q.primary_error_code}`, 'error_code', {
      full_label: TAXONOMY_MAP[q.primary_error_code]?.label || q.primary_error_code,
      section: sec
    });
    pNode.weight++;
    pNode.sample_size++;
    pNode.marks_lost_opp = round2(pNode.marks_lost_opp + opp);
    if (pNode.evidence_records.length < 35) pNode.evidence_records.push(evRec);

    if (q.secondary_error_code) {
      const sId = `err:${q.secondary_error_code}`;
      const sNode = addErrNode(sId, `${q.secondary_error_code}`, 'error_code', {
        full_label: TAXONOMY_MAP[q.secondary_error_code]?.label || q.secondary_error_code,
        section: sec
      });
      sNode.weight++;
      sNode.sample_size++;
      if (sNode.evidence_records.length < 35) sNode.evidence_records.push(evRec);
      addErrEdge(pId, sId, 'Primary + Secondary co-occurrence', evRec, opp);
    }
    // P0-A: ONLY confirmed root causes create root-cause nodes/edges!
    if (isConfirmedRootCause(q.root_cause)) {
      const rcId = `rc:${q.root_cause}`;
      const rcNode = addErrNode(rcId, q.root_cause, 'root_cause', { full_label: q.root_cause });
      rcNode.weight++;
      rcNode.sample_size++;
      rcNode.marks_lost_opp = round2(rcNode.marks_lost_opp + opp);
      if (rcNode.evidence_records.length < 35) rcNode.evidence_records.push(evRec);
      addErrEdge(pId, rcId, 'Confirmed root-cause tag', evRec, opp);
    }
    if (q.skill_key && SKILL_MAP[q.skill_key]) {
      const skId = `skill:${q.skill_key}`;
      const skNode = addErrNode(skId, SKILL_MAP[q.skill_key].label, 'skill', { section: sec });
      skNode.weight++;
      skNode.sample_size++;
      if (skNode.evidence_records.length < 35) skNode.evidence_records.push(evRec);
      addErrEdge(pId, skId, 'Co-occurred in skill', evRec, opp);
    }
  }

  for (const e of errorLogs) {
    if (e.question_log_id) continue;
    const cnt = Number(e.occurrence_count || 1);
    const sec = canonicalSectionKey(e.section);
    if (!e.primary_error_code) continue;
    const evRec = {
      id: e.id || null,
      date: isoDateOf(e.error_date),
      label: `${e.source_name || 'Error Vault'} ${e.question_ref || ''}`.trim(),
      section: sec,
      outcome: 'wrong',
      error_code: e.primary_error_code,
      root_cause: e.root_cause || ''
    };
    const pId = `err:${e.primary_error_code}`;
    const pNode = addErrNode(pId, `${e.primary_error_code}`, 'error_code', {
      full_label: TAXONOMY_MAP[e.primary_error_code]?.label || e.primary_error_code,
      section: sec
    });
    pNode.weight += cnt;
    pNode.sample_size += cnt;
    pNode.marks_lost_opp = round2(pNode.marks_lost_opp + cnt * opp);
    if (pNode.evidence_records.length < 35) pNode.evidence_records.push(evRec);
    if (isConfirmedRootCause(e.root_cause)) {
      const rcId = `rc:${e.root_cause}`;
      const rcNode = addErrNode(rcId, e.root_cause, 'root_cause', { full_label: e.root_cause });
      rcNode.weight += cnt;
      rcNode.sample_size += cnt;
      if (rcNode.evidence_records.length < 35) rcNode.evidence_records.push(evRec);
      addErrEdge(pId, rcId, 'Confirmed root-cause tag', evRec, cnt * opp);
    }
    if (e.secondary_error_code) {
      const sId = `err:${e.secondary_error_code}`;
      const sNode = addErrNode(sId, `${e.secondary_error_code}`, 'error_code', {
        full_label: TAXONOMY_MAP[e.secondary_error_code]?.label || e.secondary_error_code,
        section: sec
      });
      sNode.weight += cnt;
      sNode.sample_size += cnt;
      addErrEdge(pId, sId, 'Primary + Secondary co-occurrence', evRec, cnt * opp);
    }
  }

  // --- MODE 2: SKILL NETWORK (ALL 31 SKILLS — NEVER TRUNCATED) & CROSS-SECTION WEAKNESS DISCOVERY ---
  const qBySkillRecs = new Map();
  for (const q of questionLogs) {
    if (!q.skill_key) continue;
    if (!qBySkillRecs.has(q.skill_key)) qBySkillRecs.set(q.skill_key, []);
    if (qBySkillRecs.get(q.skill_key).length < 30) qBySkillRecs.get(q.skill_key).push(mkEvidence(q));
  }

  const skNodes = skillLab.map((s) => ({
    id: `skill:${s.skill_key}`,
    label: s.skill_label,
    full_label: `${s.skill_label} (${s.section.toUpperCase()})`,
    kind: 'skill',
    section: s.section,
    weight: Math.max(1, s.attempts),
    measured: s.attempts > 0,
    bayesian_estimate_pct: s.bayesian_estimate_pct,
    status_label: s.status_label,
    sample_size: s.attempts,
    marks_lost_opp: s.marks_lost_opp,
    evidence_records: qBySkillRecs.get(s.skill_key) || []
  }));

  const skEdges = [];
  const crossSectionDiscoveries = [];
  const skillRootCauses = new Map();
  for (const q of questionLogs) {
    if (q.outcome !== 'wrong' || !q.skill_key) continue;
    if (!isConfirmedRootCause(q.root_cause)) continue; // P0-A: Never build false cross-section links from 'Not sure'!
    const rc = String(q.root_cause).trim();
    if (!skillRootCauses.has(rc)) skillRootCauses.set(rc, new Map());
    const m = skillRootCauses.get(rc);
    if (!m.has(q.skill_key)) m.set(q.skill_key, []);
    m.get(q.skill_key).push(mkEvidence(q));
  }

  for (const [rc, skillRecMap] of skillRootCauses.entries()) {
    const entries = [...skillRecMap.entries()];
    if (entries.length < 2) continue;
    const sectionsTouched = new Set(entries.map(([sk]) => canonicalSectionKey(SKILL_MAP[sk]?.section)));
    if (sectionsTouched.size >= 2) {
      crossSectionDiscoveries.push({
        shared_factor: rc,
        sections: [...sectionsTouched],
        skills: entries.map(([sk, recs]) => ({
          skill_key: sk,
          skill_label: SKILL_MAP[sk]?.label || sk,
          section: canonicalSectionKey(SKILL_MAP[sk]?.section),
          count: recs.length
        })),
        total_occurrences: entries.reduce((s, [, recs]) => s + recs.length, 0),
        evidence_records: entries.flatMap(([, recs]) => recs),
        note: `Observed association: confirmed root cause "${rc}" appeared in wrong answers across ${sectionsTouched.size} sections (${[...sectionsTouched].map((x) => x.toUpperCase()).join(', ')}).`
      });
    }
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [a, recsA] = entries[i];
        const [b, recsB] = entries[j];
        skEdges.push({
          id: `sk_${a}__${b}__${rc}`,
          source: `skill:${a}`,
          target: `skill:${b}`,
          relation: `Shared confirmed root cause: ${rc}`,
          weight: Math.min(recsA.length, recsB.length),
          cross_section: canonicalSectionKey(SKILL_MAP[a]?.section) !== canonicalSectionKey(SKILL_MAP[b]?.section),
          evidence_records: [...recsA, ...recsB],
          disclaimer: 'Observed co-occurrence across confirmed root causes (not proven causation)'
        });
      }
    }
  }

  // --- MODE 3: ENHANCED GK KNOWLEDGE NETWORK (Theme -> Event/Headline -> Connected Topics -> GK Errors -> Recall) ---
  const gkNodesMap = new Map();
  const gkEdges = [];
  const addGkNode = (id, label, kind, meta = {}) => {
    if (!gkNodesMap.has(id)) gkNodesMap.set(id, { id, label, kind, weight: 0, sample_size: 0, evidence_records: [], ...meta });
    return gkNodesMap.get(id);
  };
  for (const ca of currentAffairs || []) {
    const tId = `theme:${ca.theme || 'General'}`;
    const tNode = addGkNode(tId, ca.theme || 'General', 'gk_theme', { recall_attempts: 0, recall_correct: 0 });
    tNode.weight++;
    tNode.sample_size++;
    tNode.recall_attempts += Number(ca.recall_attempts || 0);
    tNode.recall_correct += Number(ca.recall_correct || 0);

    const evLabel = String(ca.headline || 'GK Event').slice(0, 42);
    const evId = `event:${ca.id || evLabel.toLowerCase()}`;
    const evNode = addGkNode(evId, evLabel, 'gk_event', {
      full_label: ca.headline || evLabel,
      recall_pct: pct(Number(ca.recall_correct || 0), Number(ca.recall_attempts || 0))
    });
    evNode.weight = Math.max(1, Number(ca.recall_attempts || 1));
    evNode.sample_size = Number(ca.recall_attempts || 1);
    const caRec = { id: ca.id, date: isoDateOf(ca.published_date || ca.event_date), label: ca.headline || evLabel, section: 'gk', outcome: `Recall ${ca.recall_correct || 0}/${ca.recall_attempts || 0}`, error_code: '' };
    evNode.evidence_records.push(caRec);
    tNode.evidence_records.push(caRec);

    gkEdges.push({
      id: `${tId}__${evId}`,
      source: tId,
      target: evId,
      relation: 'Theme → Current Affairs Event',
      weight: 1,
      evidence_records: [caRec],
      disclaimer: 'Archive link from Current Affairs'
    });

    const topics = Array.isArray(ca.connected_topics) ? ca.connected_topics : [];
    for (const top of topics.slice(0, 4)) {
      const topStr = String(top || '').trim();
      if (!topStr) continue;
      const topId = `topic:${topStr.toLowerCase()}`;
      const topNode = addGkNode(topId, topStr, 'gk_topic');
      topNode.weight++;
      topNode.sample_size++;
      topNode.evidence_records.push(caRec);
      gkEdges.push({
        id: `${evId}__${topId}`,
        source: evId,
        target: topId,
        relation: 'Connected Institution / Policy / Provision',
        weight: 1,
        evidence_records: [caRec],
        disclaimer: 'Topic link from Current Affairs archive'
      });
    }
  }
  for (const q of questionLogs.filter((x) => canonicalSectionKey(x.section) === 'gk' && x.outcome === 'wrong' && x.primary_error_code)) {
    const evRec = mkEvidence(q);
    const eId = `gkerr:${q.primary_error_code}`;
    const eNode = addGkNode(eId, q.primary_error_code, 'error_code', {
      full_label: TAXONOMY_MAP[q.primary_error_code]?.label || q.primary_error_code
    });
    eNode.weight++;
    eNode.sample_size++;
    eNode.evidence_records.push(evRec);
    if (q.topic_key) {
      const topId = `topic:${String(q.topic_key).toLowerCase()}`;
      const tn = addGkNode(topId, q.topic_key, 'gk_topic');
      tn.weight++;
      tn.evidence_records.push(evRec);
      gkEdges.push({ id: `${eId}__${topId}`, source: eId, target: topId, relation: 'Observed GK error on topic', weight: 1, evidence_records: [evRec], disclaimer: 'Observed association' });
    }
  }

  return {
    error_network: {
      nodes: [...errNodes.values()].sort((a, b) => b.weight - a.weight),
      edges: [...errEdges.values()].sort((a, b) => b.weight - a.weight)
    },
    skill_network: {
      nodes: skNodes, // ALL 31 skills!
      edges: skEdges.sort((a, b) => b.weight - a.weight),
      cross_section_discoveries: crossSectionDiscoveries.sort((a, b) => b.total_occurrences - a.total_occurrences)
    },
    gk_network: {
      nodes: [...gkNodesMap.values()].sort((a, b) => b.weight - a.weight),
      edges: gkEdges
    }
  };
}

function buildErrorInvestigationMatrix({ questionLogs, errorLogs, revisionItems, marking }) {
  const pos = Number(marking?.positive ?? 1);
  const neg = Number(marking?.negative ?? 0.25);
  const opp = round2(pos + neg);
  const byCode = new Map();

  let confirmedRootCount = 0;
  let unclassifiedRootCount = 0;

  const ensure = (code) => {
    if (!byCode.has(code)) {
      byCode.set(code, {
        code,
        label: TAXONOMY_MAP[code]?.label || code,
        family: TAXONOMY_MAP[code]?.family || code.slice(0, 2),
        occurrences: 0,
        marks_lost_neg: 0,
        marks_lost_opp: 0,
        repeated_count: 0,
        sections: {},
        skills: {},
        root_causes: {},
        unclassified_root_count: 0,
        statuses: {},
        times: [],
        first_seen: null,
        last_seen: null,
        resolved_days: [],
        question_ids: [],
        error_log_ids: []
      });
    }
    return byCode.get(code);
  };

  for (const q of questionLogs) {
    if (q.outcome !== 'wrong' || !q.primary_error_code) continue;
    const b = ensure(q.primary_error_code);
    b.occurrences += 1;
    b.marks_lost_neg = round2(b.marks_lost_neg + neg);
    b.marks_lost_opp = round2(b.marks_lost_opp + opp);
    const sec = canonicalSectionKey(q.section);
    b.sections[sec] = (b.sections[sec] || 0) + 1;
    if (q.skill_key) b.skills[q.skill_key] = (b.skills[q.skill_key] || 0) + 1;
    if (isConfirmedRootCause(q.root_cause)) {
      b.root_causes[q.root_cause] = (b.root_causes[q.root_cause] || 0) + 1;
      confirmedRootCount++;
    } else {
      b.unclassified_root_count++;
      unclassifiedRootCount++;
    }
    const dt = isoDateOf(q.logged_date || q.created_at);
    if (dt) {
      if (!b.first_seen || dt < b.first_seen) b.first_seen = dt;
      if (!b.last_seen || dt > b.last_seen) b.last_seen = dt;
    }
    if (Number(q.time_seconds || 0) > 0) b.times.push(Number(q.time_seconds));
    if (q.id) b.question_ids.push(q.id);
  }

  // Error lifecycle metrics
  const lifecycle = { new_count: 0, diagnosed_count: 0, monitoring_count: 0, resolved_count: 0, reopened_count: 0, avg_days_to_resolve: null };
  const allResolveDays = [];

  for (const e of errorLogs) {
    const st = String(e.status || 'New');
    if (st === 'New') lifecycle.new_count++;
    else if (st === 'Action Taken' || st === 'Under Investigation' || st === 'Diagnosed') lifecycle.diagnosed_count++;
    else if (st === 'Monitoring') lifecycle.monitoring_count++;
    else if (st === 'Resolved') {
      lifecycle.resolved_count++;
      const d = daysBetween(e.error_date, e.resolved_at || e.updated_at || e.error_date);
      if (d !== null) allResolveDays.push(d);
    } else if (st === 'Reopened') lifecycle.reopened_count++;

    if (!e.primary_error_code) continue;
    const b = ensure(e.primary_error_code);
    const cnt = Number(e.occurrence_count || 1);
    if (!e.question_log_id) {
      b.occurrences += cnt;
      b.marks_lost_neg = round2(b.marks_lost_neg + cnt * neg);
      b.marks_lost_opp = round2(b.marks_lost_opp + cnt * opp);
      if (isConfirmedRootCause(e.root_cause)) {
        b.root_causes[e.root_cause] = (b.root_causes[e.root_cause] || 0) + cnt;
        confirmedRootCount += cnt;
      } else {
        b.unclassified_root_count += cnt;
        unclassifiedRootCount += cnt;
      }
    }
    if (e.is_repeated || e.status === 'Reopened' || cnt >= 2) b.repeated_count += cnt;
    const sec = canonicalSectionKey(e.section);
    b.sections[sec] = (b.sections[sec] || 0) + (e.question_log_id ? 0 : cnt);
    b.statuses[st] = (b.statuses[st] || 0) + 1;
    const dt = isoDateOf(e.error_date);
    if (dt) {
      if (!b.first_seen || dt < b.first_seen) b.first_seen = dt;
      if (!b.last_seen || dt > b.last_seen) b.last_seen = dt;
    }
    if (st === 'Resolved') {
      const d = daysBetween(e.error_date, e.updated_at || e.error_date);
      if (d !== null) b.resolved_days.push(d);
    }
    if (e.id) b.error_log_ids.push(e.id);
  }
  lifecycle.avg_days_to_resolve = allResolveDays.length ? round1(mean(allResolveDays)) : null;
  lifecycle.revised_cards_count = (revisionItems || []).filter((r) => r.item_type === 'error_fix' || r.source_entity_type === 'error_log').length;

  const matrix = [...byCode.values()]
    .map((b) => ({
      code: b.code,
      label: b.label,
      family: b.family,
      occurrences: b.occurrences,
      marks_lost_neg: b.marks_lost_neg,
      marks_lost_opp: b.marks_lost_opp,
      recurrence_rate_pct: pct(b.repeated_count, b.occurrences) ?? 0,
      top_sections: Object.entries(b.sections).sort((a, b2) => b2[1] - a[1]).map(([k, v]) => ({ key: k, count: v })),
      top_skills: Object.entries(b.skills).sort((a, b2) => b2[1] - a[1]).slice(0, 3).map(([k, v]) => ({ key: k, label: SKILL_MAP[k]?.label || k, count: v })),
      top_root_causes: Object.entries(b.root_causes).sort((a, b2) => b2[1] - a[1]).slice(0, 3).map(([k, v]) => ({ label: k, count: v })),
      unclassified_root_count: b.unclassified_root_count,
      statuses: b.statuses,
      first_seen: b.first_seen,
      last_seen: b.last_seen,
      avg_days_to_resolve: b.resolved_days.length ? round1(mean(b.resolved_days)) : null,
      avg_time_seconds: b.times.length ? Math.round(mean(b.times)) : null,
      question_ids: b.question_ids.slice(-30),
      error_log_ids: b.error_log_ids.slice(-30)
    }))
    .sort((a, b) => b.marks_lost_opp - a.marks_lost_opp);

  return {
    matrix,
    lifecycle,
    confirmed_root_cause_count: confirmedRootCount,
    unclassified_root_cause_count: unclassifiedRootCount
  };
}

function buildPriorityEngine({ skillLab, errorMatrix, graph }) {
  const candidates = [];
  const crossSkillSet = new Set();
  for (const d of graph.skill_network.cross_section_discoveries || []) {
    for (const sk of d.skills || []) crossSkillSet.add(sk.skill_key);
  }

  for (const s of skillLab) {
    if (s.attempts === 0) continue;
    const spillover = crossSkillSet.has(s.skill_key) ? 1.25 : 1.0;
    const evFactor = s.evidence_tier === 'provisional_mastery' ? 1.0 : s.evidence_tier === 'emerging_signal' ? 0.8 : 0.5;
    const gap = Math.max(0, 85 - (s.bayesian_estimate_pct ?? 50));
    const fixability = s.trend === 'declining' ? 1.2 : 1.0;
    const score = round1((s.marks_lost_opp * 3.0 + gap * 0.45) * spillover * evFactor * fixability);
    candidates.push({
      target_type: 'skill',
      target_key: s.skill_key,
      title: s.skill_label,
      section: s.section,
      priority_score: score,
      factors: {
        marks_lost_opp: s.marks_lost_opp,
        marks_lost_neg: s.marks_lost_neg,
        recurrence_signal: s.wrong,
        cross_section_spillover: spillover > 1,
        evidence_tier: s.evidence_tier,
        sample_size: s.attempts,
        leverage_note: s.timed_accuracy_pct !== null && s.untimed_accuracy_pct !== null && s.untimed_accuracy_pct - s.timed_accuracy_pct >= 12
          ? 'High leverage: untimed accuracy beats timed accuracy — speed/pressure fix.'
          : s.marks_lost_opp >= 5
            ? `High mark recovery: -${s.marks_lost_neg} neg penalty (-${s.marks_lost_opp} wrong-to-correct potential).`
            : 'Moderate leverage — build sample size with targeted drills.'
      }
    });
  }

  for (const e of errorMatrix.slice(0, 8)) {
    const secCount = e.top_sections.length;
    const spillover = secCount >= 2 ? 1.3 : 1.0;
    const evFactor = e.occurrences >= 5 ? 1.0 : e.occurrences >= 3 ? 0.75 : 0.5;
    const score = round1((e.marks_lost_opp * 3.2 + e.recurrence_rate_pct * 0.2) * spillover * evFactor);
    candidates.push({
      target_type: 'error_code',
      target_key: e.code,
      title: `${e.code} — ${e.label}`,
      section: e.top_sections[0]?.key || 'universal',
      priority_score: score,
      factors: {
        marks_lost_opp: e.marks_lost_opp,
        marks_lost_neg: e.marks_lost_neg,
        recurrence_signal: `${e.recurrence_rate_pct}% repeat (${e.occurrences}x)`,
        cross_section_spillover: secCount >= 2,
        evidence_tier: e.occurrences >= 5 ? 'strong' : 'developing',
        sample_size: e.occurrences,
        leverage_note: secCount >= 2
          ? `Spans ${secCount} sections — fixing this unlocks cross-section score gains.`
          : `Cost -${e.marks_lost_neg} neg penalty (-${e.marks_lost_opp} wrong-to-correct potential).`
      }
    });
  }

  return candidates.sort((a, b) => b.priority_score - a.priority_score).slice(0, 8);
}

function buildExamExecution({ questionLogs, compMocks, skillLab }) {
  const buckets = [
    { key: '<30s', min: 1, max: 29, c: 0, a: 0, times: [] },
    { key: '30-60s', min: 30, max: 60, c: 0, a: 0, times: [] },
    { key: '61-90s', min: 61, max: 90, c: 0, a: 0, times: [] },
    { key: '91-120s', min: 91, max: 120, c: 0, a: 0, times: [] },
    { key: '>120s', min: 121, max: 99999, c: 0, a: 0, times: [] }
  ];
  const diffStats = {
    easy: { label: 'Easy', c: 0, w: 0, s: 0, times: [] },
    standard: { label: 'Standard', c: 0, w: 0, s: 0, times: [] },
    advanced: { label: 'Advanced', c: 0, w: 0, s: 0, times: [] },
    unrecorded: { label: 'Unrecorded', c: 0, w: 0, s: 0, times: [] }
  };
  const confMatrix = {
    high: { level: 'High', correct: 0, wrong: 0, skipped: 0 },
    medium: { level: 'Medium', correct: 0, wrong: 0, skipped: 0 },
    low: { level: 'Low / Guessed', correct: 0, wrong: 0, skipped: 0 }
  };
  let unrecordedConfidence = 0;

  // Attempt & Skipping Intelligence (Priority 3)
  let riskyWrongLowConf = 0;
  let guessedCorrectLowConf = 0;
  let highConfWrong = 0;
  let skippedTotal = 0;
  let skippedTimedSec = [];
  let wrongTimedSec = [];
  let rightTimedSec = [];

  const orderBuckets = {
    early: { label: 'Early (1–40)', c: 0, a: 0 },
    mid: { label: 'Middle (41–80)', c: 0, a: 0 },
    late: { label: 'Late (81+)', c: 0, a: 0 }
  };
  let answerChangeStats = { recorded: 0, kept_right: 0, changed_to_right: 0, changed_to_wrong: 0, changed_wrong_to_wrong: 0 };

  for (const q of questionLogs) {
    if (classifyEvidenceTier(q) === 'unverified_pending') continue;
    const out = String(q.outcome || '').toLowerCase();
    const t = Number(q.time_seconds || 0);
    if (t > 0) {
      if (out === 'correct') rightTimedSec.push(t);
      else if (out === 'wrong') wrongTimedSec.push(t);
      else if (out === 'skipped') skippedTimedSec.push(t);
    }
    if (out === 'skipped') skippedTotal++;

    if (t > 0 && (out === 'correct' || out === 'wrong')) {
      const b = buckets.find((x) => t >= x.min && t <= x.max);
      if (b) {
        b.a++;
        if (out === 'correct') b.c++;
        b.times.push(t);
      }
    }

    const dk = normalizeDifficulty(q.difficulty_level) || 'unrecorded';
    if (out === 'correct') diffStats[dk].c++;
    else if (out === 'wrong') diffStats[dk].w++;
    else if (out === 'skipped') diffStats[dk].s++;
    if (t > 0) diffStats[dk].times.push(t);

    const cl = String(q.confidence_level || '').toLowerCase();
    if (['high', 'medium', 'low'].includes(cl)) {
      if (out === 'correct') {
        confMatrix[cl].correct++;
        if (cl === 'low') guessedCorrectLowConf++;
      } else if (out === 'wrong') {
        confMatrix[cl].wrong++;
        if (cl === 'low') riskyWrongLowConf++;
        if (cl === 'high') highConfWrong++;
      } else if (out === 'skipped') {
        confMatrix[cl].skipped++;
      }
    } else if (out === 'correct' || out === 'wrong') {
      unrecordedConfidence++;
    }

    const posNo = Number(q.response_order || q.question_number || 0);
    if (posNo > 0 && (out === 'correct' || out === 'wrong')) {
      const ob = posNo <= 40 ? orderBuckets.early : posNo <= 80 ? orderBuckets.mid : orderBuckets.late;
      ob.a++;
      if (out === 'correct') ob.c++;
    }

    if (q.first_selected_option && q.selected_option && q.correct_option) {
      answerChangeStats.recorded++;
      const first = String(q.first_selected_option).toUpperCase();
      const fin = String(q.selected_option).toUpperCase();
      const corr = String(q.correct_option).toUpperCase();
      if (first === fin && fin === corr) answerChangeStats.kept_right++;
      else if (first !== fin && fin === corr) answerChangeStats.changed_to_right++;
      else if (first !== fin && first === corr) answerChangeStats.changed_to_wrong++;
      else if (first !== fin) answerChangeStats.changed_wrong_to_wrong++;
    }
  }

  return {
    speed_frontier: buckets.map((b) => ({
      bucket: b.key,
      avg_seconds: b.times.length ? Math.round(mean(b.times)) : null,
      accuracy_pct: pct(b.c, b.a),
      attempts: b.a
    })),
    skill_speed_scatter: skillLab
      .filter((s) => s.avg_time_seconds !== null && s.raw_accuracy_pct !== null)
      .map((s) => ({
        skill_key: s.skill_key,
        label: s.skill_label,
        section: s.section,
        x: s.avg_time_seconds,
        y: s.raw_accuracy_pct,
        n: s.attempts
      })),
    difficulty_vs_accuracy: Object.entries(diffStats).map(([key, v]) => ({
      level: key,
      label: v.label,
      correct: v.c,
      wrong: v.w,
      skipped: v.s,
      attempts: v.c + v.w,
      accuracy_pct: pct(v.c, v.c + v.w),
      avg_seconds: v.times.length ? Math.round(mean(v.times)) : null
    })),
    observed_confidence_matrix: Object.values(confMatrix).map((c) => ({
      ...c,
      attempts: c.correct + c.wrong,
      accuracy_pct: pct(c.correct, c.correct + c.wrong)
    })),
    unrecorded_confidence_count: unrecordedConfidence,
    attempt_vs_accuracy: compMocks.map((m) => ({
      id: m.id,
      name: m.name,
      date: isoDateOf(m.mock_date),
      attempt_rate: Number(m.attempt_rate || 0),
      accuracy: Number(m.accuracy || 0),
      net_score: Number(m.net_score || 0)
    })),
    attempt_skipping_intelligence: {
      risky_wrong_low_conf: riskyWrongLowConf,
      guessed_correct_low_conf: guessedCorrectLowConf,
      high_conf_blindspots: highConfWrong,
      skipped_total: skippedTotal,
      avg_right_sec: rightTimedSec.length ? Math.round(mean(rightTimedSec)) : null,
      avg_wrong_sec: wrongTimedSec.length ? Math.round(mean(wrongTimedSec)) : null,
      avg_skipped_sec: skippedTimedSec.length ? Math.round(mean(skippedTimedSec)) : null
    },
    question_order: Object.values(orderBuckets).map((o) => ({
      label: o.label,
      attempts: o.a,
      accuracy_pct: pct(o.c, o.a)
    })),
    first_vs_final: answerChangeStats
  };
}

function buildPassageIntelligence({ questionLogs, practiceFingerprints, marking }) {
  const pos = Number(marking?.positive ?? 1);
  const neg = Number(marking?.negative ?? 0.25);
  const opp = round2(pos + neg);

  const fpByTitle = new Map();
  for (const fp of practiceFingerprints || []) {
    if (fp.title) fpByTitle.set(String(fp.title).toLowerCase(), fp);
    if (fp.theme_topic) fpByTitle.set(String(fp.theme_topic).toLowerCase(), fp);
  }

  const byPassage = new Map();
  let unlinkedPassageQuestions = 0;
  const posDecay = { 1: { c: 0, a: 0 }, 2: { c: 0, a: 0 }, 3: { c: 0, a: 0 }, 4: { c: 0, a: 0 }, 5: { c: 0, a: 0 } };
  const distractorCodes = new Set(['EN01', 'EN03', 'EN10', 'EN14', 'LR03', 'LR05', 'LR16', 'LE03', 'LE04', 'EX02', 'EX09', 'EX10']);
  const distractorCounts = {};

  for (const q of questionLogs) {
    if (classifyEvidenceTier(q) === 'unverified_pending') continue;
    // P1-H: Require explicit passage_ref — NEVER merge unrelated passages under generic source_name!
    const pRef = String(q.passage_ref || '').trim();
    if (!pRef) {
      unlinkedPassageQuestions++;
      continue;
    }
    const sec = canonicalSectionKey(q.section);
    const key = `${sec}::${pRef.toLowerCase()}`;
    if (!byPassage.has(key)) {
      const cleanName = pRef.replace(/^passage:/i, '');
      const fp = fpByTitle.get(cleanName.toLowerCase()) || null;
      byPassage.set(key, {
        passage_ref: pRef,
        display_name: q.source_name && pRef.startsWith('passage:') ? `${q.source_name} (${cleanName.slice(0, 12)})` : cleanName,
        section: sec,
        theme: q.topic_key || fp?.theme_topic || '',
        word_count: q.passage_word_count !== undefined && q.passage_word_count !== null ? Number(q.passage_word_count) : (fp?.word_count ? Number(fp.word_count) : null),
        read_seconds: q.passage_read_seconds !== undefined && q.passage_read_seconds !== null ? Number(q.passage_read_seconds) : null,
        questions: [],
        correct: 0,
        wrong: 0,
        skipped: 0,
        total_time: 0,
        timed_count: 0,
        error_codes: {},
        question_ids: []
      });
    }
    const p = byPassage.get(key);
    p.questions.push(q);
    if (q.outcome === 'correct') p.correct++;
    else if (q.outcome === 'wrong') p.wrong++;
    else if (q.outcome === 'skipped') p.skipped++;
    if (Number(q.time_seconds || 0) > 0) {
      p.total_time += Number(q.time_seconds);
      p.timed_count++;
    }
    if (q.passage_word_count !== undefined && q.passage_word_count !== null && p.word_count === null) {
      p.word_count = Number(q.passage_word_count);
    }
    if (q.passage_read_seconds !== undefined && q.passage_read_seconds !== null && p.read_seconds === null) {
      p.read_seconds = Number(q.passage_read_seconds);
    }
    if (q.outcome === 'wrong' && q.primary_error_code) {
      p.error_codes[q.primary_error_code] = (p.error_codes[q.primary_error_code] || 0) + 1;
      if (distractorCodes.has(q.primary_error_code)) {
        distractorCounts[q.primary_error_code] = (distractorCounts[q.primary_error_code] || 0) + 1;
      }
    }
    if (q.id) p.question_ids.push(q.id);
  }

  const register = [...byPassage.values()].map((p) => {
    const sortedQs = [...p.questions].sort((a, b) => Number(a.question_number || 0) - Number(b.question_number || 0));
    sortedQs.forEach((q, idx) => {
      const slot = Math.min(5, idx + 1);
      if (q.outcome === 'correct' || q.outcome === 'wrong') {
        posDecay[slot].a++;
        if (q.outcome === 'correct') posDecay[slot].c++;
      }
    });
    const att = p.correct + p.wrong;
    const wpm = p.word_count && p.read_seconds && p.read_seconds > 0 ? Math.round((p.word_count / p.read_seconds) * 60) : null;
    return {
      passage_ref: p.passage_ref,
      display_name: p.display_name,
      section: p.section,
      theme: p.theme,
      word_count: p.word_count,
      read_seconds: p.read_seconds,
      reading_wpm: wpm,
      questions_count: p.questions.length,
      correct: p.correct,
      wrong: p.wrong,
      skipped: p.skipped,
      accuracy_pct: pct(p.correct, att),
      marks_lost_opp: round2(p.wrong * opp),
      avg_q_seconds: p.timed_count > 0 ? Math.round(p.total_time / p.timed_count) : null,
      top_error_codes: Object.entries(p.error_codes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([code, count]) => ({ code, count })),
      question_ids: p.question_ids
    };
  }).sort((a, b) => b.marks_lost_opp - a.marks_lost_opp);

  const positionDecay = [1, 2, 3, 4, 5].map((slot) => ({
    position: slot === 5 ? 'Q5+' : `Q${slot}`,
    attempts: posDecay[slot].a,
    accuracy_pct: pct(posDecay[slot].c, posDecay[slot].a)
  }));

  const distractorIntelligence = Object.entries(distractorCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([code, count]) => ({
      code,
      label: TAXONOMY_MAP[code]?.label || code,
      count,
      marks_lost_opp: round2(count * opp)
    }));

  return {
    register,
    unlinked_passage_questions: unlinkedPassageQuestions,
    position_decay: positionDecay,
    distractor_intelligence: distractorIntelligence,
    fingerprints_count: (practiceFingerprints || []).length
  };
}

function buildRetentionIntelligence({ revisionItems, revisionReviews, questionLogs, errorLogs, errorOccurrences, currentAffairs, todayIso }) {
  const itemById = new Map((revisionItems || []).map((r) => [String(r.id), r]));
  const buckets = [
    { key: '1d', label: '0–1d', min: 0, max: 1, c: 0, t: 0 },
    { key: '3d', label: '2–3d', min: 2, max: 3, c: 0, t: 0 },
    { key: '7d', label: '4–7d', min: 4, max: 7, c: 0, t: 0 },
    { key: '14d', label: '8–14d', min: 8, max: 14, c: 0, t: 0 },
    { key: '30d+', label: '15–30d+', min: 15, max: 99999, c: 0, t: 0 }
  ];

  // P1-F: Group reviews by item & sort chronologically to compute ACTUAL ELAPSED DAYS!
  const reviewsByItemSorted = new Map();
  for (const rv of revisionReviews || []) {
    const iid = String(rv.revision_item_id || 'orphan');
    if (!reviewsByItemSorted.has(iid)) reviewsByItemSorted.set(iid, []);
    reviewsByItemSorted.get(iid).push(rv);
  }

  let actualTimestampCount = 0;
  let scheduledFallbackCount = 0;
  const reviewsByItem = new Map();
  const bySkill = new Map();
  const reviewedErrorEvents = []; // { section, code, skill_key, review_date }

  for (const [iid, list] of reviewsByItemSorted.entries()) {
    list.sort((a, b) => String(a.review_date || a.created_at || '').localeCompare(String(b.review_date || b.created_at || '')));
    const item = itemById.get(iid);
    let prevDate = item ? isoDateOf(item.created_at) : '';

    for (const rv of list) {
      const rvDate = isoDateOf(rv.review_date || rv.created_at);
      let elapsed = null;
      if (prevDate && rvDate) {
        elapsed = daysBetween(prevDate, rvDate);
        actualTimestampCount++;
      } else {
        elapsed = Number(rv.prev_interval_days ?? 1);
        scheduledFallbackCount++;
      }
      if (rvDate) prevDate = rvDate;

      const ok = Boolean(rv.was_correct) || Number(rv.recall_grade ?? rv.quality ?? 0) >= 3;
      const b = buckets.find((x) => elapsed >= x.min && elapsed <= x.max) || buckets[0];
      b.t++;
      if (ok) b.c++;

      if (!reviewsByItem.has(iid)) reviewsByItem.set(iid, { total: 0, correct: 0 });
      reviewsByItem.get(iid).total++;
      if (ok) reviewsByItem.get(iid).correct++;

      if (item?.skill_key) {
        if (!bySkill.has(item.skill_key)) {
          bySkill.set(item.skill_key, { skill_key: item.skill_key, skill_label: SKILL_MAP[item.skill_key]?.label || item.skill_key, total: 0, forgotten: 0, lapses: 0 });
        }
        const sk = bySkill.get(item.skill_key);
        sk.total++;
        if (!ok) sk.forgotten++;
      }
      if (item && (item.item_type === 'error_fix' || item.source_entity_type === 'error_log') && rvDate) {
        const linkedErr = (errorLogs || []).find((e) => item.source_entity_id && String(e.id) === String(item.source_entity_id));
        reviewedErrorEvents.push({
          section: canonicalSectionKey(item.section),
          skill_key: item.skill_key || null,
          source_ref: item.source_ref || '',
          source_entity_id: item.source_entity_id || null,
          error_code: item.error_code || linkedErr?.primary_error_code || linkedErr?.error_code || '',
          review_date: rvDate
        });
      }
    }
  }

  for (const item of revisionItems || []) {
    if (item.skill_key) {
      if (!bySkill.has(item.skill_key)) {
        bySkill.set(item.skill_key, { skill_key: item.skill_key, skill_label: SKILL_MAP[item.skill_key]?.label || item.skill_key, total: 0, forgotten: 0, lapses: 0 });
      }
      bySkill.get(item.skill_key).lapses += Number(item.lapses || 0);
    }
  }

  // P1-D: Deduplicated Post-Revision Error Recurrence (strictly separates confirmed same-error code vs same-skill occurrence;
  // each unique subsequent wrong question is matched at most once to its most recent prior review event!)
  const sortedReviews = [...reviewedErrorEvents].sort((a, b) => a.review_date.localeCompare(b.review_date));
  const usedConfirmedQIds = new Set();
  const usedSameSkillQIds = new Set();
  let confirmedSameErrorEligible = 0;
  let confirmedSameErrorRecurred = 0;
  let sameSkillEligible = 0;
  let sameSkillOccurred = 0;

  for (const revEv of sortedReviews) {
    const targetCode = String(revEv.error_code || revEv.source_ref || '').trim().toUpperCase();
    const hasExplicitErrorCode = /^[A-Z]{2,4}\d{2}$/.test(targetCode) || Boolean(revEv.source_entity_id);
    if (hasExplicitErrorCode) {
      confirmedSameErrorEligible++;
      const matched = (questionLogs || []).find((q, idx) => {
        if (q.outcome !== 'wrong') return false;
        const qId = String(q.id || `qidx_${idx}`);
        if (usedConfirmedQIds.has(qId)) return false;
        const qd = isoDateOf(q.logged_date || q.created_at);
        if (!qd || qd <= revEv.review_date) return false;
        const qCode = String(q.primary_error_code || '').trim().toUpperCase();
        if (qCode && targetCode && (qCode === targetCode || targetCode.includes(qCode))) {
          return true;
        }
        return false;
      });
      if (matched) {
        usedConfirmedQIds.add(String(matched.id || 'matched'));
        confirmedSameErrorRecurred++;
      }
    }
    if (revEv.skill_key) {
      sameSkillEligible++;
      const matchedSkill = (questionLogs || []).find((q, idx) => {
        if (q.outcome !== 'wrong') return false;
        const qId = String(q.id || `qidx_${idx}`);
        if (usedSameSkillQIds.has(qId)) return false;
        const qd = isoDateOf(q.logged_date || q.created_at);
        if (!qd || qd <= revEv.review_date) return false;
        return q.skill_key === revEv.skill_key;
      });
      if (matchedSkill) {
        usedSameSkillQIds.add(String(matchedSkill.id || 'matched'));
        sameSkillOccurred++;
      }
    }
  }

  const revisedErrorItems = (revisionItems || []).filter((r) => r.item_type === 'error_fix' || r.source_entity_type === 'error_log');
  const lapsedRevisedErrors = revisedErrorItems.filter((r) => Number(r.lapses || 0) > 0).length;

  const register = (revisionItems || []).map((r) => {
    const rs = reviewsByItem.get(String(r.id)) || { total: 0, correct: 0 };
    const isOverdue = String(r.due_date || todayIso) < todayIso;
    return {
      id: r.id,
      section: canonicalSectionKey(r.section),
      skill_key: r.skill_key,
      skill_label: r.skill_key ? (SKILL_MAP[r.skill_key]?.label || r.skill_key) : 'General',
      item_type: r.item_type || 'concept',
      prompt: String(r.prompt || '').slice(0, 120),
      due_date: r.due_date,
      is_overdue: isOverdue,
      interval_days: Number(r.interval_days || 1),
      ease_factor: Number(r.ease_factor || 2.5),
      lapses: Number(r.lapses || 0),
      reviews_n: rs.total,
      recall_pct: pct(rs.correct, rs.total),
      state: r.state || 'active'
    };
  });

  const gkByTheme = {};
  let gkAtt = 0, gkCorr = 0, gkOverdue = 0;
  for (const ca of currentAffairs || []) {
    const th = ca.theme || 'General';
    if (!gkByTheme[th]) gkByTheme[th] = { theme: th, items: 0, attempts: 0, correct: 0 };
    gkByTheme[th].items++;
    gkByTheme[th].attempts += Number(ca.recall_attempts || 0);
    gkByTheme[th].correct += Number(ca.recall_correct || 0);
    gkAtt += Number(ca.recall_attempts || 0);
    gkCorr += Number(ca.recall_correct || 0);
    if (ca.revision_due_date && String(ca.revision_due_date) < todayIso) gkOverdue++;
  }

  return {
    total_reviews: (revisionReviews || []).length,
    elapsed_basis: {
      actual_timestamps_n: actualTimestampCount,
      scheduled_fallback_n: scheduledFallbackCount
    },
    retention_curve: buckets.map((b) => ({
      bucket: b.key,
      label: b.label,
      reviews: b.t,
      retention_pct: pct(b.c, b.t)
    })),
    forgetting_by_skill: [...bySkill.values()]
      .map((s) => ({ ...s, forgetting_rate_pct: pct(s.forgotten, s.total) }))
      .sort((a, b) => (b.forgetting_rate_pct ?? -1) - (a.forgetting_rate_pct ?? -1))
      .slice(0, 15),
    confirmed_same_error_recurrence_pct: pct(confirmedSameErrorRecurred, confirmedSameErrorEligible),
    confirmed_same_error_events_n: confirmedSameErrorEligible,
    same_skill_post_revision_occurrence_pct: pct(sameSkillOccurred, sameSkillEligible),
    same_skill_post_revision_events_n: sameSkillEligible,
    true_post_revision_recurrence_pct: confirmedSameErrorEligible > 0
      ? pct(confirmedSameErrorRecurred, confirmedSameErrorEligible)
      : pct(sameSkillOccurred, sameSkillEligible),
    recurrence_label: confirmedSameErrorEligible > 0
      ? 'Confirmed Same-Error Post-Revision Recurrence'
      : 'Same-Skill Post-Revision Error Occurrence (unlinked error code)',
    reviewed_error_events_n: reviewedErrorEvents.length,
    card_lapse_rate_pct: pct(lapsedRevisedErrors, revisedErrorItems.length),
    revised_error_items_n: revisedErrorItems.length,
    register,
    gk_recall: {
      total_items: (currentAffairs || []).length,
      recall_attempts: gkAtt,
      recall_correct: gkCorr,
      recall_accuracy_pct: pct(gkCorr, gkAtt),
      overdue_count: gkOverdue,
      by_theme: Object.values(gkByTheme).map((t) => ({ ...t, accuracy_pct: pct(t.correct, t.attempts) }))
    }
  };
}

function buildStudyRoi({ dailyLogs, sessions, preparationTasks, timerSessions, questionLogs, compMocks, retention, skillLab, activeSection = 'all', userTimezone = 'Asia/Kolkata' }) {
  const taskCounts = { total: 0, completed: 0, pending: 0, skipped: 0, in_progress: 0 };
  for (const t of preparationTasks || []) {
    taskCounts.total++;
    const st = String(t.status || 'pending');
    if (taskCounts[st] !== undefined) taskCounts[st]++;
  }

  // P1-G: Separate logged_session_minutes vs timer_block_minutes (never double-count!)
  const tod = {
    morning: { label: 'Morning (5–11)', session_minutes: 0, timer_minutes: 0, sessions: 0, questions: 0, correct: 0, attempts: 0 },
    afternoon: { label: 'Afternoon (12–16)', session_minutes: 0, timer_minutes: 0, sessions: 0, questions: 0, correct: 0, attempts: 0 },
    evening: { label: 'Evening (17–21)', session_minutes: 0, timer_minutes: 0, sessions: 0, questions: 0, correct: 0, attempts: 0 },
    night: { label: 'Night (22–4)', session_minutes: 0, timer_minutes: 0, sessions: 0, questions: 0, correct: 0, attempts: 0 }
  };
  const tz = userTimezone || 'Asia/Kolkata';
  const bucketForIso = (iso) => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 'morning';
    let hr = dt.getUTCHours();
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).formatToParts(dt);
      const hPart = parts.find((p) => p.type === 'hour');
      if (hPart) hr = Number(hPart.value) % 24;
    } catch {
      hr = (dt.getUTCHours() + 5 + (dt.getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24;
    }
    if (hr >= 5 && hr <= 11) return 'morning';
    if (hr >= 12 && hr <= 16) return 'afternoon';
    if (hr >= 17 && hr <= 21) return 'evening';
    return 'night';
  };

  // P1-C & P1-F: Overlap-aware interval merging + session_id linkage + proportional section duration
  const sessionBucketById = new Map();
  const sessionIdSet = new Set();
  const timedIntervals = []; // [startMs, endMs]
  let untimedMinutes = 0;
  let apportionedLoggedMin = 0;

  for (const s of sessions || []) {
    const bk = bucketForIso(s.created_at);
    if (s.id) {
      sessionBucketById.set(String(s.id), bk);
      sessionIdSet.add(String(s.id));
    }
    let m = Number(s.duration_minutes || 0);
    let qCount = Number(s.total_questions || 0);
    if (activeSection !== 'all' && s.section_counts && typeof s.section_counts === 'object') {
      const secTotal = Object.values(s.section_counts).reduce((acc, v) => acc + Number(v || 0), 0);
      const thisSecQ = Number(s.section_counts[activeSection] || 0);
      if (secTotal > 0 && thisSecQ > 0) {
        m = Math.round(m * (thisSecQ / secTotal));
        qCount = thisSecQ;
      }
    }
    apportionedLoggedMin += m;
    tod[bk].session_minutes += m;
    tod[bk].sessions++;
    tod[bk].questions += qCount;
    const startMs = s.started_at ? Date.parse(s.started_at) : (s.created_at ? Date.parse(s.created_at) : NaN);
    if (Number.isFinite(startMs) && m > 0) {
      const endMs = s.ended_at && Number.isFinite(Date.parse(s.ended_at)) ? Date.parse(s.ended_at) : startMs + m * 60000;
      timedIntervals.push([startMs, Math.max(startMs + 60000, endMs)]);
    } else {
      untimedMinutes += m;
    }
  }

  for (const ts of timerSessions || []) {
    const bk = tod[ts.time_of_day_bucket] ? ts.time_of_day_bucket : bucketForIso(ts.started_at);
    const m = Math.round(Number(ts.duration_seconds || 0) / 60);
    tod[bk].timer_minutes += m;
    // Skip if explicitly linked to an already-counted study session
    if (ts.study_session_id && sessionIdSet.has(String(ts.study_session_id))) continue;
    const startMs = ts.started_at ? Date.parse(ts.started_at) : NaN;
    if (Number.isFinite(startMs) && m > 0) {
      const endMs = ts.ended_at && Number.isFinite(Date.parse(ts.ended_at)) ? Date.parse(ts.ended_at) : startMs + m * 60000;
      timedIntervals.push([startMs, Math.max(startMs + 60000, endMs)]);
    } else {
      untimedMinutes += m;
    }
  }

  // Merge ONLY genuinely overlapping intervals; non-overlapping sessions & timers sum cleanly!
  timedIntervals.sort((a, b) => a[0] - b[0]);
  const mergedIntervals = [];
  for (const iv of timedIntervals) {
    if (!mergedIntervals.length || iv[0] >= mergedIntervals[mergedIntervals.length - 1][1]) {
      mergedIntervals.push([iv[0], iv[1]]);
    } else {
      mergedIntervals[mergedIntervals.length - 1][1] = Math.max(mergedIntervals[mergedIntervals.length - 1][1], iv[1]);
    }
  }
  const mergedIntervalMinutes = Math.round(mergedIntervals.reduce((acc, [a, b]) => acc + (b - a), 0) / 60000);
  const dedupedStudyMinutes = mergedIntervalMinutes + untimedMinutes;

  // Match questions to their session's time-of-day bucket when session_id is present!
  let sessionLinkedQuestions = 0;
  for (const q of questionLogs) {
    if (q.outcome !== 'correct' && q.outcome !== 'wrong') continue;
    let bk = null;
    if (q.session_id && sessionBucketById.has(String(q.session_id))) {
      bk = sessionBucketById.get(String(q.session_id));
      sessionLinkedQuestions++;
    } else if (q.created_at) {
      bk = bucketForIso(q.created_at);
    }
    if (!bk) continue;
    tod[bk].attempts++;
    if (q.outcome === 'correct') tod[bk].correct++;
  }

  // P1-G: TRUE ISO Weekly Series (YYYY-Www), NOT YYYY-MM monthly!
  const weeklyMap = new Map();
  for (const d of dailyLogs || []) {
    const wk = isoWeekKey(d.log_date);
    if (!wk) continue;
    if (!weeklyMap.has(wk)) weeklyMap.set(wk, { week: wk, minutes: 0, questions: 0, active_days: 0 });
    const w = weeklyMap.get(wk);
    w.minutes += Number(d.duration_minutes || 0);
    w.questions += Number(d.total_questions || 0);
    if (Number(d.total_questions || 0) > 0) w.active_days++;
  }

  // P1-E: Truly Chronological Delayed Learning-Transfer (Practice exposure FIRST -> Subsequent Independent Mock AFTER!)
  const transferBySkill = new Map();
  for (const q of questionLogs || []) {
    if (!q.skill_key || (q.outcome !== 'correct' && q.outcome !== 'wrong')) continue;
    const d = isoDateOf(q.logged_date || q.created_at);
    if (!d) continue;
    if (!transferBySkill.has(q.skill_key)) transferBySkill.set(q.skill_key, { practice: [], mocks: [] });
    const entry = transferBySkill.get(q.skill_key);
    if (q.mock_id) entry.mocks.push({ date: d, correct: q.outcome === 'correct' });
    else entry.practice.push({ date: d, correct: q.outcome === 'correct' });
  }
  const transferSkills = [];
  for (const [sk, data] of transferBySkill.entries()) {
    if (data.practice.length < 3 || data.mocks.length < 1) continue;
    data.practice.sort((a, b) => a.date.localeCompare(b.date));
    const firstPracticeDate = data.practice[0].date;
    const lastPracticeDate = data.practice[data.practice.length - 1].date;
    const preMocks = data.mocks.filter((m) => m.date <= firstPracticeDate);
    const postMocks = data.mocks.filter((m) => m.date > firstPracticeDate);
    if (postMocks.length < 2) continue;
    const pracAcc = pct(data.practice.filter((x) => x.correct).length, data.practice.length);
    const preAcc = preMocks.length ? pct(preMocks.filter((x) => x.correct).length, preMocks.length) : null;
    const postAcc = pct(postMocks.filter((x) => x.correct).length, postMocks.length);
    const gap = postAcc !== null && pracAcc !== null ? round1(postAcc - pracAcc) : null;
    const transferStatus = gap === null ? 'Insufficient Data' : gap >= -5 ? 'Strong Transfer' : gap <= -15 ? 'Exam Drop' : 'Moderate Transfer';
    transferSkills.push({
      skill_key: sk,
      skill_label: SKILL_MAP[sk]?.label || sk,
      section: SKILL_MAP[sk]?.section || 'general',
      first_practice_date: firstPracticeDate,
      last_practice_date: lastPracticeDate,
      practice_acc: pracAcc,
      practice_accuracy_pct: pracAcc,
      practice_n: data.practice.length,
      pre_practice_mock_accuracy_pct: preAcc,
      pre_practice_mock_n: preMocks.length,
      mock_acc: postAcc,
      subsequent_mock_accuracy_pct: postAcc,
      mock_n: postMocks.length,
      subsequent_mock_n: postMocks.length,
      transfer_gap: gap,
      transfer_gap_pct: gap,
      transfer_status: transferStatus,
      transfer_basis: 'chronological_post_practice'
    });
  }
  transferSkills.sort((a, b) => (a.transfer_gap ?? 0) - (b.transfer_gap ?? 0));

  const totalQ = (dailyLogs || []).reduce((s, d) => s + Number(d.total_questions || 0), 0);
  const loggedSessionMin = apportionedLoggedMin;
  const timerTotalMin = Math.round((timerSessions || []).reduce((s, x) => s + Number(x.duration_seconds || 0), 0) / 60);
  const attQ = questionLogs.filter((q) => q.outcome === 'correct' || q.outcome === 'wrong');
  const recentAcc = pct(attQ.filter((q) => q.outcome === 'correct').length, attQ.length);
  const ret7 = retention.retention_curve.find((b) => b.bucket === '7d')?.retention_pct ?? null;
  const latestMock = compMocks.length ? compMocks[compMocks.length - 1] : null;

  return {
    logged_session_minutes: loggedSessionMin,
    timer_total_minutes: timerTotalMin,
    deduped_study_minutes: dedupedStudyMinutes,
    deduplication_method: 'interval_overlap_and_session_id',
    user_timezone: tz,
    session_linked_questions: sessionLinkedQuestions,
    total_questions: totalQ,
    timer_sessions_count: (timerSessions || []).length,
    planned_vs_completed: {
      ...taskCounts,
      completion_rate_pct: pct(taskCounts.completed, taskCounts.total)
    },
    time_of_day: Object.entries(tod).map(([key, v]) => ({
      bucket: key,
      label: v.label,
      session_minutes: v.session_minutes,
      timer_minutes: v.timer_minutes,
      minutes: Math.max(v.session_minutes, v.timer_minutes),
      sessions: v.sessions,
      questions: v.questions,
      accuracy_pct: pct(v.correct, v.attempts),
      attempts: v.attempts
    })),
    weekly_series: [...weeklyMap.values()].sort((a, b) => a.week.localeCompare(b.week)),
    delayed_transfer_skills: transferSkills,
    delayed_chain: {
      disclaimer: 'Observational summary only — tracks sequential checkpoints without claiming causal proof.',
      stages: [
        { stage: '1. Study Input', value: `${totalQ} Qs · ${dedupedStudyMinutes}m net`, sample: `${(dailyLogs || []).length} day(s) (deduped)` },
        { stage: '2. Question Accuracy', value: recentAcc !== null ? `${recentAcc}%` : '—', sample: `${attQ.length} attempted Qs` },
        { stage: '3. 4–7d Retention', value: ret7 !== null ? `${ret7}%` : '—', sample: `${retention.total_reviews} review(s)` },
        { stage: '4. Comparable Mock', value: latestMock ? `${latestMock.net_score}/${latestMock.max_marks}` : '—', sample: `${compMocks.length} comparable mock(s)` }
      ]
    }
  };
}

function buildMockIntelligence({ allMocks, mockResults, errorLogs, compGroup, marking, activeSection = 'all' }) {
  const defaultPos = Number(marking?.positive ?? 1);
  const defaultNeg = Number(marking?.negative ?? 0.25);
  const isSectionOnly = activeSection !== 'all';
  const resultsByMockAll = new Map();
  for (const r of mockResults || []) {
    if (!r.mock_id) continue;
    if (!resultsByMockAll.has(String(r.mock_id))) resultsByMockAll.set(String(r.mock_id), []);
    resultsByMockAll.get(String(r.mock_id)).push(r);
  }
  // When section filter is active, project mocks strictly onto that section's marks/counts (NEVER leak full-paper totals!)
  const projectMockForMode = (m) => {
    if (!isSectionOnly) return m;
    const secRows = (resultsByMockAll.get(String(m.id)) || []).filter((r) => canonicalSectionKey(r.section_key) === activeSection);
    if (!secRows.length) return null;
    const mPos = Number(m.positive_mark ?? defaultPos);
    const mNeg = Number(m.negative_mark ?? defaultNeg);
    const c = secRows.reduce((s, r) => s + Number(r.correct || 0), 0);
    const w = secRows.reduce((s, r) => s + Number(r.wrong || 0), 0);
    const sk = secRows.reduce((s, r) => s + Number(r.unattempted ?? r.skipped ?? 0), 0);
    const tot = c + w + sk;
    const net = round2(c * mPos - w * mNeg);
    const maxM = round2(tot * mPos);
    return {
      ...m,
      net_score: net,
      max_marks: maxM || Number(secRows[0]?.max_marks || 0),
      total_questions: tot,
      total_correct: c,
      total_wrong: w,
      total_unattempted: sk,
      accuracy: pct(c, c + w) ?? 0,
      attempt_rate: pct(c + w, tot) ?? 0,
      section_scoped: activeSection
    };
  };

  const scopedAllMocks = isSectionOnly ? (allMocks || []).map(projectMockForMode).filter(Boolean) : (allMocks || []);
  const compMocks = isSectionOnly ? (compGroup.mocks || []).map(projectMockForMode).filter(Boolean) : compGroup.mocks;
  const compIds = new Set(compMocks.map((m) => m.id));

  const scores = compMocks.map((m) => Number(m.net_score || 0));
  const sd = compMocks.length >= 2 ? round2(stdDev(scores)) : null;
  const rollingAvg = scores.map((_, idx) => round2(mean(scores.slice(Math.max(0, idx - 2), idx + 1))));

  // P1-J: Per-Mock Marking Scheme + True Score Bridge (Net = Correct - Negative Penalty)
  // Counterfactuals (wrong_to_correct_potential, skipped_question_potential) kept strictly separate!
  const perMockGross = [];
  const perMockNeg = [];
  const perMockWrongToCorrect = [];
  const perMockSkippedPot = [];
  for (const m of compMocks) {
    const pos = Number(m.positive_mark ?? defaultPos);
    const neg = Number(m.negative_mark ?? defaultNeg);
    perMockGross.push(Number(m.total_correct || 0) * pos);
    perMockNeg.push(Number(m.total_wrong || 0) * neg);
    perMockWrongToCorrect.push(Number(m.total_wrong || 0) * (pos + neg));
    perMockSkippedPot.push(Number(m.total_unattempted ?? m.total_skipped ?? 0) * pos);
  }

  const grossAvg = compMocks.length ? round2(mean(perMockGross)) : 0;
  const negAvg = compMocks.length ? round2(mean(perMockNeg)) : 0;
  const bridgeNet = compMocks.length ? round2(grossAvg - negAvg) : null;

  const scoreBridge = {
    mock_count: compMocks.length,
    gross_correct_marks: grossAvg,
    negative_penalty_marks: negAvg,
    net_score: compMocks.length ? round2(mean(scores)) : null,
    bridge_net_check: bridgeNet,
    wrong_to_correct_potential: compMocks.length ? round2(mean(perMockWrongToCorrect)) : 0,
    skipped_question_potential: compMocks.length ? round2(mean(perMockSkippedPot)) : 0
  };

  const minS = scores.length ? Math.min(...scores) : null;
  const maxS = scores.length ? Math.max(...scores) : null;
  const volatilityLabel = sd === null ? 'Needs 2+ comparable mocks' : sd <= 4 ? 'Low Volatility (Stable)' : sd <= 8 ? 'Moderate Volatility' : 'High Volatility';

  const secContrib = {};
  for (const r of compGroup.comparable_results || []) {
    const sk = canonicalSectionKey(r.section_key);
    if (!secContrib[sk]) secContrib[sk] = { key: sk, label: SECTION_LABELS[sk] || r.section_label || sk, marks: [], accuracies: [] };
    secContrib[sk].marks.push(Number(r.marks || 0));
    secContrib[sk].accuracies.push(Number(r.accuracy || 0));
  }
  const sectionContribution = Object.values(secContrib).map((s) => ({
    key: s.key,
    label: s.label,
    avg_marks: round2(mean(s.marks)),
    avg_accuracy: round1(mean(s.accuracies)),
    mocks_count: s.marks.length
  }));

  const resultsByMock = new Map();
  for (const r of mockResults || []) {
    if (!r.mock_id) continue;
    if (!resultsByMock.has(r.mock_id)) resultsByMock.set(r.mock_id, []);
    resultsByMock.get(r.mock_id).push(r);
  }
  const ledger = [...scopedAllMocks]
    .sort((a, b) => String(b.mock_date || '').localeCompare(String(a.mock_date || '')))
    .map((m) => {
      const mPos = Number(m.positive_mark ?? defaultPos);
      const mNeg = Number(m.negative_mark ?? defaultNeg);
      const secs = resultsByMock.get(m.id) || [];
      const linkedErrs = (errorLogs || []).filter((e) => e.mock_id === m.id);
      const autopsy = computeMockAutopsy(m, secs, linkedErrs, allMocks, mockResults);
      return {
        id: m.id,
        name: m.name,
        mock_date: m.mock_date,
        mock_type: m.mock_type || 'full',
        provider: m.provider || 'Unspecified',
        positive_mark: mPos,
        negative_mark: mNeg,
        net_score: Number(m.net_score || 0),
        max_marks: Number(m.max_marks || 120),
        accuracy: Number(m.accuracy || 0),
        attempt_rate: Number(m.attempt_rate || 0),
        total_correct: Number(m.total_correct || 0),
        total_wrong: Number(m.total_wrong || 0),
        total_unattempted: Number(m.total_unattempted || 0),
        negative_marks: round2(Number(m.total_wrong || 0) * mNeg),
        wrong_to_correct_potential: round2(Number(m.total_wrong || 0) * (mPos + mNeg)),
        is_comparable: compIds.has(m.id),
        signature: getMockComparabilitySignature(m, resultsByMock),
        autopsy
      };
    });

  return {
    analysis_mode: isSectionOnly ? 'section_only' : 'full_paper',
    section_scope: activeSection,
    comparable_type: compGroup.type,
    comparable_count: compMocks.length,
    excluded_count: compGroup.excluded_count,
    limitations: compGroup.limitations,
    comparable_mocks: compMocks,
    rolling_avg: rollingAvg,
    volatility: {
      sd,
      min_score: minS,
      max_score: maxS,
      range: minS !== null && maxS !== null ? round2(maxS - minS) : null,
      label: volatilityLabel
    },
    score_bridge: scoreBridge,
    waterfall: scoreBridge, // backwards-compatible alias
    section_contribution: sectionContribution,
    ledger
  };
}

export function computeTier1Analytics({
  profile = {},
  blueprint = null,
  dailyLogs = [],
  sessions = [],
  mocks = [],
  mockResults = [],
  errorLogs = [],
  errorOccurrences = [],
  questionLogs = [],
  revisionItems = [],
  revisionReviews = [],
  preparationTasks = [],
  currentAffairs = [],
  practiceFingerprints = [],
  timerSessions = [],
  interventions = [],
  unlockedRewards = [],
  datasetCoverage = null,
  todayIso = new Date().toISOString().slice(0, 10),
  filters = {}
}) {
  const marking = {
    positive: Number(blueprint?.positive_mark ?? 1),
    negative: Number(blueprint?.negative_mark ?? 0.25)
  };

  const filtered = applyGlobalFilters(
    {
      mocks,
      mockResults,
      questionLogs,
      errorLogs,
      errorOccurrences,
      dailyLogs,
      sessions,
      revisionItems,
      revisionReviews,
      preparationTasks,
      currentAffairs,
      practiceFingerprints,
      timerSessions,
      interventions
    },
    filters
  );

  // P0-D: Recompute ALL core aggregates strictly from the FILTERED dataset!
  const compGroup = selectComparableMocks(filtered.mocks, filtered.mockResults);
  const fConfidence = computeEvidenceConfidence({
    dailyLogs: filtered.dailyLogs,
    mocks: filtered.mocks,
    mockResults: filtered.mockResults,
    errorLogs: filtered.errorLogs
  });
  const fConsistency = computeConsistency({ dailyLogs: filtered.dailyLogs, profile });
  const fDimensions = computePerformanceDimensions({
    dailyLogs: filtered.dailyLogs,
    mocks: filtered.mocks,
    mockResults: filtered.mockResults,
    errorLogs: filtered.errorLogs,
    blueprint,
    consistency: fConsistency
  });
  const fBaseDetectors = computeAdvancedDetectors({
    dailyLogs: filtered.dailyLogs,
    mocks: filtered.mocks,
    mockResults: filtered.mockResults,
    errorLogs: filtered.errorLogs,
    dimensions: fDimensions,
    consistency: fConsistency,
    profile
  });
  const fTwin = computePersonalPerformanceTwin({
    dailyLogs: filtered.dailyLogs,
    mocks: filtered.mocks,
    mockResults: filtered.mockResults,
    errorLogs: filtered.errorLogs,
    dimensions: fDimensions,
    consistency: fConsistency,
    confidence: fConfidence
  });
  const fWeeklyDiscovery = computeWeeklyDiscovery({
    mocks: filtered.mocks,
    mockResults: filtered.mockResults,
    errorLogs: filtered.errorLogs,
    dimensions: fDimensions,
    consistency: fConsistency
  });
  const fPersonalRecords = computePersonalRecords({
    dailyLogs: filtered.dailyLogs,
    mocks: filtered.mocks,
    errorLogs: filtered.errorLogs,
    dimensions: fDimensions,
    consistency: fConsistency
  });
  const fJourneyArchive = computeJourneyArchive({
    dailyLogs: filtered.dailyLogs,
    mocks: filtered.mocks,
    errorLogs: filtered.errorLogs,
    unlockedRewards
  });
  const fQuestionAnalytics = computeV8QuestionAnalytics({
    questionLogs: filtered.questionLogs,
    sessions: filtered.sessions,
    mocks: filtered.mocks,
    errorLogs: filtered.errorLogs,
    dailyLogs: filtered.dailyLogs,
    blueprint
  });

  // Filtered pacing analysis
  const secPace = {};
  let totalTimedQ = 0, totalSecTime = 0;
  for (const q of filtered.questionLogs) {
    const sec = canonicalSectionKey(q.section);
    const t = Number(q.time_seconds || 0);
    if (t > 0) {
      if (!secPace[sec]) secPace[sec] = { section: sec, timed_questions: 0, total_seconds: 0 };
      secPace[sec].timed_questions++;
      secPace[sec].total_seconds += t;
      totalTimedQ++;
      totalSecTime += t;
    }
  }
  const fPacingAnalysis = Object.values(secPace).map((s) => ({
    ...s,
    avg_seconds: Math.round(s.total_seconds / s.timed_questions),
    question_share_pct: totalTimedQ ? round1((s.timed_questions / totalTimedQ) * 100) : 0,
    time_share_pct: totalSecTime ? round1((s.total_seconds / totalSecTime) * 100) : 0
  }));

  // 2. 31-Skill Mastery Laboratory
  const skillLab = build31SkillLab({
    questionLogs: filtered.questionLogs,
    revisionItems: filtered.revisionItems,
    revisionReviews: filtered.revisionReviews,
    marking
  });

  const evidencedSkills = skillLab.filter((s) => s.attempts >= 8).sort((a, b) => (a.bayesian_estimate_pct ?? 100) - (b.bayesian_estimate_pct ?? 100));
  const weaknessOfWeek = evidencedSkills[0]
    ? {
        title: evidencedSkills[0].skill_label,
        section: evidencedSkills[0].section,
        estimate_pct: evidencedSkills[0].bayesian_estimate_pct,
        sample_size: evidencedSkills[0].attempts,
        trend: evidencedSkills[0].trend,
        evidence_tier: evidencedSkills[0].evidence_tier
      }
    : null;

  // 3. Error Investigation & 3-Mode Intelligence Graph
  const errPack = buildErrorInvestigationMatrix({
    questionLogs: filtered.questionLogs,
    errorLogs: filtered.errorLogs,
    revisionItems: filtered.revisionItems,
    marking
  });
  const graph = buildIntelligenceGraph({
    questionLogs: filtered.questionLogs,
    errorLogs: filtered.errorLogs,
    skillLab,
    currentAffairs: filtered.currentAffairs,
    marking
  });

  // 1. Command Overview
  const enrichedDetectors = buildEnrichedDetectors({
    baseDetectors: fBaseDetectors,
    questionLogs: filtered.questionLogs,
    errorLogs: filtered.errorLogs,
    mocks: filtered.mocks,
    compGroup,
    dailyLogs: filtered.dailyLogs,
    skillLab
  });
  const priorityEngine = buildPriorityEngine({ skillLab, errorMatrix: errPack.matrix, graph });

  // 4. Exam Execution
  const examExecution = buildExamExecution({
    questionLogs: filtered.questionLogs,
    compMocks: compGroup.mocks,
    skillLab
  });

  // 5. Passage Intelligence
  const passageIntelligence = buildPassageIntelligence({
    questionLogs: filtered.questionLogs,
    practiceFingerprints: filtered.practiceFingerprints,
    marking
  });

  // 6. Retention Intelligence
  const retentionIntelligence = buildRetentionIntelligence({
    revisionItems: filtered.revisionItems,
    revisionReviews: filtered.revisionReviews,
    questionLogs: filtered.questionLogs,
    errorLogs: filtered.errorLogs,
    errorOccurrences: filtered.errorOccurrences,
    currentAffairs: filtered.currentAffairs,
    todayIso
  });

  // 7. Study ROI
  const studyRoi = buildStudyRoi({
    dailyLogs: filtered.dailyLogs,
    sessions: filtered.sessions,
    preparationTasks: filtered.preparationTasks,
    timerSessions: filtered.timerSessions,
    questionLogs: filtered.questionLogs,
    compMocks: compGroup.mocks,
    retention: retentionIntelligence,
    skillLab
  });

  // 8. Mock Intelligence
  const mockIntelligence = buildMockIntelligence({
    allMocks: filtered.mocks,
    mockResults: filtered.mockResults,
    errorLogs: filtered.errorLogs,
    compGroup,
    marking,
    activeSection: filtered.filters.section
  });

  // 9. Readiness, Interventions, 3-Tier Evidence Integrity & Question Ledger
  const baselineMockAvg = compGroup.mocks.length ? round2(mean(compGroup.mocks.map((m) => Number(m.net_score || 0)))) : null;
  const enrichedInterventions = (filtered.interventions || []).map((iv) => {
    let liveMetric = iv.current_metric;
    let liveN = Number(iv.current_sample_size || 0);
    if (iv.target_type === 'skill' && iv.target_key) {
      const sk = skillLab.find((s) => s.skill_key === iv.target_key);
      if (sk && sk.attempts > 0) {
        liveMetric = sk.bayesian_estimate_pct;
        liveN = sk.attempts;
      }
    } else if (iv.target_type === 'error_code' && iv.target_key) {
      const em = errPack.matrix.find((e) => e.code === iv.target_key);
      if (em) {
        liveMetric = em.occurrences;
        liveN = em.occurrences;
      }
    }
    return { ...iv, live_metric: liveMetric, live_sample_size: liveN };
  });

  let officialKeyCount = 0;
  let humanVerifiedCount = 0;
  let aiGeneratedCount = 0;
  let selfReportedCount = 0;
  let unverifiedPendingCount = 0;
  for (const q of filtered.questionLogs) {
    const tier = classifyEvidenceTier(q);
    if (tier === 'official_key') officialKeyCount++;
    else if (tier === 'human_verified') humanVerifiedCount++;
    else if (tier === 'ai_generated') aiGeneratedCount++;
    else if (tier === 'self_reported') selfReportedCount++;
    else unverifiedPendingCount++;
  }
  const verifiedKeyCount = officialKeyCount + humanVerifiedCount;

  const mockIdsWithQ = new Set(filtered.questionLogs.filter((q) => q.mock_id).map((q) => String(q.mock_id)));
  const allDates = [
    ...filtered.questionLogs.map((q) => isoDateOf(q.logged_date || q.created_at)),
    ...filtered.dailyLogs.map((d) => isoDateOf(d.log_date)),
    ...filtered.mocks.map((m) => isoDateOf(m.mock_date))
  ].filter(Boolean).sort();

  const coverage = {
    question_logs_loaded: datasetCoverage?.question_logs_loaded ?? questionLogs.length,
    question_logs_truncated: Boolean(datasetCoverage?.question_logs_truncated),
    any_table_truncated: Boolean(datasetCoverage?.truncated || datasetCoverage?.question_logs_truncated),
    daily_logs_loaded: datasetCoverage?.daily_logs_loaded ?? dailyLogs.length,
    mocks_loaded: datasetCoverage?.mocks_loaded ?? mocks.length,
    revision_reviews_loaded: datasetCoverage?.revision_reviews_loaded ?? revisionReviews.length,
    tables: datasetCoverage?.tables || {
      daily_logs: { loaded: dailyLogs.length, truncated: false },
      study_sessions: { loaded: sessions.length, truncated: false },
      mocks: { loaded: mocks.length, truncated: false },
      mock_results: { loaded: mockResults.length, truncated: false },
      error_logs: { loaded: errorLogs.length, truncated: false },
      question_logs: { loaded: questionLogs.length, truncated: Boolean(datasetCoverage?.question_logs_truncated) },
      revision_items: { loaded: revisionItems.length, truncated: false },
      revision_reviews: { loaded: revisionReviews.length, truncated: false }
    },
    filtered_questions_n: filtered.questionLogs.length,
    filtered_mocks_n: filtered.mocks.length,
    date_span: allDates.length ? `${allDates[0]} to ${allDates[allDates.length - 1]}` : 'No records in scope'
  };

  const fParts = [];
  if (filtered.filters.date_from || filtered.filters.date_to) fParts.push(`${filtered.filters.date_from || 'Start'}→${filtered.filters.date_to || 'Now'}`);
  if (filtered.filters.section !== 'all') fParts.push(filtered.filters.section.toUpperCase());
  if (filtered.filters.skill_key !== 'all') fParts.push(SKILL_MAP[filtered.filters.skill_key]?.label || filtered.filters.skill_key);
  if (filtered.filters.topic_key !== 'all') fParts.push(`Topic:${filtered.filters.topic_key}`);
  if (filtered.filters.source_mode !== 'all') fParts.push(filtered.filters.source_mode);
  if (filtered.filters.verified_only) fParts.push('Verified Keys Only');
  const activeScopeSummary = `${fParts.length ? fParts.join(' · ') : 'Full History'} (n=${filtered.questionLogs.length} Qs, ${filtered.mocks.length} mocks)`;

  const evidenceIntegrity = {
    total_questions: filtered.questionLogs.length,
    official_key_questions: officialKeyCount,
    human_verified_questions: humanVerifiedCount,
    verified_key_questions: verifiedKeyCount,
    ai_generated_questions: aiGeneratedCount,
    self_reported_questions: selfReportedCount,
    unverified_pending_questions: unverifiedPendingCount,
    confirmed_root_causes: errPack.confirmed_root_cause_count,
    unclassified_root_causes: errPack.unclassified_root_cause_count,
    untagged_skill_questions: filtered.questionLogs.filter((q) => !q.skill_key).length,
    missing_time_questions: filtered.questionLogs.filter((q) => !Number(q.time_seconds || 0)).length,
    unrecorded_confidence_questions: examExecution.unrecorded_confidence_count,
    unlinked_passage_questions: passageIntelligence.unlinked_passage_questions,
    aggregate_only_mocks: filtered.mocks.filter((m) => !mockIdsWithQ.has(String(m.id))).length,
    comparable_mocks: compGroup.mocks.length,
    excluded_mocks: compGroup.excluded_count,
    evidenced_skills_count: skillLab.filter((s) => s.evidence_tier !== 'insufficient_evidence').length,
    total_skills_catalog: SKILL_TAXONOMY.length,
    revision_reviews_count: filtered.revisionReviews.length
  };

  const providerOptions = [...new Set((mocks || []).map((m) => m.provider || 'Unspecified'))].sort();
  const topicOptions = [...new Set((questionLogs || []).map((q) => q.topic_key).filter(Boolean))].sort().slice(0, 60);
  const recurringErrors = filtered.errorLogs.filter((e) => e.status === 'Reopened' || Number(e.occurrence_count || 1) >= 2);

  const methodologyNotes = {
    bayesian_mastery: 'Heuristic Beta-Binomial shrinkage with fixed prior (not calibrated to CLAT population norms).',
    uncertainty_interval: 'Approximate normal 95% interval around shrunk estimate (not an exact Beta-posterior credible interval).',
    difficulty_weighting: 'Weighted accuracy heuristic using fixed multipliers: Easy 0.75, Standard 1.0, Advanced 1.35.',
    skill_trend: 'First-half vs second-half split using an ±8-point heuristic threshold (no formal significance test).',
    priority_engine: 'Weighted composite heuristic (not empirically measured marks-per-minute ROI).',
    time_of_day: `Grouped in user timezone (${profile?.timezone || 'Asia/Kolkata'}).`,
    retention_curve: 'Uses actual chronological review timestamps when present; falls back to scheduled interval only when prior timestamps are absent.'
  };

  return {
    generated_at: new Date().toISOString(),
    methodology_notes: methodologyNotes,
    marking_scheme: marking,
    applied_filters: filtered.filters,
    active_scope_summary: activeScopeSummary,
    dataset_coverage: coverage,
    filter_options: {
      providers: providerOptions,
      topics: topicOptions
    },
    command_overview: {
      detectors: enrichedDetectors,
      priority_engine: priorityEngine,
      twin: fTwin,
      weekly_discovery: fWeeklyDiscovery,
      personal_records: fPersonalRecords,
      journey_archive: fJourneyArchive,
      weakness_of_week: weaknessOfWeek,
      pacing_analysis: fPacingAnalysis,
      mistake_recurrence: { recurring_count: recurringErrors.length },
      question_analytics: fQuestionAnalytics,
      filtered_daily_logs: filtered.dailyLogs,
      confidence: fConfidence,
      consistency: fConsistency,
      dimensions: fDimensions
    },
    skill_intelligence: {
      total_skills: SKILL_TAXONOMY.length,
      skills: skillLab
    },
    error_investigation: {
      matrix: errPack.matrix,
      lifecycle: errPack.lifecycle,
      confirmed_root_cause_count: errPack.confirmed_root_cause_count,
      unclassified_root_cause_count: errPack.unclassified_root_cause_count,
      graph
    },
    exam_execution: examExecution,
    passage_intelligence: passageIntelligence,
    retention_intelligence: retentionIntelligence,
    study_roi: studyRoi,
    mock_intelligence: mockIntelligence,
    readiness_and_experiments: {
      baseline_mock_avg: baselineMockAvg,
      comparable_mock_type: compGroup.type,
      target_score: Number(profile?.target_score || 110),
      disclaimer: 'All What-If projections are strictly illustrative marking-scheme arithmetic. No AIR or percentile is fabricated or guaranteed.',
      interventions: enrichedInterventions,
      evidence_integrity: evidenceIntegrity,
      question_ledger: filtered.questionLogs.map((q) => ({
        id: q.id,
        logged_date: isoDateOf(q.logged_date || q.created_at),
        section: canonicalSectionKey(q.section),
        source_name: q.source_name || (q.mock_id ? 'Mock' : 'Practice'),
        question_number: q.question_number,
        outcome: q.outcome,
        evidence_tier: classifyEvidenceTier(q),
        skill_key: q.skill_key,
        skill_label: q.skill_key ? (SKILL_MAP[q.skill_key]?.label || q.skill_key) : 'Untagged',
        topic_key: q.topic_key || '',
        passage_ref: q.passage_ref || '',
        difficulty_level: normalizeDifficulty(q.difficulty_level) || 'unrecorded',
        confidence_level: q.confidence_level || 'unrecorded',
        time_seconds: q.time_seconds || null,
        primary_error_code: q.primary_error_code || '',
        secondary_error_code: q.secondary_error_code || '',
        root_cause: q.root_cause || 'Not sure',
        notes: q.notes || '',
        is_mock: Boolean(q.mock_id)
      }))
    }
  };
}
