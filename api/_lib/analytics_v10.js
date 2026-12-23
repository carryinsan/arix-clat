// ArixCLAT V10 — Tier-1 Preparation Intelligence & Evidence-Backed Investigation Engine
// Strictly deterministic, honest about sample sizes, never fabricates confidence or AIR,
// enforces full comparability signatures, and labels network edges as observed associations (never causation).

import { SKILL_TAXONOMY, SKILL_MAP } from './skills.js';
import { TAXONOMY_MAP } from './taxonomy.js';
import {
  canonicalSectionKey,
  selectComparableMocks,
  getMockComparabilitySignature,
  computeMockAutopsy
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
    difficulty: ['easy', 'standard', 'advanced'].includes(String(f.difficulty || '').toLowerCase())
      ? String(f.difficulty).toLowerCase()
      : 'all',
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
      const tk = String(q.topic_key || q.passage_ref || '').toLowerCase();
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
    if (f.difficulty !== 'all' && String(q.difficulty_level || '').toLowerCase() !== f.difficulty) return false;
    const hasTime = Number(q.time_seconds || 0) > 0;
    if (f.timed_mode === 'timed' && !hasTime) return false;
    if (f.timed_mode === 'untimed' && hasTime) return false;
    if (f.verified_only && (q.answer_key_status === 'pending' || q.outcome === 'pending')) return false;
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

  const filteredDailyLogs = (dataset.dailyLogs || []).filter((d) => inDateRange(d.log_date, f));
  const filteredSessions = (dataset.sessions || []).filter((s) => inDateRange(s.log_date || s.created_at, f));
  const filteredRevisionItems = (dataset.revisionItems || []).filter((r) => {
    if (f.section !== 'all' && canonicalSectionKey(r.section) !== f.section) return false;
    if (f.skill_key !== 'all' && r.skill_key !== f.skill_key) return false;
    return true;
  });
  const allowedRevIds = new Set(filteredRevisionItems.map((r) => String(r.id)));
  const filteredRevisionReviews = (dataset.revisionReviews || []).filter((rv) => {
    if (!inDateRange(rv.review_date || rv.created_at, f)) return false;
    if (filteredRevisionItems.length < (dataset.revisionItems || []).length && rv.revision_item_id) {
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
    dailyLogs: filteredDailyLogs,
    sessions: filteredSessions,
    revisionItems: filteredRevisionItems,
    revisionReviews: filteredRevisionReviews,
    preparationTasks: (dataset.preparationTasks || []).filter((t) => inDateRange(t.due_date || t.created_at, f)),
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
  const qByCode = new Map();
  for (const q of questionLogs) {
    if (q.primary_error_code) {
      if (!qByCode.has(q.primary_error_code)) qByCode.set(q.primary_error_code, []);
      qByCode.get(q.primary_error_code).push(q);
    }
  }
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
        if (!e.root_cause || e.root_cause === 'Not sure' || e.root_cause === 'Other') continue;
        rcCounts[e.root_cause] = (rcCounts[e.root_cause] || 0) + Number(e.occurrence_count || 1);
      }
      const topRc = Object.entries(rcCounts).sort((a, b) => b[1] - a[1])[0];
      sampleSize = errorLogs.length;
      if (topRc) {
        relatedRootCauses = [topRc[0]];
        supportingItems = errorLogs.filter((e) => e.root_cause === topRc[0]).slice(0, 8).map((e) => ({
          type: 'error', id: e.id, label: `${e.primary_error_code} (${canonicalSectionKey(e.section).toUpperCase()})`, date: isoDateOf(e.error_date)
        }));
      }
      relatedSkills = skillLab.filter((s) => s.attempts > 0 && s.bayesian_estimate_pct < 65).slice(0, 4).map((s) => s.skill_label);
      strength = sampleSize >= 12 ? 'Strong' : sampleSize >= 5 ? 'Tentative' : 'Inconclusive';
      lifecycleStatus = d.status === 'alert' ? (sampleSize >= 10 ? 'Persistent' : 'New') : 'Resolved';
      confirmOrDisprove = 'Run a 7-day targeted intervention on the shared root cause and check whether error frequency falls across >=2 sections.';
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
    if (q.outcome === 'pending' || q.answer_key_status === 'pending') continue;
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
        progression.push({
          date: dt,
          attempt_no: runningA,
          cum_accuracy_pct: round1((runningC / runningA) * 100),
          outcome: out
        });

        const diffW = q.difficulty_level === 'advanced' ? 1.35 : q.difficulty_level === 'easy' ? 0.75 : 1.0;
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

    // Recent vs older half trend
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
      progression_series: progression.slice(-25),
      linked_question_ids: items.map((q) => q.id).filter(Boolean).slice(-40)
    };
  });
}

function buildIntelligenceGraph({ questionLogs, errorLogs, skillLab, currentAffairs, marking }) {
  const pos = Number(marking?.positive ?? 1);
  const neg = Number(marking?.negative ?? 0.25);
  const opp = round2(pos + neg);

  // --- MODE 1: ERROR NETWORK (Error Codes <-> Root Causes <-> Sections/Skills, strictly association/co-occurrence) ---
  const errNodes = new Map();
  const errEdges = new Map();
  const addErrNode = (id, label, kind, meta = {}) => {
    if (!errNodes.has(id)) {
      errNodes.set(id, { id, label, kind, weight: 0, marks_lost_opp: 0, sample_size: 0, question_ids: [], ...meta });
    }
    return errNodes.get(id);
  };
  const addErrEdge = (source, target, relation, qId = null, oppLoss = 0) => {
    if (!source || !target || source === target) return;
    const key = source < target ? `${source}__${target}` : `${target}__${source}`;
    if (!errEdges.has(key)) {
      errEdges.set(key, {
        source,
        target,
        relation,
        weight: 0,
        marks_lost_opp: 0,
        question_ids: [],
        disclaimer: 'Observed co-occurrence / association (not proven causation)'
      });
    }
    const e = errEdges.get(key);
    e.weight += 1;
    e.marks_lost_opp = round2(e.marks_lost_opp + oppLoss);
    if (qId && e.question_ids.length < 30 && !e.question_ids.includes(qId)) e.question_ids.push(qId);
  };

  for (const q of questionLogs) {
    if (q.outcome !== 'wrong' || !q.primary_error_code) continue;
    const sec = canonicalSectionKey(q.section);
    const pId = `err:${q.primary_error_code}`;
    const pNode = addErrNode(pId, `${q.primary_error_code}`, 'error_code', {
      full_label: TAXONOMY_MAP[q.primary_error_code]?.label || q.primary_error_code,
      section: sec
    });
    pNode.weight++;
    pNode.sample_size++;
    pNode.marks_lost_opp = round2(pNode.marks_lost_opp + opp);
    if (q.id && pNode.question_ids.length < 40) pNode.question_ids.push(q.id);

    if (q.secondary_error_code) {
      const sId = `err:${q.secondary_error_code}`;
      const sNode = addErrNode(sId, `${q.secondary_error_code}`, 'error_code', {
        full_label: TAXONOMY_MAP[q.secondary_error_code]?.label || q.secondary_error_code,
        section: sec
      });
      sNode.weight++;
      sNode.sample_size++;
      addErrEdge(pId, sId, 'Primary + Secondary co-occurrence', q.id, opp);
    }
    if (q.root_cause && q.root_cause !== 'Not sure') {
      const rcId = `rc:${q.root_cause}`;
      const rcNode = addErrNode(rcId, q.root_cause, 'root_cause', { full_label: q.root_cause });
      rcNode.weight++;
      rcNode.sample_size++;
      rcNode.marks_lost_opp = round2(rcNode.marks_lost_opp + opp);
      addErrEdge(pId, rcId, 'Observed root-cause tag', q.id, opp);
    }
    if (q.skill_key && SKILL_MAP[q.skill_key]) {
      const skId = `skill:${q.skill_key}`;
      const skNode = addErrNode(skId, SKILL_MAP[q.skill_key].label, 'skill', { section: sec });
      skNode.weight++;
      skNode.sample_size++;
      addErrEdge(pId, skId, 'Co-occurred in skill', q.id, opp);
    }
  }

  for (const e of errorLogs) {
    if (e.question_log_id) continue;
    const cnt = Number(e.occurrence_count || 1);
    const sec = canonicalSectionKey(e.section);
    if (!e.primary_error_code) continue;
    const pId = `err:${e.primary_error_code}`;
    const pNode = addErrNode(pId, `${e.primary_error_code}`, 'error_code', {
      full_label: TAXONOMY_MAP[e.primary_error_code]?.label || e.primary_error_code,
      section: sec
    });
    pNode.weight += cnt;
    pNode.sample_size += cnt;
    pNode.marks_lost_opp = round2(pNode.marks_lost_opp + cnt * opp);
    if (e.root_cause && e.root_cause !== 'Not sure') {
      const rcId = `rc:${e.root_cause}`;
      const rcNode = addErrNode(rcId, e.root_cause, 'root_cause', { full_label: e.root_cause });
      rcNode.weight += cnt;
      rcNode.sample_size += cnt;
      addErrEdge(pId, rcId, 'Observed root-cause tag', null, cnt * opp);
    }
    if (e.secondary_error_code) {
      const sId = `err:${e.secondary_error_code}`;
      const sNode = addErrNode(sId, `${e.secondary_error_code}`, 'error_code', {
        full_label: TAXONOMY_MAP[e.secondary_error_code]?.label || e.secondary_error_code,
        section: sec
      });
      sNode.weight += cnt;
      sNode.sample_size += cnt;
      addErrEdge(pId, sId, 'Primary + Secondary co-occurrence', null, cnt * opp);
    }
  }

  // --- MODE 2: SKILL NETWORK & CROSS-SECTION WEAKNESS DISCOVERY ---
  const skNodes = [];
  const skEdges = [];
  const activeSkills = skillLab.filter((s) => s.attempts > 0);
  const crossSectionDiscoveries = [];

  for (const s of activeSkills) {
    skNodes.push({
      id: `skill:${s.skill_key}`,
      label: s.skill_label,
      kind: 'skill',
      section: s.section,
      weight: s.attempts,
      bayesian_estimate_pct: s.bayesian_estimate_pct,
      status_label: s.status_label,
      sample_size: s.attempts,
      marks_lost_opp: s.marks_lost_opp,
      question_ids: s.linked_question_ids
    });
  }

  // Link skills that share observed root causes or error codes across different sections
  const skillRootCauses = new Map();
  for (const q of questionLogs) {
    if (q.outcome !== 'wrong' || !q.skill_key) continue;
    const rc = q.root_cause && q.root_cause !== 'Not sure' ? q.root_cause : null;
    if (!rc) continue;
    if (!skillRootCauses.has(rc)) skillRootCauses.set(rc, new Map());
    const m = skillRootCauses.get(rc);
    m.set(q.skill_key, (m.get(q.skill_key) || 0) + 1);
  }
  for (const [rc, skillMapCounts] of skillRootCauses.entries()) {
    const entries = [...skillMapCounts.entries()];
    if (entries.length < 2) continue;
    const sectionsTouched = new Set(entries.map(([sk]) => canonicalSectionKey(SKILL_MAP[sk]?.section)));
    if (sectionsTouched.size >= 2) {
      crossSectionDiscoveries.push({
        shared_factor: rc,
        sections: [...sectionsTouched],
        skills: entries.map(([sk, count]) => ({
          skill_key: sk,
          skill_label: SKILL_MAP[sk]?.label || sk,
          section: canonicalSectionKey(SKILL_MAP[sk]?.section),
          count
        })),
        total_occurrences: entries.reduce((s, [, c]) => s + c, 0),
        note: `Observed association: "${rc}" appeared in wrong answers across ${sectionsTouched.size} sections (${[...sectionsTouched].map((x) => x.toUpperCase()).join(', ')}).`
      });
    }
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [a, ca] = entries[i];
        const [b, cb] = entries[j];
        skEdges.push({
          source: `skill:${a}`,
          target: `skill:${b}`,
          relation: `Shared root cause: ${rc}`,
          weight: Math.min(ca, cb),
          cross_section: canonicalSectionKey(SKILL_MAP[a]?.section) !== canonicalSectionKey(SKILL_MAP[b]?.section),
          disclaimer: 'Observed co-occurrence across mistakes (not proven causation)'
        });
      }
    }
  }

  // --- MODE 3: GK KNOWLEDGE NETWORK ---
  const gkNodesMap = new Map();
  const gkEdges = [];
  const addGkNode = (id, label, kind, meta = {}) => {
    if (!gkNodesMap.has(id)) gkNodesMap.set(id, { id, label, kind, weight: 0, sample_size: 0, ...meta });
    return gkNodesMap.get(id);
  };
  for (const ca of currentAffairs || []) {
    const tId = `theme:${ca.theme || 'General'}`;
    const tNode = addGkNode(tId, ca.theme || 'General', 'gk_theme', { recall_attempts: 0, recall_correct: 0 });
    tNode.weight++;
    tNode.sample_size++;
    tNode.recall_attempts += Number(ca.recall_attempts || 0);
    tNode.recall_correct += Number(ca.recall_correct || 0);

    const topics = Array.isArray(ca.connected_topics) ? ca.connected_topics : [];
    for (const top of topics.slice(0, 4)) {
      const topStr = String(top || '').trim();
      if (!topStr) continue;
      const topId = `topic:${topStr.toLowerCase()}`;
      const topNode = addGkNode(topId, topStr, 'gk_topic');
      topNode.weight++;
      topNode.sample_size++;
      gkEdges.push({
        source: tId,
        target: topId,
        relation: 'Connected GK topic',
        weight: 1,
        disclaimer: 'Topic link from Current Affairs archive'
      });
    }
  }
  for (const q of questionLogs.filter((x) => canonicalSectionKey(x.section) === 'gk' && x.outcome === 'wrong' && x.primary_error_code)) {
    const eId = `gkerr:${q.primary_error_code}`;
    const eNode = addGkNode(eId, q.primary_error_code, 'error_code', {
      full_label: TAXONOMY_MAP[q.primary_error_code]?.label || q.primary_error_code
    });
    eNode.weight++;
    eNode.sample_size++;
    if (q.topic_key) {
      const topId = `topic:${String(q.topic_key).toLowerCase()}`;
      addGkNode(topId, q.topic_key, 'gk_topic').weight++;
      gkEdges.push({ source: eId, target: topId, relation: 'Observed GK error on topic', weight: 1, disclaimer: 'Observed association' });
    }
  }

  return {
    error_network: {
      nodes: [...errNodes.values()].sort((a, b) => b.weight - a.weight).slice(0, 28),
      edges: [...errEdges.values()].sort((a, b) => b.weight - a.weight).slice(0, 45)
    },
    skill_network: {
      nodes: skNodes.slice(0, 31),
      edges: skEdges.sort((a, b) => b.weight - a.weight).slice(0, 45),
      cross_section_discoveries: crossSectionDiscoveries.sort((a, b) => b.total_occurrences - a.total_occurrences)
    },
    gk_network: {
      nodes: [...gkNodesMap.values()].sort((a, b) => b.weight - a.weight).slice(0, 28),
      edges: gkEdges.slice(0, 45)
    }
  };
}

function buildErrorInvestigationMatrix({ questionLogs, errorLogs, marking }) {
  const pos = Number(marking?.positive ?? 1);
  const neg = Number(marking?.negative ?? 0.25);
  const opp = round2(pos + neg);
  const byCode = new Map();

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
        statuses: {},
        times: [],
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
    if (q.root_cause) b.root_causes[q.root_cause] = (b.root_causes[q.root_cause] || 0) + 1;
    if (Number(q.time_seconds || 0) > 0) b.times.push(Number(q.time_seconds));
    if (q.id) b.question_ids.push(q.id);
  }

  for (const e of errorLogs) {
    if (!e.primary_error_code) continue;
    const b = ensure(e.primary_error_code);
    const cnt = Number(e.occurrence_count || 1);
    if (!e.question_log_id) {
      b.occurrences += cnt;
      b.marks_lost_neg = round2(b.marks_lost_neg + cnt * neg);
      b.marks_lost_opp = round2(b.marks_lost_opp + cnt * opp);
    }
    if (e.is_repeated || e.status === 'Reopened' || cnt >= 2) b.repeated_count += cnt;
    const sec = canonicalSectionKey(e.section);
    b.sections[sec] = (b.sections[sec] || 0) + (e.question_log_id ? 0 : cnt);
    if (e.root_cause) b.root_causes[e.root_cause] = (b.root_causes[e.root_cause] || 0) + (e.question_log_id ? 0 : cnt);
    b.statuses[e.status || 'New'] = (b.statuses[e.status || 'New'] || 0) + 1;
    if (e.id) b.error_log_ids.push(e.id);
  }

  return [...byCode.values()]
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
      statuses: b.statuses,
      avg_time_seconds: b.times.length ? Math.round(mean(b.times)) : null,
      question_ids: b.question_ids.slice(-30),
      error_log_ids: b.error_log_ids.slice(-30)
    }))
    .sort((a, b) => b.marks_lost_opp - a.marks_lost_opp);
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
            ? `High mark recovery: -${s.marks_lost_opp} opp marks (-${s.marks_lost_neg} negative penalty).`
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
          : `Cost -${e.marks_lost_opp} opportunity marks (-${e.marks_lost_neg} negative penalty).`
      }
    });
  }

  return candidates.sort((a, b) => b.priority_score - a.priority_score).slice(0, 8);
}

function buildExamExecution({ questionLogs, compMocks, skillLab }) {
  // 1. Speed-Accuracy Frontier (by time bucket & by skill)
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

  const orderBuckets = {
    early: { label: 'Early (Q1–Q40)', c: 0, a: 0 },
    mid: { label: 'Middle (Q41–Q80)', c: 0, a: 0 },
    late: { label: 'Late (Q81+)', c: 0, a: 0 }
  };
  let answerChangeStats = { recorded: 0, kept_right: 0, changed_to_right: 0, changed_to_wrong: 0, changed_wrong_to_wrong: 0 };

  for (const q of questionLogs) {
    const out = String(q.outcome || '').toLowerCase();
    if (out === 'pending') continue;
    const t = Number(q.time_seconds || 0);
    if (t > 0 && (out === 'correct' || out === 'wrong')) {
      const b = buckets.find((x) => t >= x.min && t <= x.max);
      if (b) {
        b.a++;
        if (out === 'correct') b.c++;
        b.times.push(t);
      }
    }

    const dk = ['easy', 'standard', 'advanced'].includes(String(q.difficulty_level || '').toLowerCase())
      ? String(q.difficulty_level).toLowerCase()
      : 'unrecorded';
    if (out === 'correct') diffStats[dk].c++;
    else if (out === 'wrong') diffStats[dk].w++;
    else if (out === 'skipped') diffStats[dk].s++;
    if (t > 0) diffStats[dk].times.push(t);

    const cl = String(q.confidence_level || '').toLowerCase();
    if (['high', 'medium', 'low'].includes(cl)) {
      if (out === 'correct') confMatrix[cl].correct++;
      else if (out === 'wrong') confMatrix[cl].wrong++;
      else if (out === 'skipped') confMatrix[cl].skipped++;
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

  const speedFrontier = buckets.map((b) => ({
    bucket: b.key,
    avg_seconds: b.times.length ? Math.round(mean(b.times)) : null,
    accuracy_pct: pct(b.c, b.a),
    attempts: b.a
  }));

  const skillSpeedScatter = skillLab
    .filter((s) => s.avg_time_seconds !== null && s.raw_accuracy_pct !== null)
    .map((s) => ({
      skill_key: s.skill_key,
      label: s.skill_label,
      section: s.section,
      x: s.avg_time_seconds,
      y: s.raw_accuracy_pct,
      n: s.attempts
    }));

  const difficultyVsAccuracy = Object.entries(diffStats).map(([key, v]) => ({
    level: key,
    label: v.label,
    correct: v.c,
    wrong: v.w,
    skipped: v.s,
    attempts: v.c + v.w,
    accuracy_pct: pct(v.c, v.c + v.w),
    avg_seconds: v.times.length ? Math.round(mean(v.times)) : null
  }));

  const observedConfidenceMatrix = Object.values(confMatrix).map((c) => ({
    ...c,
    attempts: c.correct + c.wrong,
    accuracy_pct: pct(c.correct, c.correct + c.wrong)
  }));

  const attemptVsAccuracy = compMocks.map((m) => ({
    id: m.id,
    name: m.name,
    date: isoDateOf(m.mock_date),
    attempt_rate: Number(m.attempt_rate || 0),
    accuracy: Number(m.accuracy || 0),
    net_score: Number(m.net_score || 0)
  }));

  const questionOrder = Object.values(orderBuckets).map((o) => ({
    label: o.label,
    attempts: o.a,
    accuracy_pct: pct(o.c, o.a)
  }));

  return {
    speed_frontier: speedFrontier,
    skill_speed_scatter: skillSpeedScatter,
    difficulty_vs_accuracy: difficultyVsAccuracy,
    observed_confidence_matrix: observedConfidenceMatrix,
    unrecorded_confidence_count: unrecordedConfidence,
    attempt_vs_accuracy: attemptVsAccuracy,
    question_order: questionOrder,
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
  const posDecay = { 1: { c: 0, a: 0 }, 2: { c: 0, a: 0 }, 3: { c: 0, a: 0 }, 4: { c: 0, a: 0 }, 5: { c: 0, a: 0 } };
  const distractorCodes = new Set(['EN01', 'EN03', 'EN10', 'EN14', 'LR03', 'LR05', 'LR16', 'LE03', 'LE04', 'EX02', 'EX09', 'EX10']);
  const distractorCounts = {};

  for (const q of questionLogs) {
    if (q.outcome === 'pending') continue;
    const pRef = String(q.passage_ref || q.source_name || '').trim();
    if (!pRef) continue;
    const sec = canonicalSectionKey(q.section);
    const key = `${sec}::${pRef.toLowerCase()}`;
    if (!byPassage.has(key)) {
      const fp = fpByTitle.get(pRef.toLowerCase()) || null;
      byPassage.set(key, {
        passage_ref: pRef,
        section: sec,
        theme: q.topic_key || fp?.theme_topic || '',
        word_count: Number(q.passage_word_count || fp?.word_count || 0) || null,
        read_seconds: Number(q.passage_read_seconds || 0) || null,
        questions: [],
        correct: 0,
        wrong: 0,
        skipped: 0,
        total_time: 0,
        error_codes: {},
        question_ids: []
      });
    }
    const p = byPassage.get(key);
    p.questions.push(q);
    if (q.outcome === 'correct') p.correct++;
    else if (q.outcome === 'wrong') p.wrong++;
    else if (q.outcome === 'skipped') p.skipped++;
    p.total_time += Number(q.time_seconds || 0);
    if (q.passage_word_count && !p.word_count) p.word_count = Number(q.passage_word_count);
    if (q.passage_read_seconds && !p.read_seconds) p.read_seconds = Number(q.passage_read_seconds);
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
      avg_q_seconds: p.questions.length && p.total_time > 0 ? Math.round(p.total_time / p.questions.length) : null,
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
    register: register.slice(0, 60),
    position_decay: positionDecay,
    distractor_intelligence: distractorIntelligence,
    fingerprints_count: (practiceFingerprints || []).length
  };
}

function buildRetentionIntelligence({ revisionItems, revisionReviews, errorLogs, currentAffairs, todayIso }) {
  const itemById = new Map((revisionItems || []).map((r) => [String(r.id), r]));
  const buckets = [
    { key: '1d', label: 'Day 1', min: 0, max: 1, c: 0, t: 0 },
    { key: '3d', label: 'Day 2–3', min: 2, max: 3, c: 0, t: 0 },
    { key: '7d', label: 'Day 4–7', min: 4, max: 7, c: 0, t: 0 },
    { key: '14d', label: 'Day 8–14', min: 8, max: 14, c: 0, t: 0 },
    { key: '30d+', label: 'Day 15–30+', min: 15, max: 99999, c: 0, t: 0 }
  ];

  const reviewsByItem = new Map();
  const bySkill = new Map();

  for (const rv of revisionReviews || []) {
    const item = itemById.get(String(rv.revision_item_id));
    const interval = Number(rv.prev_interval_days ?? 1);
    const ok = Boolean(rv.was_correct) || Number(rv.recall_grade || 0) >= 3;
    const b = buckets.find((x) => interval >= x.min && interval <= x.max) || buckets[0];
    b.t++;
    if (ok) b.c++;

    if (rv.revision_item_id) {
      if (!reviewsByItem.has(String(rv.revision_item_id))) reviewsByItem.set(String(rv.revision_item_id), { total: 0, correct: 0 });
      const ri = reviewsByItem.get(String(rv.revision_item_id));
      ri.total++;
      if (ok) ri.correct++;
    }

    if (item?.skill_key) {
      if (!bySkill.has(item.skill_key)) bySkill.set(item.skill_key, { skill_key: item.skill_key, skill_label: SKILL_MAP[item.skill_key]?.label || item.skill_key, total: 0, forgotten: 0, lapses: 0 });
      const sk = bySkill.get(item.skill_key);
      sk.total++;
      if (!ok) sk.forgotten++;
    }
  }

  for (const item of revisionItems || []) {
    if (item.skill_key) {
      if (!bySkill.has(item.skill_key)) bySkill.set(item.skill_key, { skill_key: item.skill_key, skill_label: SKILL_MAP[item.skill_key]?.label || item.skill_key, total: 0, forgotten: 0, lapses: 0 });
      bySkill.get(item.skill_key).lapses += Number(item.lapses || 0);
    }
  }

  const retentionCurve = buckets.map((b) => ({
    bucket: b.key,
    label: b.label,
    reviews: b.t,
    retention_pct: pct(b.c, b.t)
  }));

  const forgettingBySkill = [...bySkill.values()]
    .map((s) => ({
      ...s,
      forgetting_rate_pct: pct(s.forgotten, s.total)
    }))
    .sort((a, b) => (b.forgetting_rate_pct ?? -1) - (a.forgetting_rate_pct ?? -1));

  // Repeated mistake probability after revision
  const revisedErrorItems = (revisionItems || []).filter((r) => r.item_type === 'error_fix' || r.source_entity_type === 'error_log');
  const lapsedRevisedErrors = revisedErrorItems.filter((r) => Number(r.lapses || 0) > 0).length;
  const repeatAfterRevisionPct = pct(lapsedRevisedErrors, revisedErrorItems.length);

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

  // GK Recall Summary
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
    retention_curve: retentionCurve,
    forgetting_by_skill: forgettingBySkill.slice(0, 15),
    repeat_after_revision_pct: repeatAfterRevisionPct,
    revised_error_items_n: revisedErrorItems.length,
    register: register.slice(0, 60),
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

function buildStudyRoi({ dailyLogs, sessions, preparationTasks, timerSessions, questionLogs, compMocks, retention }) {
  // Planned vs Completed Tasks
  const taskCounts = { total: 0, completed: 0, pending: 0, skipped: 0, in_progress: 0 };
  for (const t of preparationTasks || []) {
    taskCounts.total++;
    const st = String(t.status || 'pending');
    if (taskCounts[st] !== undefined) taskCounts[st]++;
  }

  // Time-of-Day Effectiveness (Morning 5-11, Afternoon 12-16, Evening 17-21, Night 22-4)
  const tod = {
    morning: { label: 'Morning (5–11)', minutes: 0, sessions: 0, questions: 0, correct: 0, attempts: 0 },
    afternoon: { label: 'Afternoon (12–16)', minutes: 0, sessions: 0, questions: 0, correct: 0, attempts: 0 },
    evening: { label: 'Evening (17–21)', minutes: 0, sessions: 0, questions: 0, correct: 0, attempts: 0 },
    night: { label: 'Night (22–4)', minutes: 0, sessions: 0, questions: 0, correct: 0, attempts: 0 }
  };
  const bucketForIso = (iso) => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 'morning';
    // Approximate Asia/Kolkata (+5:30)
    const hr = (dt.getUTCHours() + 5 + (dt.getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24;
    if (hr >= 5 && hr <= 11) return 'morning';
    if (hr >= 12 && hr <= 16) return 'afternoon';
    if (hr >= 17 && hr <= 21) return 'evening';
    return 'night';
  };

  for (const ts of timerSessions || []) {
    const b = tod[ts.time_of_day_bucket] || tod[bucketForIso(ts.started_at)];
    b.minutes += Math.round(Number(ts.duration_seconds || 0) / 60);
    b.sessions++;
  }
  for (const s of sessions || []) {
    const b = tod[bucketForIso(s.created_at)];
    b.minutes += Number(s.duration_minutes || 0);
    b.sessions++;
    b.questions += Number(s.total_questions || 0);
  }
  for (const q of questionLogs) {
    if (q.outcome !== 'correct' && q.outcome !== 'wrong') continue;
    const b = tod[bucketForIso(q.created_at)];
    b.attempts++;
    if (q.outcome === 'correct') b.correct++;
  }

  // Weekly study time vs volume & accuracy
  const weekly = new Map();
  for (const d of dailyLogs || []) {
    const wk = String(d.log_date || '').slice(0, 7); // monthly/week grouping fallback
    if (!wk) continue;
    if (!weekly.has(wk)) weekly.set(wk, { period: wk, minutes: 0, questions: 0, active_days: 0 });
    const w = weekly.get(wk);
    w.minutes += Number(d.duration_minutes || 0);
    w.questions += Number(d.total_questions || 0);
    if (Number(d.total_questions || 0) > 0) w.active_days++;
  }

  // Delayed Relationship Chain (Observational)
  const totalQ = (dailyLogs || []).reduce((s, d) => s + Number(d.total_questions || 0), 0);
  const totalMin = (dailyLogs || []).reduce((s, d) => s + Number(d.duration_minutes || 0), 0);
  const attQ = questionLogs.filter((q) => q.outcome === 'correct' || q.outcome === 'wrong');
  const recentAcc = pct(attQ.filter((q) => q.outcome === 'correct').length, attQ.length);
  const ret7 = retention.retention_curve.find((b) => b.bucket === '7d')?.retention_pct ?? null;
  const latestMock = compMocks.length ? compMocks[compMocks.length - 1] : null;

  return {
    total_study_minutes: totalMin,
    total_questions: totalQ,
    timer_sessions_count: (timerSessions || []).length,
    timer_total_minutes: Math.round((timerSessions || []).reduce((s, x) => s + Number(x.duration_seconds || 0), 0) / 60),
    planned_vs_completed: {
      ...taskCounts,
      completion_rate_pct: pct(taskCounts.completed, taskCounts.total)
    },
    time_of_day: Object.entries(tod).map(([key, v]) => ({
      bucket: key,
      label: v.label,
      minutes: v.minutes,
      sessions: v.sessions,
      questions: v.questions,
      accuracy_pct: pct(v.correct, v.attempts),
      attempts: v.attempts
    })),
    period_series: [...weekly.values()].sort((a, b) => a.period.localeCompare(b.period)),
    delayed_chain: {
      disclaimer: 'Observational summary only — shows sequential checkpoints without claiming causal proof.',
      stages: [
        { stage: '1. Study Input', value: `${totalQ} Qs · ${totalMin} min`, sample: `${(dailyLogs || []).length} day(s)` },
        { stage: '2. Question Accuracy', value: recentAcc !== null ? `${recentAcc}%` : '—', sample: `${attQ.length} attempted Qs` },
        { stage: '3. 4–7d Retention', value: ret7 !== null ? `${ret7}%` : '—', sample: `${retention.total_reviews} review(s)` },
        { stage: '4. Comparable Mock', value: latestMock ? `${latestMock.net_score}/${latestMock.max_marks}` : '—', sample: `${compMocks.length} comparable mock(s)` }
      ]
    }
  };
}

function buildMockIntelligence({ allMocks, mockResults, errorLogs, compGroup, marking }) {
  const pos = Number(marking?.positive ?? 1);
  const neg = Number(marking?.negative ?? 0.25);
  const compMocks = compGroup.mocks;
  const compIds = compGroup.comparable_ids;

  // Rolling 3-mock average & ±1 SD uncertainty band
  const scores = compMocks.map((m) => Number(m.net_score || 0));
  const sd = compMocks.length >= 2 ? round2(stdDev(scores)) : null;
  const rollingAvg = scores.map((_, idx) => {
    const slice = scores.slice(Math.max(0, idx - 2), idx + 1);
    return round2(mean(slice));
  });

  // Score Decomposition Waterfall (Average across comparable mocks)
  const avgCorrect = compMocks.length ? mean(compMocks.map((m) => Number(m.total_correct || 0))) : 0;
  const avgWrong = compMocks.length ? mean(compMocks.map((m) => Number(m.total_wrong || 0))) : 0;
  const avgSkipped = compMocks.length ? mean(compMocks.map((m) => Number(m.total_unattempted || 0))) : 0;
  const waterfall = {
    mock_count: compMocks.length,
    gross_correct_marks: round2(avgCorrect * pos),
    negative_penalty_marks: round2(avgWrong * neg),
    missed_opportunity_marks: round2(avgWrong * (pos + neg)),
    skipped_potential_marks: round2(avgSkipped * pos),
    net_score: compMocks.length ? round2(mean(scores)) : null
  };

  // Volatility
  const minS = scores.length ? Math.min(...scores) : null;
  const maxS = scores.length ? Math.max(...scores) : null;
  const volatilityLabel = sd === null ? 'Needs 2+ comparable mocks' : sd <= 4 ? 'Low Volatility (Stable)' : sd <= 8 ? 'Moderate Volatility' : 'High Volatility';

  // Section Contribution across comparable mocks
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

  // Full Mock Comparison Ledger (explicitly marking Comparable vs Excluded)
  const resultsByMock = new Map();
  for (const r of mockResults || []) {
    if (!r.mock_id) continue;
    if (!resultsByMock.has(r.mock_id)) resultsByMock.set(r.mock_id, []);
    resultsByMock.get(r.mock_id).push(r);
  }
  const ledger = [...(allMocks || [])]
    .sort((a, b) => String(b.mock_date || '').localeCompare(String(a.mock_date || '')))
    .map((m) => {
      const secs = resultsByMock.get(m.id) || [];
      const linkedErrs = (errorLogs || []).filter((e) => e.mock_id === m.id);
      const autopsy = computeMockAutopsy(m, secs, linkedErrs, allMocks, mockResults);
      return {
        id: m.id,
        name: m.name,
        mock_date: m.mock_date,
        mock_type: m.mock_type || 'full',
        provider: m.provider || 'Unspecified',
        net_score: Number(m.net_score || 0),
        max_marks: Number(m.max_marks || 120),
        accuracy: Number(m.accuracy || 0),
        attempt_rate: Number(m.attempt_rate || 0),
        total_correct: Number(m.total_correct || 0),
        total_wrong: Number(m.total_wrong || 0),
        total_unattempted: Number(m.total_unattempted || 0),
        negative_marks: round2(Number(m.total_wrong || 0) * neg),
        opportunity_cost: round2(Number(m.total_wrong || 0) * (pos + neg)),
        is_comparable: compIds.has(m.id),
        signature: getMockComparabilitySignature(m, resultsByMock),
        autopsy
      };
    });

  return {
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
    waterfall,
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
  questionLogs = [],
  revisionItems = [],
  revisionReviews = [],
  preparationTasks = [],
  currentAffairs = [],
  practiceFingerprints = [],
  timerSessions = [],
  interventions = [],
  baseDetectors = [],
  twin = null,
  weeklyDiscovery = null,
  personalRecords = null,
  journeyArchive = [],
  consistency = null,
  dimensions = null,
  confidence = null,
  v9Analytics = null,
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

  const compGroup = selectComparableMocks(filtered.mocks, filtered.mockResults);

  // 2. 31-Skill Mastery Laboratory
  const skillLab = build31SkillLab({
    questionLogs: filtered.questionLogs,
    revisionItems: filtered.revisionItems,
    revisionReviews: filtered.revisionReviews,
    marking
  });

  // 3. Error Investigation & 3-Mode Intelligence Graph
  const errorMatrix = buildErrorInvestigationMatrix({
    questionLogs: filtered.questionLogs,
    errorLogs: filtered.errorLogs,
    marking
  });
  const graph = buildIntelligenceGraph({
    questionLogs: filtered.questionLogs,
    errorLogs: filtered.errorLogs,
    skillLab,
    currentAffairs: filtered.currentAffairs,
    marking
  });

  // 1. Command Overview: Enriched 12 Detectors + 5-Factor Priority Engine
  const enrichedDetectors = buildEnrichedDetectors({
    baseDetectors,
    questionLogs: filtered.questionLogs,
    errorLogs: filtered.errorLogs,
    mocks: filtered.mocks,
    compGroup,
    dailyLogs: filtered.dailyLogs,
    skillLab
  });
  const priorityEngine = buildPriorityEngine({ skillLab, errorMatrix, graph });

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
    errorLogs: filtered.errorLogs,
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
    retention: retentionIntelligence
  });

  // 8. Mock Intelligence
  const mockIntelligence = buildMockIntelligence({
    allMocks: filtered.mocks,
    mockResults: filtered.mockResults,
    errorLogs: filtered.errorLogs,
    compGroup,
    marking
  });

  // 9. Readiness Forecast, Interventions, Evidence Register & Question Ledger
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
      const em = errorMatrix.find((e) => e.code === iv.target_key);
      if (em) {
        liveMetric = em.occurrences;
        liveN = em.occurrences;
      }
    }
    return { ...iv, live_metric: liveMetric, live_sample_size: liveN };
  });

  const mockIdsWithQ = new Set(filtered.questionLogs.filter((q) => q.mock_id).map((q) => String(q.mock_id)));
  const evidenceIntegrity = {
    total_questions: filtered.questionLogs.length,
    verified_questions: filtered.questionLogs.filter((q) => q.answer_key_status !== 'pending' && q.outcome !== 'pending').length,
    pending_key_questions: filtered.questionLogs.filter((q) => q.answer_key_status === 'pending' || q.outcome === 'pending').length,
    untagged_skill_questions: filtered.questionLogs.filter((q) => !q.skill_key).length,
    missing_time_questions: filtered.questionLogs.filter((q) => !Number(q.time_seconds || 0)).length,
    unrecorded_confidence_questions: examExecution.unrecorded_confidence_count,
    aggregate_only_mocks: filtered.mocks.filter((m) => !mockIdsWithQ.has(String(m.id))).length,
    comparable_mocks: compGroup.mocks.length,
    excluded_mocks: compGroup.excluded_count,
    evidenced_skills_count: skillLab.filter((s) => s.evidence_tier !== 'insufficient_evidence').length,
    total_skills_catalog: SKILL_TAXONOMY.length,
    revision_reviews_count: filtered.revisionReviews.length
  };

  // Distinct filter options for Global Investigation Filter Bar
  const providerOptions = [...new Set((mocks || []).map((m) => m.provider || 'Unspecified'))].sort();
  const topicOptions = [...new Set((questionLogs || []).map((q) => q.topic_key).filter(Boolean))].sort().slice(0, 40);

  return {
    generated_at: new Date().toISOString(),
    marking_scheme: marking,
    applied_filters: filtered.filters,
    filter_options: {
      providers: providerOptions,
      topics: topicOptions
    },
    command_overview: {
      detectors: enrichedDetectors,
      priority_engine: priorityEngine,
      twin,
      weekly_discovery: weeklyDiscovery,
      personal_records: personalRecords,
      journey_archive: journeyArchive,
      weakness_of_week: v9Analytics?.weakness_of_week || null,
      pacing_analysis: v9Analytics?.pacing_analysis || [],
      mistake_recurrence: v9Analytics?.mistake_recurrence || { recurring_count: 0, top_recurring: [] },
      confidence,
      consistency,
      dimensions
    },
    skill_intelligence: {
      total_skills: SKILL_TAXONOMY.length,
      skills: skillLab
    },
    error_investigation: {
      matrix: errorMatrix,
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
      question_ledger: filtered.questionLogs.slice(0, 300).map((q) => ({
        id: q.id,
        logged_date: isoDateOf(q.logged_date || q.created_at),
        section: canonicalSectionKey(q.section),
        source_name: q.source_name || (q.mock_id ? 'Mock' : 'Practice'),
        question_number: q.question_number,
        outcome: q.outcome,
        skill_key: q.skill_key,
        skill_label: q.skill_key ? (SKILL_MAP[q.skill_key]?.label || q.skill_key) : 'Untagged',
        topic_key: q.topic_key || '',
        passage_ref: q.passage_ref || '',
        difficulty_level: q.difficulty_level || 'unrecorded',
        confidence_level: q.confidence_level || 'unrecorded',
        time_seconds: q.time_seconds || null,
        primary_error_code: q.primary_error_code || '',
        secondary_error_code: q.secondary_error_code || '',
        root_cause: q.root_cause || '',
        notes: q.notes || '',
        is_mock: Boolean(q.mock_id)
      }))
    }
  };
}
