// Deterministic V9 Adaptive Engine: Configurable Marking, Bayesian Skill Mastery, SM-2 Revision, Adaptive Planner & Advanced Analytics
import { SKILL_TAXONOMY, SKILL_MAP, normalizeSectionKey } from './skills.js';
import { getLocalIsoDate } from './time.js';

// 1. CONFIGURABLE MARKING SCHEME (Zero hardcoded +1 / -0.25 / 1.25 assumptions!)
export function resolveMarkingScheme(blueprint = null, mock = null) {
  const pos = Number(
    mock?.positive_mark ??
      mock?.marking_scheme?.positive ??
      blueprint?.positive_mark ??
      blueprint?.marking_scheme?.positive ??
      1
  );
  const neg = Number(
    mock?.negative_mark ??
      mock?.marking_scheme?.negative ??
      blueprint?.negative_mark ??
      blueprint?.marking_scheme?.negative ??
      0.25
  );
  const positive = Number.isFinite(pos) && pos > 0 ? pos : 1;
  const negative = Number.isFinite(neg) && neg >= 0 ? neg : 0.25;
  return {
    positive,
    negative,
    wrong_cost: Number((positive + negative).toFixed(2))
  };
}

// Deterministic per-question scorer for Mock Answer-Sheet & Practice Lab commits
export function scoreQuestionBundle(rows = [], marking = { positive: 1, negative: 0.25 }) {
  const sectionTotals = {};
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalSkipped = 0;
  let totalPending = 0;
  let totalTimeSec = 0;

  const scoredRows = rows.map((raw, idx) => {
    const qNo = Number(raw.question_number ?? raw.q_no ?? idx + 1);
    const section = normalizeSectionKey(raw.section || 'general');
    const selected = String(raw.selected_option || '').trim().toUpperCase();
    const correct = String(raw.correct_option || '').trim().toUpperCase();
    const rawStatus = String(raw.answer_key_status || '').trim().toLowerCase();
    const keyStatus = (() => {
      if (rawStatus === 'official_key' || rawStatus === 'official') return 'official_key';
      if (rawStatus === 'human_verified' || rawStatus === 'verified') return 'human_verified';
      if (rawStatus === 'ai_generated') return 'ai_generated';
      if (rawStatus === 'self_reported') return 'self_reported';
      if (rawStatus === 'pending' || rawStatus === 'unverified' || rawStatus === 'unverified_pending') return 'unverified_pending';
      // NEVER auto-promote missing provenance to verified!
      return correct ? 'self_reported' : 'unverified_pending';
    })();
    const scorableStatus = keyStatus !== 'unverified_pending';
    const timeSec = raw.time_seconds !== undefined && raw.time_seconds !== null && raw.time_seconds !== '' ? Math.max(0, Math.round(Number(raw.time_seconds) || 0)) : null;

    const explicitOutcome = String(raw.outcome || '').trim().toLowerCase();
    const hasExplicitOutcome = ['correct', 'wrong', 'skipped'].includes(explicitOutcome);
    let outcome = 'skipped';
    let resolvedKeyStatus = correct ? keyStatus : 'unverified_pending';
    if (correct && scorableStatus) {
      if (!selected) {
        outcome = 'skipped';
        totalSkipped++;
      } else if (selected === correct) {
        outcome = 'correct';
        totalCorrect++;
      } else {
        outcome = 'wrong';
        totalWrong++;
      }
    } else if (!correct && hasExplicitOutcome && rawStatus !== 'pending' && rawStatus !== 'unverified' && rawStatus !== 'unverified_pending') {
      outcome = explicitOutcome;
      resolvedKeyStatus = ['official_key', 'human_verified', 'ai_generated', 'self_reported'].includes(keyStatus)
        ? keyStatus
        : 'self_reported';
      if (outcome === 'correct') totalCorrect++;
      else if (outcome === 'wrong') totalWrong++;
      else totalSkipped++;
    } else {
      // Unverified or pending extraction NEVER becomes a final wrong/correct outcome!
      outcome = 'pending';
      totalPending++;
    }

    if (timeSec !== null) totalTimeSec += timeSec;

    if (!sectionTotals[section]) {
      sectionTotals[section] = {
        section_key: section,
        total_questions: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
        pending: 0,
        time_seconds: 0
      };
    }
    sectionTotals[section].total_questions++;
    if (outcome === 'correct') sectionTotals[section].correct++;
    else if (outcome === 'wrong') sectionTotals[section].wrong++;
    else if (outcome === 'skipped') sectionTotals[section].skipped++;
    else sectionTotals[section].pending++;
    if (timeSec !== null) sectionTotals[section].time_seconds += timeSec;

    const skillKey = raw.skill_key && SKILL_MAP[raw.skill_key] ? raw.skill_key : null;
    const confidence = ['high', 'medium', 'low'].includes(String(raw.confidence_level || '').toLowerCase())
      ? String(raw.confidence_level).toLowerCase()
      : null;

    return {
      question_number: qNo,
      section,
      selected_option: selected || null,
      correct_option: correct || null,
      answer_key_status: resolvedKeyStatus,
      outcome,
      time_seconds: timeSec,
      skill_key: skillKey,
      topic_key: raw.topic_key ? String(raw.topic_key).slice(0, 80) : null,
      passage_ref: raw.passage_ref ? String(raw.passage_ref).slice(0, 80) : null,
      source_question_ref: raw.source_question_ref ? String(raw.source_question_ref).slice(0, 80) : `Q${qNo}`,
      difficulty_level: (() => {
        const dl = String(raw.difficulty_level || '').toLowerCase();
        if (dl === 'easy') return 'easy';
        if (dl === 'standard' || dl === 'medium') return 'standard';
        if (dl === 'advanced' || dl === 'hard') return 'advanced';
        return null;
      })(),
      response_order: raw.response_order ? Number(raw.response_order) : null,
      first_selected_option: raw.first_selected_option ? String(raw.first_selected_option).trim().toUpperCase().slice(0, 1) : null,
      passage_word_count: raw.passage_word_count ? Number(raw.passage_word_count) : null,
      passage_read_seconds: raw.passage_read_seconds !== undefined && raw.passage_read_seconds !== null ? Number(raw.passage_read_seconds) : null,
      confidence_level: confidence,
      primary_error_code: outcome === 'wrong' ? (raw.primary_error_code || 'NOT_SURE') : null,
      secondary_error_code: outcome === 'wrong' ? (raw.secondary_error_code || null) : null,
      root_cause: outcome === 'wrong' ? (raw.root_cause || 'Not sure') : null,
      notes: String(raw.notes || '').slice(0, 500)
    };
  });

  const attempted = totalCorrect + totalWrong;
  const verifiedTotal = attempted + totalSkipped;
  const netScore = Number((totalCorrect * marking.positive - totalWrong * marking.negative).toFixed(2));
  const maxMarks = Number((verifiedTotal * marking.positive).toFixed(2));
  const accuracy = attempted > 0 ? Number(((totalCorrect / attempted) * 100).toFixed(2)) : 0;
  const attemptRate = verifiedTotal > 0 ? Number(((attempted / verifiedTotal) * 100).toFixed(2)) : 0;
  const negativeLoss = Number((totalWrong * marking.negative).toFixed(2));

  const sections = Object.values(sectionTotals).map((s) => {
    const sAtt = s.correct + s.wrong;
    const sNet = Number((s.correct * marking.positive - s.wrong * marking.negative).toFixed(2));
    const sMax = Number(((s.total_questions - s.pending) * marking.positive).toFixed(2));
    return {
      ...s,
      attempted: sAtt,
      net_score: sNet,
      max_marks: sMax,
      accuracy: sAtt > 0 ? Number(((s.correct / sAtt) * 100).toFixed(2)) : 0,
      time_minutes: Number((s.time_seconds / 60).toFixed(1))
    };
  });

  return {
    rows: scoredRows,
    summary: {
      total_questions: rows.length,
      verified_questions: verifiedTotal,
      pending_questions: totalPending,
      correct: totalCorrect,
      wrong: totalWrong,
      skipped: totalSkipped,
      attempted,
      net_score: netScore,
      max_marks: maxMarks,
      accuracy,
      attempt_rate: attemptRate,
      negative_loss: negativeLoss,
      total_time_seconds: totalTimeSec,
      marking_scheme: marking
    },
    sections
  };
}

// 2. EVIDENCE-AWARE BAYESIAN SKILL MASTERY ESTIMATOR
// Spec Section 14: <8 = insufficient_evidence; 8-19 = emerging_signal; 20+ across >=2 dates = provisional_mastery
// NEVER mixes aggregate-only mock totals into question-level skill mastery!
export function computeSkillMasteryMap(questionLogs = []) {
  const bySkill = {};
  for (const s of SKILL_TAXONOMY) {
    bySkill[s.key] = {
      skill_key: s.key,
      section: s.section,
      skill_label: s.label,
      correct_count: 0,
      wrong_count: 0,
      skipped_count: 0,
      dates: new Set(),
      recent_correct: 0,
      recent_total: 0,
      older_correct: 0,
      older_total: 0,
      last_tested_date: null
    };
  }

  // Sort newest first for trend split
  const tagged = (questionLogs || [])
    .filter((q) => q && q.skill_key && bySkill[q.skill_key] && q.outcome !== 'pending')
    .sort((a, b) => String(b.logged_date || b.created_at || '').localeCompare(String(a.logged_date || a.created_at || '')));

  const perSkillList = {};
  for (const q of tagged) {
    if (!perSkillList[q.skill_key]) perSkillList[q.skill_key] = [];
    perSkillList[q.skill_key].push(q);
  }

  const PRIOR_STRENGTH = 4; // Weak Beta(2, 2) prior centered at 50%
  const PRIOR_MEAN = 0.5;

  const result = SKILL_TAXONOMY.map((s) => {
    const items = perSkillList[s.key] || [];
    const dates = new Set();
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    let lastDate = null;

    items.forEach((q, idx) => {
      const d = String(q.logged_date || '').slice(0, 10);
      if (d) {
        dates.add(d);
        if (!lastDate || d > lastDate) lastDate = d;
      }
      if (q.outcome === 'correct') correct++;
      else if (q.outcome === 'wrong') wrong++;
      else skipped++;

      if (q.outcome === 'correct' || q.outcome === 'wrong') {
        if (idx < Math.ceil(items.length / 2)) {
          bySkill[s.key].recent_total++;
          if (q.outcome === 'correct') bySkill[s.key].recent_correct++;
        } else {
          bySkill[s.key].older_total++;
          if (q.outcome === 'correct') bySkill[s.key].older_correct++;
        }
      }
    });

    const attempts = correct + wrong;
    const distinctDates = dates.size;
    let evidenceTier = 'insufficient_evidence';
    if (attempts >= 20 && distinctDates >= 2) evidenceTier = 'provisional_mastery';
    else if (attempts >= 8) evidenceTier = 'emerging_signal';

    // Bayesian shrunk estimate: (correct + prior_alpha) / (attempts + prior_strength)
    const alpha = PRIOR_STRENGTH * PRIOR_MEAN;
    const estimate = attempts > 0 ? ((correct + alpha) / (attempts + PRIOR_STRENGTH)) * 100 : 50;
    const rawAcc = attempts > 0 ? (correct / attempts) * 100 : null;
    // Approximate 95% half-width shrinks with sample size
    const p = estimate / 100;
    const se = Math.sqrt((p * (1 - p)) / (attempts + PRIOR_STRENGTH + 1));
    const ci = Number(Math.min(48, Math.max(4, se * 196)).toFixed(1));

    let trend = 'stable';
    if (bySkill[s.key].recent_total >= 3 && bySkill[s.key].older_total >= 3) {
      const rPct = (bySkill[s.key].recent_correct / bySkill[s.key].recent_total) * 100;
      const oPct = (bySkill[s.key].older_correct / bySkill[s.key].older_total) * 100;
      if (rPct - oPct >= 8) trend = 'improving';
      else if (oPct - rPct >= 8) trend = 'declining';
    }

    let statusLabel = 'Unmeasured';
    if (evidenceTier === 'insufficient_evidence') statusLabel = attempts > 0 ? 'Low Evidence' : 'Unmeasured';
    else if (estimate >= 78) statusLabel = 'Strong';
    else if (estimate >= 62) statusLabel = 'Developing';
    else statusLabel = 'Weak';

    return {
      skill_key: s.key,
      section: s.section,
      skill_label: s.label,
      estimate_pct: Number(estimate.toFixed(1)),
      raw_accuracy_pct: rawAcc !== null ? Number(rawAcc.toFixed(1)) : null,
      evidence_count: attempts,
      distinct_dates: distinctDates,
      correct_count: correct,
      wrong_count: wrong,
      skipped_count: skipped,
      evidence_tier: evidenceTier,
      status_label: statusLabel,
      confidence_interval: ci,
      trend,
      last_tested_date: lastDate
    };
  });

  return result;
}

// 3. ADAPTIVE SPACED REPETITION ENGINE (Conservative start: 1, 3, 7, 14, 30d; adjusts by recall & lateness)
export function computeNextRevisionSchedule(item = {}, recallGrade = 'good', todayIso = getLocalIsoDate('Asia/Kolkata')) {
  const prevInterval = Math.max(1, Number(item.interval_days || 1));
  const prevEase = Math.max(1.3, Math.min(3.0, Number(item.ease_factor || 2.5)));
  const prevReps = Math.max(0, Number(item.repetitions || 0));
  const prevLapses = Math.max(0, Number(item.lapses || 0));

  let nextInterval = 1;
  let nextEase = prevEase;
  let nextReps = prevReps;
  let nextLapses = prevLapses;
  let nextState = 'review';
  let wasCorrect = true;

  if (recallGrade === 'again') {
    wasCorrect = false;
    nextReps = 0;
    nextLapses = prevLapses + 1;
    nextInterval = 1;
    nextEase = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
    nextState = 'relearning';
  } else if (recallGrade === 'hard') {
    nextReps = prevReps + 1;
    nextInterval = prevReps === 0 ? 1 : Math.max(2, Math.round(prevInterval * 1.25));
    nextEase = Math.max(1.3, Number((prevEase - 0.1).toFixed(2)));
    nextState = nextReps < 2 ? 'learning' : 'review';
  } else if (recallGrade === 'good') {
    nextReps = prevReps + 1;
    const starterSteps = [1, 3, 7, 14, 30];
    if (nextReps <= starterSteps.length) {
      nextInterval = starterSteps[nextReps - 1];
    } else {
      nextInterval = Math.min(90, Math.round(prevInterval * prevEase));
    }
    nextState = nextReps < 2 ? 'learning' : 'review';
  } else {
    // easy
    nextReps = prevReps + 1;
    nextInterval = prevReps === 0 ? 3 : Math.min(120, Math.round(prevInterval * prevEase * 1.25));
    nextEase = Math.min(3.0, Number((prevEase + 0.15).toFixed(2)));
    nextState = 'review';
  }

  const dt = new Date(`${todayIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + nextInterval);
  const nextDueDate = dt.toISOString().slice(0, 10);

  return {
    due_date: nextDueDate,
    interval_days: nextInterval,
    ease_factor: nextEase,
    repetitions: nextReps,
    lapses: nextLapses,
    state: nextState,
    was_correct: wasCorrect,
    confidence: recallGrade === 'easy' ? 'high' : recallGrade === 'good' ? 'medium' : 'low'
  };
}

// 4. DETERMINISTIC ADAPTIVE PLANNER (Ranked by evidence, overdue revision, time budget & rest days)
export function buildAdaptiveDailyPlan({
  todayIso,
  availableMinutes = 60,
  restDays = ['Sunday'],
  skillMap = [],
  revisionItems = [],
  currentAffairs = [],
  errorLogs = [],
  mocks = [],
  dailyLogs = []
}) {
  const budget = Math.max(15, Math.min(240, Math.round(Number(availableMinutes) || 60)));
  const safeDateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(todayIso || '')) ? String(todayIso) : new Date().toISOString().slice(0, 10);
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(new Date(`${safeDateStr}T12:00:00Z`));
  const isRestDay = Array.isArray(restDays) && restDays.some((d) => { const s = String(d || '').trim().toLowerCase(); return s && (s === weekday.toLowerCase() || (s.length >= 3 && weekday.toLowerCase().startsWith(s.slice(0, 3)))); });

  const activeRevisions = (revisionItems || []).filter((r) => r.state !== 'withdrawn');
  const dueRevisions = activeRevisions.filter((r) => String(r.due_date || todayIso) <= todayIso);
  const dueCA = (currentAffairs || []).filter((c) => !c.revision_due_date || String(c.revision_due_date) <= todayIso);
  const unresolvedErrors = (errorLogs || []).filter((e) => e.status !== 'Resolved');

  const candidates = [];

  // 1. Overdue & Due Spaced Revision (highest retention priority)
  if (dueRevisions.length > 0) {
    const mins = Math.min(20, Math.max(10, Math.ceil(dueRevisions.length * 1.5)));
    candidates.push({
      task_type: 'revision',
      section: dueRevisions[0].section || 'general',
      target_skill: dueRevisions[0].skill_key || null,
      title: `Clear ${Math.min(dueRevisions.length, 12)} Due Revision Card${dueRevisions.length === 1 ? '' : 's'}`,
      reason: `${dueRevisions.length} revision item(s) are due today based on your forgetting schedule.`,
      priority_score: 96,
      expected_minutes: mins,
      evidence_refs: dueRevisions.slice(0, 5).map((r) => ({ type: 'revision_item', id: r.id }))
    });
  }

  // 2. Live Weakness-Targeted Hard Passages (adapts daily from real accuracy & recent errors)
  const evidencedWeak = (skillMap || [])
    .filter((s) => s.evidence_count >= 3 && s.estimate_pct < 76)
    .sort((a, b) => a.estimate_pct - b.estimate_pct);

  for (const s of evidencedWeak.slice(0, 2)) {
    const isReading = ['english', 'legal', 'logical'].includes(s.section);
    const focusNote = `Targeting ${s.skill_label} (${s.estimate_pct}% accuracy across ${s.evidence_count} questions)`;
    candidates.push({
      task_type: 'practice_skill',
      section: s.section,
      target_skill: s.skill_key,
      title: `Hard ${s.section.toUpperCase()} Drill: ${s.skill_label}`,
      reason: `Weak area (${s.estimate_pct}% across ${s.evidence_count} questions). Tap to generate a fresh ${isReading ? '450-word ' : ''}passage right now.`,
      priority_score: Number((93 - s.estimate_pct * 0.4).toFixed(1)),
      expected_minutes: 15,
      evidence_refs: [
        { type: 'skill', id: s.skill_key, attempts: s.evidence_count },
        { type: 'auto_launch', view: 'practice', section: s.section, skill_key: s.skill_key, difficulty: 'hard', count: 5, auto_generate: true, focus_note: focusNote }
      ]
    });
  }

  // 3. Repeated Mistake Pattern Drill (generates a live hard passage targeting this mistake)
  const topErr = [...unresolvedErrors].sort((a, b) => Number(b.occurrence_count || 1) - Number(a.occurrence_count || 1))[0];
  if (topErr) {
    const errSec = ['english', 'legal', 'logical', 'gk', 'qt'].includes(String(topErr.section || '').toLowerCase())
      ? String(topErr.section).toLowerCase()
      : 'legal';
    const focusNote = `Fix repeated mistake ${topErr.primary_error_code} (${topErr.root_cause || 'close option trap'})`;
    candidates.push({
      task_type: 'mistake_review',
      section: errSec,
      target_skill: null,
      title: `Fix Repeated Mistake: ${topErr.primary_error_code}`,
      reason: `Happened ${topErr.occurrence_count || 1} time(s) in ${errSec.toUpperCase()}. Tap to practice a live hard passage targeting this trap.`,
      priority_score: 86,
      expected_minutes: 15,
      evidence_refs: [
        { type: 'error_log', id: topErr.id, code: topErr.primary_error_code },
        { type: 'auto_launch', view: 'practice', section: errSec, skill_key: null, difficulty: 'hard', count: 5, auto_generate: true, focus_note: focusNote }
      ]
    });
  }

  // 4. Current Affairs Recall
  candidates.push({
    task_type: 'current_affairs',
    section: 'gk',
    target_skill: 'gk_event_recall',
    title: dueCA.length ? `Review ${Math.min(dueCA.length, 5)} Current Affairs Notes` : 'Log Today’s Current Affairs',
    reason: dueCA.length ? `${dueCA.length} GK note(s) ready for quick recall.` : 'Daily 10-minute Current Affairs habit keeps GK sharp.',
    priority_score: dueCA.length ? 80 : 68,
    expected_minutes: 10,
    evidence_refs: dueCA.slice(0, 3).map((c) => ({ type: 'current_affairs', id: c.id }))
  });

  // 5. Daily Rotating Hard Passage when building baseline (rotates Legal / Logical / English by day)
  if (evidencedWeak.length === 0) {
    const dayNum = Number(safeDateStr.slice(-2)) || 1;
    const rotatingDrills = [
      { section: 'legal', skill_key: 'le_fact_application', label: 'Hard Legal Passage (450 words)' },
      { section: 'logical', skill_key: 'lr_assumption', label: 'Hard Logical Reasoning Passage (450 words)' },
      { section: 'english', skill_key: 'rc_inference', label: 'Hard English Reading Passage (450 words)' }
    ];
    const pick = rotatingDrills[dayNum % rotatingDrills.length];
    candidates.push({
      task_type: 'diagnostic_practice',
      section: pick.section,
      target_skill: pick.skill_key,
      title: `Today's Live Drill: ${pick.label}`,
      reason: 'Tap to generate a fresh 450-word passage with close CLAT options and track your weak areas.',
      priority_score: 82,
      expected_minutes: 15,
      evidence_refs: [
        { type: 'data_quality', note: 'daily_live_drill' },
        { type: 'auto_launch', view: 'practice', section: pick.section, skill_key: pick.skill_key, difficulty: 'hard', count: 5, auto_generate: true, focus_note: pick.label }
      ]
    });
  }

  // 6. Mock Recommendation
  const latestMock = (mocks || [])[0];
  const daysSinceMock = latestMock?.mock_date
    ? Math.floor((new Date(`${todayIso}T12:00:00Z`) - new Date(`${latestMock.mock_date}T12:00:00Z`)) / 86400000)
    : 999;

  if (!isRestDay && budget >= 60 && daysSinceMock >= 7) {
    candidates.push({
      task_type: 'mock_test',
      section: 'full',
      target_skill: null,
      title: budget >= 120 ? 'Take a Full-Length CLAT Mock (120 min)' : 'Take a Sectional / Mini Mock (30–45 min)',
      reason: latestMock ? `${daysSinceMock} days since your last mock (${latestMock.name}).` : 'No baseline mock recorded yet.',
      priority_score: 72,
      expected_minutes: budget >= 120 ? 120 : 35,
      evidence_refs: latestMock ? [{ type: 'mock', id: latestMock.id }] : []
    });
  }

  // Sort by priority & fit cleanly within available time budget (with rest-day protection!)
  candidates.sort((a, b) => b.priority_score - a.priority_score);
  const selected = [];
  let usedMinutes = 0;
  const effectiveCap = isRestDay ? Math.min(20, budget) : budget;

  for (const c of candidates) {
    if (selected.length >= (isRestDay ? 2 : 5)) break;
    if (usedMinutes + c.expected_minutes <= effectiveCap || selected.length === 0) {
      selected.push({
        ...c,
        expected_minutes: Math.min(c.expected_minutes, effectiveCap),
        due_date: todayIso,
        status: 'pending'
      });
      usedMinutes += Math.min(c.expected_minutes, effectiveCap);
    }
  }

  const nextMockRecommendation =
    daysSinceMock >= 7
      ? {
          type: budget >= 120 ? 'Full Mock' : 'Sectional Mock',
          when: isRestDay ? 'After your rest day' : 'This week',
          why: latestMock ? `It has been ${daysSinceMock} days since ${latestMock.name}.` : 'Take a baseline mock to calibrate your trajectory.'
        }
      : {
          type: 'Autopsy & Targeted Practice First',
          when: `In ${Math.max(1, 7 - daysSinceMock)} day(s)`,
          why: `You logged ${latestMock.name} ${daysSinceMock} day(s) ago — fix its mistakes before taking the next full mock.`
        };

  return {
    plan_date: todayIso,
    available_minutes: budget,
    is_rest_day: isRestDay,
    used_minutes: usedMinutes,
    explanation: isRestDay
      ? `${weekday} is your protected rest day. Only light optional review (${usedMinutes} min) is suggested.`
      : `Sized for ${budget} min (${usedMinutes} min planned, ${Math.max(0, budget - usedMinutes)} min buffer) based on due revisions, evidenced weaknesses, and mock cadence.`,
    tasks: selected,
    next_mock_recommendation: nextMockRecommendation,
    due_revision_count: dueRevisions.length,
    due_ca_count: dueCA.length
  };
}

// 5. V9 ADVANCED ANALYTICS (Confidence Calibration, Retention Risk, Pacing, Data Quality, ROI)
export function computeV9AdvancedAnalytics({
  questionLogs = [],
  mocks = [],
  errorLogs = [],
  revisionItems = [],
  blueprint = null,
  todayIso = getLocalIsoDate('Asia/Kolkata')
}) {
  const marking = resolveMarkingScheme(blueprint);
  const skillMap = computeSkillMasteryMap(questionLogs);

  // Confidence Calibration (High / Medium / Low)
  const confBuckets = {
    high: { level: 'High', total: 0, correct: 0, wrong: 0 },
    medium: { level: 'Medium', total: 0, correct: 0, wrong: 0 },
    low: { level: 'Low (Guessed)', total: 0, correct: 0, wrong: 0 }
  };
  let guessedCorrectCount = 0;
  let unrecordedConfidenceCount = 0;

  for (const q of questionLogs || []) {
    if (q.outcome !== 'correct' && q.outcome !== 'wrong') continue;
    const rawLvl = String(q.confidence_level || '').toLowerCase();
    if (!['high', 'medium', 'low'].includes(rawLvl)) {
      unrecordedConfidenceCount++;
      continue;
    }
    confBuckets[rawLvl].total++;
    if (q.outcome === 'correct') {
      confBuckets[rawLvl].correct++;
      if (rawLvl === 'low') guessedCorrectCount++;
    } else {
      confBuckets[rawLvl].wrong++;
    }
  }
  const confidenceCalibration = Object.values(confBuckets).map((b) => ({
    ...b,
    accuracy_pct: b.total > 0 ? Number(((b.correct / b.total) * 100).toFixed(1)) : null
  }));

  // Retention Risk from Revision Engine
  const activeRev = (revisionItems || []).filter((r) => r.state !== 'withdrawn');
  const overdueRev = activeRev.filter((r) => String(r.due_date || todayIso) < todayIso);
  const dueTodayRev = activeRev.filter((r) => String(r.due_date || todayIso) === todayIso);
  const fragileRev = activeRev.filter((r) => Number(r.lapses || 0) >= 2 || Number(r.ease_factor || 2.5) < 2.0);

  // Pacing Analysis (Time share vs Question share per section)
  const secPace = {};
  let totalTimedQ = 0;
  let totalSecTime = 0;
  for (const q of questionLogs || []) {
    const sec = normalizeSectionKey(q.section);
    const t = Number(q.time_seconds || 0);
    if (t > 0) {
      if (!secPace[sec]) secPace[sec] = { section: sec, timed_questions: 0, total_seconds: 0 };
      secPace[sec].timed_questions++;
      secPace[sec].total_seconds += t;
      totalTimedQ++;
      totalSecTime += t;
    }
  }
  const pacingAnalysis = Object.values(secPace).map((s) => ({
    ...s,
    avg_seconds: Math.round(s.total_seconds / s.timed_questions),
    question_share_pct: totalTimedQ ? Number(((s.timed_questions / totalTimedQ) * 100).toFixed(1)) : 0,
    time_share_pct: totalSecTime ? Number(((s.total_seconds / totalSecTime) * 100).toFixed(1)) : 0
  }));

  // Mistake Recurrence (errors reopened or repeated >= 2)
  const reopenedErrors = (errorLogs || []).filter((e) => e.status === 'Reopened' || Number(e.occurrence_count || 1) >= 2);

  // Data Quality Panel
  const mockIdsWithQuestions = new Set((questionLogs || []).filter((q) => q.mock_id).map((q) => String(q.mock_id)));
  const aggregateOnlyMocks = (mocks || []).filter((m) => !mockIdsWithQuestions.has(String(m.id)));
  const pendingKeyQuestions = (questionLogs || []).filter((q) => q.answer_key_status === 'pending' || q.outcome === 'pending');
  const untaggedQuestions = (questionLogs || []).filter((q) => !q.skill_key);
  const missingTimeQuestions = (questionLogs || []).filter((q) => !q.time_seconds);

  // Weakness of the Week (evidenced skill with lowest estimate, or fallback to top error)
  const evidencedSkills = skillMap.filter((s) => s.evidence_count >= 8).sort((a, b) => a.estimate_pct - b.estimate_pct);
  const weaknessOfWeek = evidencedSkills[0]
    ? {
        title: evidencedSkills[0].skill_label,
        section: evidencedSkills[0].section,
        estimate_pct: evidencedSkills[0].estimate_pct,
        sample_size: evidencedSkills[0].evidence_count,
        trend: evidencedSkills[0].trend,
        evidence_tier: evidencedSkills[0].evidence_tier
      }
    : null;

  return {
    marking_scheme: marking,
    skill_map: skillMap,
    weakness_of_week: weaknessOfWeek,
    confidence_calibration: confidenceCalibration,
    guessed_correct_count: guessedCorrectCount,
    unrecorded_confidence_count: unrecordedConfidenceCount,
    retention_risk: {
      total_active: activeRev.length,
      overdue_count: overdueRev.length,
      due_today_count: dueTodayRev.length,
      fragile_count: fragileRev.length
    },
    pacing_analysis: pacingAnalysis,
    mistake_recurrence: {
      recurring_count: reopenedErrors.length,
      top_recurring: reopenedErrors.slice(0, 5).map((e) => ({
        code: e.primary_error_code,
        section: e.section,
        occurrences: Number(e.occurrence_count || 1),
        status: e.status
      }))
    },
    data_quality: {
      aggregate_only_mocks: aggregateOnlyMocks.length,
      question_level_mocks: (mocks || []).length - aggregateOnlyMocks.length,
      pending_key_questions: pendingKeyQuestions.length,
      untagged_questions: untaggedQuestions.length,
      missing_time_questions: missingTimeQuestions.length,
      unrecorded_confidence_questions: unrecordedConfidenceCount,
      evidenced_skills_count: evidencedSkills.length
    }
  };
}
