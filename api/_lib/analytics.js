// 100% Deterministic Performance Intelligence Engine (V3):
// - 12 Performance Dimensions (strictly isolates full / mini / sectional mocks; never mixes types!)
// - 5-Layer Personal Intelligence Twin Architecture
// - 12 Advanced Analytical Detectors (synced with docs & tests)
// - Timezone-consistent calendar logic (Asia/Kolkata default from profile)
// - Null-safe Retention Score (never fabricates 100% when no tracked errors exist)
// - Section-wise Daily Practice Accuracy integration (from public.section_performance)
import { TAXONOMY_MAP } from './taxonomy.js';
import { getLocalIsoDate, getLocalIsoDateDaysAgo } from './time.js';

export function canonicalSectionKey(sec) {
  const s = String(sec || '').trim().toLowerCase();
  if (!s) return 'english';
  if (s === 'qt' || s === 'quant' || s === 'quantitative' || s.startsWith('quant') || s === 'maths' || s === 'math') return 'qt';
  if (s === 'gk' || s.includes('current') || s.includes('general')) return 'gk';
  if (s.startsWith('eng') || s === 'rc') return 'english';
  if (s.startsWith('leg')) return 'legal';
  if (s.startsWith('log') || s === 'cr' || s === 'lr') return 'logical';
  return s;
}

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}
function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
function stdDev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((x) => (x - m) ** 2)));
}
function linearSlope(values) {
  const n = values.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) {
    sx += i; sy += values[i]; sxy += i * values[i]; sxx += i * i;
  }
  const d = n * sxx - sx * sx;
  return d === 0 ? 0 : (n * sxy - sx * sy) / d;
}
function round2(n) {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

/**
 * Strictly selects comparable mocks without EVER mixing full, mini, and sectional mocks
 * or mixing mocks with incompatible max_marks (>20% difference).
 */
export function getMockComparabilitySignature(mock, resultsByMockId = null) {
  const type = String(mock?.mock_type || 'full');
  const bp = String(mock?.blueprint_id || 'clat-standard-120');
  const maxM = Number(mock?.max_marks || 0);
  const pos = Number(mock?.positive_mark ?? 1);
  const neg = Number(mock?.negative_mark ?? 0.25);
  let secSig = '';
  if (resultsByMockId && mock?.id && resultsByMockId.has(mock.id)) {
    secSig = resultsByMockId
      .get(mock.id)
      .map((r) => `${r.section_key}:${r.total_questions}`)
      .sort()
      .join(',');
  }
  return `${type}|${bp}|${maxM}|${pos}:${neg}|${secSig}`;
}

export function selectComparableMocks(mocks, mockResults = []) {
  const sorted = [...(mocks || [])].sort((a, b) => String(a.mock_date).localeCompare(String(b.mock_date)));
  const resultsByMockId = new Map();
  for (const r of mockResults || []) {
    if (!r.mock_id) continue;
    if (!resultsByMockId.has(r.mock_id)) resultsByMockId.set(r.mock_id, []);
    resultsByMockId.get(r.mock_id).push(r);
  }

  const byType = {
    full: sorted.filter((m) => m.mock_type === 'full'),
    mini: sorted.filter((m) => m.mock_type === 'mini'),
    sectional: sorted.filter((m) => m.mock_type === 'sectional')
  };

  let chosenType = 'full';
  let pool = byType.full;
  if (!pool.length) {
    if (byType.mini.length) {
      chosenType = 'mini';
      pool = byType.mini;
    } else if (byType.sectional.length) {
      chosenType = 'sectional';
      pool = byType.sectional;
    }
  }

  if (!pool.length) {
    return {
      mocks: [],
      comparable_ids: new Set(),
      comparable_results: [],
      type: null,
      maxMarks: null,
      signature: null,
      normalized_pct_avg: null,
      excluded_count: 0,
      limitations: ['No completed mocks recorded yet.']
    };
  }

  // Exact Comparability Signature: mock_type + blueprint_id + max_marks + marking_scheme + section_structure
  const sigOf = (m) => {
    const bp = String(m.blueprint_id || 'clat-standard-120').toLowerCase();
    const mm = Number(m.max_marks || 0).toFixed(2);
    const pos = Number(m.positive_mark ?? 1).toFixed(2);
    const neg = Number(m.negative_mark ?? 0.25).toFixed(2);
    const secs = (resultsByMockId.get(m.id) || [])
      .map((r) => `${String(r.section_key || '').toLowerCase()}:${Number(r.total_questions || 0)}`)
      .sort()
      .join(',');
    return `${m.mock_type}|${bp}|${mm}|${pos}:${neg}|${secs}`;
  };

  const latest = pool[pool.length - 1];
  const latestSig = sigOf(latest);
  const comparable = pool.filter((m) => sigOf(m) === latestSig);
  const comparableIds = new Set(comparable.map((m) => m.id));
  const comparableResults = (mockResults || []).filter((r) => comparableIds.has(r.mock_id));
  const excludedCount = Math.max(0, sorted.length - comparable.length);

  // Bug 5 Fix: Compute normalized_pct_avg EXCLUSIVELY from the final comparable group (never the unfiltered pool!)
  const normalizedPcts = comparable
    .filter((m) => Number(m.max_marks || 0) > 0)
    .map((m) => (Number(m.net_score || 0) / Number(m.max_marks)) * 100);
  const normalizedPctAvg = normalizedPcts.length ? round2(mean(normalizedPcts)) : null;

  const limitations = [];
  if (excludedCount > 0) {
    limitations.push(
      `Excluded ${excludedCount} mock(s) with different type, blueprint, mark scale, or section structure to prevent blended distortion.`
    );
  }
  if (comparable.length < 2) {
    limitations.push('Fewer than 2 comparable mocks in the active group — velocity and SD require at least 2 matching mocks.');
  }

  return {
    mocks: comparable,
    comparable_ids: comparableIds,
    comparable_results: comparableResults,
    type: chosenType,
    maxMarks: Number(latest.max_marks || 0) || null,
    signature: latestSig,
    normalized_pct_avg: normalizedPctAvg,
    excluded_count: excludedCount,
    limitations
  };
}

export function computeEvidenceConfidence({ dailyLogs, mocks, mockResults = [], errorLogs }) {
  const fullMocks = mocks.filter((m) => m.mock_type === 'full');
  const totalMocks = mocks.length;
  const activeDays = dailyLogs.filter(
    (d) => Number(d.total_questions || 0) > 0 || Number(d.metadata?.sets_completed || 0) > 0
  ).length;
  const totalErrors = errorLogs.length;

  let level = 'Low';
  let score = 20;
  let reason = 'Too little recorded data yet. Log daily practice, errors, and comparable mocks to strengthen reliability.';

  const comparableGroup = selectComparableMocks(mocks, mockResults);
  const comparableCount = comparableGroup.mocks.length;
  const timedMocks = comparableGroup.mocks.filter((m) => Number(m.time_taken_minutes || 0) > 0).length;
  const qualityBonus = Math.min(12, comparableCount * 2 + timedMocks * 2);

  if (comparableCount >= 5 && comparableGroup.type === 'full' && activeDays >= 14 && totalErrors >= 15) {
    level = 'Strong';
    score = Math.min(100, 72 + Math.min(16, comparableCount * 2 + Math.floor(activeDays / 6)) + qualityBonus);
    reason = `Supported by ${comparableCount} strictly comparable full mocks, ${activeDays} active days, and ${totalErrors} classified error records.`;
  } else if (comparableCount >= 2 || activeDays >= 5 || totalErrors >= 8) {
    level = 'Developing';
    score = Math.min(74, 30 + comparableCount * 8 + Math.min(18, activeDays * 2) + Math.min(10, qualityBonus));
    reason = `Developing signal from ${comparableCount} comparable mock(s), ${activeDays} active day(s), and ${totalErrors} error record(s).`;
  }

  return {
    level,
    score,
    reason,
    sample_sizes: { active_days: activeDays, total_mocks: totalMocks, full_mocks: fullMocks.length, error_records: totalErrors }
  };
}

export function computeConsistency({ dailyLogs, profile, refDate = new Date() }) {
  const tz = profile?.timezone || 'Asia/Kolkata';
  const activeDates = dailyLogs
    .filter((d) => Number(d.total_questions || 0) > 0 || Number(d.metadata?.sets_completed || 0) > 0)
    .map((d) => d.log_date)
    .sort();
  const activeSet = new Set(activeDates);
  const today = getLocalIsoDate(tz, refDate);
  const restDaysPerWeek = Number(profile?.rest_days_per_week ?? 1);
  const plannedDaysPerWeek = Math.max(1, 7 - restDaysPerWeek);
  const paused = Boolean(profile?.campaign_paused);

  let last7Active = 0;
  let prev7Active = 0;
  for (let i = 0; i < 7; i++) if (activeSet.has(getLocalIsoDateDaysAgo(i, tz, refDate))) last7Active++;
  for (let i = 7; i < 14; i++) if (activeSet.has(getLocalIsoDateDaysAgo(i, tz, refDate))) prev7Active++;

  const weeklyConsistencyPct = round2(Math.min(100, (last7Active / plannedDaysPerWeek) * 100));

  let last30Active = 0;
  const planned30 = Math.max(1, Math.round((30 / 7) * plannedDaysPerWeek));
  for (let i = 0; i < 30; i++) if (activeSet.has(getLocalIsoDateDaysAgo(i, tz, refDate))) last30Active++;
  const monthlyRhythmPct = round2(Math.min(100, (last30Active / planned30) * 100));

  // Flexible rhythm streak (never wipes accumulated progress for 1 missed day)
  let currentStreak = 0;
  let graceUsed = 0;
  for (let i = 0; i < 365; i++) {
    const dStr = getLocalIsoDateDaysAgo(i, tz, refDate);
    if (activeSet.has(dStr)) {
      currentStreak++;
    } else if (i === 0) {
      continue;
    } else if (graceUsed < restDaysPerWeek && currentStreak > 0) {
      graceUsed++;
    } else {
      break;
    }
  }

  let daysSinceLastLog = null;
  if (activeDates.length) {
    const lastDate = activeDates[activeDates.length - 1];
    daysSinceLastLog = Math.max(
      0,
      Math.floor((new Date(`${today}T00:00:00Z`) - new Date(`${lastDate}T00:00:00Z`)) / 86400000)
    );
  }
  const returnToAscentNeeded = !paused && daysSinceLastLog !== null && daysSinceLastLog >= 3;

  let comebackDetected = false;
  if (activeSet.has(today) || activeSet.has(getLocalIsoDateDaysAgo(1, tz, refDate))) {
    let gap = 0;
    for (let i = 2; i < 30; i++) {
      if (!activeSet.has(getLocalIsoDateDaysAgo(i, tz, refDate))) gap++;
      else {
        if (gap >= 3) comebackDetected = true;
        break;
      }
    }
  }

  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < activeDates.length; i++) {
    if (i === 0) run = 1;
    else {
      const diff = Math.round(
        (new Date(`${activeDates[i]}T00:00:00Z`) - new Date(`${activeDates[i - 1]}T00:00:00Z`)) / 86400000
      );
      run = diff <= 2 ? run + 1 : 1;
    }
    if (run > longestStreak) longestStreak = run;
  }

  const adaptiveSuggestion =
    !paused && activeDates.length >= 10 && last7Active < plannedDaysPerWeek - 1 && prev7Active < plannedDaysPerWeek - 1
      ? `Your sustainable pace over the last 2 weeks averaged ${round2((last7Active + prev7Active) / 2)} study days/week. Consider increasing flexible rest days to ${Math.min(4, restDaysPerWeek + 1)}/week so your rhythm stays realistic.`
      : null;

  let weekdayQ = [];
  let weekendQ = [];
  for (const log of dailyLogs) {
    const day = new Date(`${log.log_date}T00:00:00Z`).getUTCDay();
    const q = Number(log.total_questions || 0);
    if (day === 0 || day === 6) weekendQ.push(q);
    else weekdayQ.push(q);
  }

  const logMap = Object.fromEntries(dailyLogs.map((l) => [l.log_date, Number(l.total_questions || 0)]));
  const calendarHeatmap = [];
  for (let i = 89; i >= 0; i--) {
    const dt = getLocalIsoDateDaysAgo(i, tz, refDate);
    calendarHeatmap.push({ date: dt, questions: logMap[dt] || 0 });
  }

  return {
    timezone: tz,
    local_today: today,
    today_present: activeSet.has(today),
    campaign_paused: paused,
    total_active_days: activeSet.size,
    last_7_active_days: last7Active,
    prev_7_active_days: prev7Active,
    planned_days_per_week: plannedDaysPerWeek,
    weekly_consistency_pct: weeklyConsistencyPct,
    last_30_active_days: last30Active,
    monthly_rhythm_pct: monthlyRhythmPct,
    rhythm_streak_days: currentStreak,
    longest_sustainable_streak: longestStreak,
    grace_days_allowance: restDaysPerWeek,
    days_since_last_log: daysSinceLastLog,
    return_to_ascent_needed: returnToAscentNeeded,
    comeback_detected: comebackDetected,
    adaptive_suggestion: adaptiveSuggestion,
    weekday_avg_questions: round2(mean(weekdayQ)),
    weekend_avg_questions: round2(mean(weekendQ)),
    calendar_heatmap: calendarHeatmap
  };
}

export function computePerformanceDimensions({
  dailyLogs,
  mocks,
  mockResults,
  errorLogs,
  blueprint,
  consistency,
  sectionPerformance = []
}) {
  const totalQuestions = dailyLogs.reduce((s, d) => s + Number(d.total_questions || 0), 0);
  const totalSetsCompleted = dailyLogs.reduce((s, d) => s + Number(d.metadata?.sets_completed || 0), 0);
  const totalStudyMinutes = dailyLogs.reduce((s, d) => s + Number(d.duration_minutes || 0), 0);

  const sectionVolume = {};
  for (const d of dailyLogs) {
    for (const [k, v] of Object.entries(d.section_counts || {})) {
      const ck = canonicalSectionKey(k);
      sectionVolume[ck] = (sectionVolume[ck] || 0) + Number(v || 0);
    }
  }

  // Strictly comparable mocks ONLY (exact type + blueprint + max_marks + marking scheme + section structure)
  const { type: comparableType, mocks: comparableMocks, normalized_pct_avg: normalizedPctAvg } = selectComparableMocks(
    mocks,
    mockResults
  );
  const comparableMockIds = new Set(comparableMocks.map((m) => m.id).filter(Boolean));

  const totalAttemptedMocks = comparableMocks.reduce((s, m) => s + Number(m.total_attempted || 0), 0);
  const totalCorrectMocks = comparableMocks.reduce((s, m) => s + Number(m.total_correct || 0), 0);
  const totalAvailableMocks = comparableMocks.reduce((s, m) => s + Number(m.total_questions || 0), 0);
  const totalMockMinutes = comparableMocks.reduce(
    (s, m) => s + Number(m.time_taken_minutes || m.duration_minutes || 0),
    0
  );

  const attemptAccuracy = totalAttemptedMocks > 0 ? round2((totalCorrectMocks / totalAttemptedMocks) * 100) : 0;
  const attemptRate = totalAvailableMocks > 0 ? round2((totalAttemptedMocks / totalAvailableMocks) * 100) : 0;
  const avgNetScore = comparableMocks.length > 0 ? round2(mean(comparableMocks.map((m) => Number(m.net_score || 0)))) : 0;
  const latestNetScore =
    comparableMocks.length > 0 ? Number(comparableMocks[comparableMocks.length - 1].net_score || 0) : 0;

  // Separate mock-linked vs practice-linked error density (never divide practice errors by mock attempts!)
  const totalErrorOccurrences = errorLogs.reduce((s, e) => s + Number(e.occurrence_count || 1), 0);
  const mockErrorOcc = errorLogs
    .filter((e) => Boolean(e.mock_id))
    .reduce((s, e) => s + Number(e.occurrence_count || 1), 0);
  const practiceErrorOcc = Math.max(0, totalErrorOccurrences - mockErrorOcc);
  const mockErrorDensity = totalAttemptedMocks > 0 && mockErrorOcc > 0 ? round2((mockErrorOcc / totalAttemptedMocks) * 100) : null;
  const practiceErrorDensity = totalQuestions > 0 && practiceErrorOcc > 0 ? round2((practiceErrorOcc / totalQuestions) * 100) : null;
  const errorDensity =
    mockErrorDensity !== null
      ? mockErrorDensity
      : practiceErrorDensity !== null
        ? practiceErrorDensity
        : totalErrorOccurrences > 0 && (totalAttemptedMocks + totalQuestions) > 0
          ? round2((totalErrorOccurrences / (totalAttemptedMocks + totalQuestions)) * 100)
          : 0;
  const errorDensityBasis =
    mockErrorDensity !== null
      ? 'mock errors / 100 mock attempts'
      : practiceErrorDensity !== null
        ? 'practice errors / 100 practice Qs'
        : 'total errors / 100 attempts';

  // Composite Repeat Error Rate: match section + primary_error_code + root_cause (not code alone)
  const compositeCounts = {};
  for (const e of errorLogs) {
    const key = `${String(e.section || '').toLowerCase()}|${e.primary_error_code}|${String(e.root_cause || 'not sure').toLowerCase()}`;
    compositeCounts[key] = (compositeCounts[key] || 0) + Number(e.occurrence_count || 1);
  }
  const repeatedCount = errorLogs
    .filter((e) => {
      const key = `${String(e.section || '').toLowerCase()}|${e.primary_error_code}|${String(e.root_cause || 'not sure').toLowerCase()}`;
      return e.is_repeated || (compositeCounts[key] || 0) > 1;
    })
    .reduce((s, e) => s + Number(e.occurrence_count || 1), 0);
  const repeatErrorRate = totalErrorOccurrences > 0 ? round2((repeatedCount / totalErrorOccurrences) * 100) : 0;

  // Section-wise daily practice accuracy rollup from public.section_performance
  const dailyPracticeAccuracy = {};
  for (const sp of sectionPerformance || []) {
    const k = canonicalSectionKey(sp.section_key);
    if (!k) continue;
    if (!dailyPracticeAccuracy[k]) dailyPracticeAccuracy[k] = { attempted: 0, correct: 0, wrong: 0 };
    dailyPracticeAccuracy[k].attempted += Number(sp.attempted || 0);
    dailyPracticeAccuracy[k].correct += Number(sp.correct || 0);
    dailyPracticeAccuracy[k].wrong += Number(sp.wrong || 0);
  }
  for (const k of Object.keys(dailyPracticeAccuracy)) {
    const b = dailyPracticeAccuracy[k];
    b.accuracy = b.attempted > 0 ? round2((b.correct / b.attempted) * 100) : null;
  }

  // Bug 3 Fix: Section breakdown ONLY uses mockResults belonging to the selected comparable mock group!
  const comparableResults =
    comparableMockIds.size > 0
      ? (mockResults || []).filter((r) => !r.mock_id || comparableMockIds.has(r.mock_id))
      : [];

  const bySection = {};
  for (const r of comparableResults) {
    const sk = canonicalSectionKey(r.section_key);
    if (!bySection[sk]) {
      bySection[sk] = { label: r.section_label || sk, scores: [], accuracies: [], attemptRates: [], times: [] };
    }
    const b = bySection[sk];
    b.scores.push(Number(r.marks || 0));
    b.accuracies.push(Number(r.accuracy || 0));
    b.attemptRates.push(Number(r.attempt_rate || 0));
    if (r.time_minutes) b.times.push(Number(r.time_minutes));
  }

  const sectionBreakdown = {};
  for (const [k, b] of Object.entries(bySection)) {
    const totalT = b.times.reduce((a, x) => a + x, 0);
    const totalM = b.scores.reduce((a, x) => a + x, 0);
    sectionBreakdown[k] = {
      label: b.label,
      mocks_count: b.scores.length,
      avg_marks: round2(mean(b.scores)),
      best_marks: Math.max(...b.scores),
      latest_marks: b.scores[b.scores.length - 1] ?? 0,
      avg_accuracy: round2(mean(b.accuracies)),
      best_accuracy: Math.max(...b.accuracies),
      avg_attempt_rate: round2(mean(b.attemptRates)),
      std_dev: round2(stdDev(b.scores)),
      avg_time_minutes: b.times.length ? round2(mean(b.times)) : null,
      efficiency_marks_per_min: totalT > 0 ? round2(totalM / totalT) : null,
      practice_volume: sectionVolume[k] || 0,
      daily_practice_accuracy: dailyPracticeAccuracy[k]?.accuracy ?? null
    };
  }

  const overallSectionConsistency =
    comparableMocks.length >= 2 ? round2(stdDev(comparableMocks.map((m) => Number(m.net_score || 0)))) : null;

  const bpSections = Array.isArray(blueprint?.sections) ? blueprint.sections.filter((s) => s.enabled !== false) : [];
  const bpTotalQ = bpSections.reduce((s, x) => s + Number(x.questions || 0), 0) || 120;
  let balanceDeviation = 0;
  const practiceBalanceDetail = bpSections.map((s) => {
    const targetPct = round2((Number(s.questions || 0) / bpTotalQ) * 100);
    const actualQ = sectionVolume[canonicalSectionKey(s.key)] || 0;
    const actualPct = totalQuestions > 0 ? round2((actualQ / totalQuestions) * 100) : 0;
    balanceDeviation += Math.abs(targetPct - actualPct);
    return { key: s.key, label: s.label, target_pct: targetPct, actual_pct: actualPct, actual_questions: actualQ, gap_pct: round2(actualPct - targetPct) };
  });
  const practiceBalanceScore = totalQuestions > 0 ? round2(Math.max(0, 100 - balanceDeviation / 2)) : 0;

  const mockMarksPerMin =
    totalMockMinutes > 0
      ? round2(comparableMocks.reduce((s, m) => s + Number(m.net_score || 0), 0) / totalMockMinutes)
      : null;
  const practiceQsPerMin = totalStudyMinutes > 0 ? round2(totalQuestions / totalStudyMinutes) : null;
  const efficiencyMarksPerMin = mockMarksPerMin !== null ? mockMarksPerMin : practiceQsPerMin !== null ? practiceQsPerMin : 0;
  const efficiencyUnit = mockMarksPerMin !== null ? 'marks/min' : practiceQsPerMin !== null ? 'qs/min' : 'n/a';

  // Improvement velocity is NULL when < 2 comparable mocks exist (never mixes full & sectional or 100 vs 120!)
  const rawSlope = linearSlope(comparableMocks.map((m) => Number(m.net_score || 0)));
  const improvementVelocity = rawSlope === null ? null : round2(rawSlope);

  // Retention Score: Resolved + Monitoring (>= 7 days held without reopening) vs Reopened
  const nowMs = Date.now();
  const SEVEN_DAYS_MS = 7 * 86400000;
  const isMatureMonitoring = (e) => {
    if (e.status !== 'Monitoring') return false;
    const refTs = e.updated_at || e.error_date;
    if (!refTs) return false;
    const t = new Date(refTs).getTime();
    return Number.isFinite(t) && nowMs - t >= SEVEN_DAYS_MS;
  };
  const trackedErrors = errorLogs.filter((e) => e.status === 'Resolved' || e.status === 'Reopened' || isMatureMonitoring(e));
  const retentionPct =
    trackedErrors.length > 0
      ? round2((trackedErrors.filter((e) => e.status !== 'Reopened').length / trackedErrors.length) * 100)
      : null;

  return {
    practice_volume: totalQuestions,
    sets_completed: totalSetsCompleted,
    total_study_minutes: totalStudyMinutes,
    attempt_accuracy: attemptAccuracy,
    attempt_rate: attemptRate,
    avg_net_score: avgNetScore,
    normalized_pct_avg: normalizedPctAvg,
    latest_net_score: latestNetScore,
    comparable_mock_type: comparableType,
    comparable_mock_count: comparableMocks.length,
    error_density: errorDensity,
    error_density_basis: errorDensityBasis,
    mock_error_density: mockErrorDensity,
    practice_error_density: practiceErrorDensity,
    repeat_error_rate: repeatErrorRate,
    section_consistency_sd: overallSectionConsistency,
    practice_balance_score: practiceBalanceScore,
    practice_balance_detail: practiceBalanceDetail,
    efficiency: efficiencyMarksPerMin,
    efficiency_unit: efficiencyUnit,
    mock_marks_per_min: mockMarksPerMin,
    practice_qs_per_min: practiceQsPerMin,
    improvement_velocity: improvementVelocity,
    retention_pct: retentionPct,
    execution_consistency_pct: consistency.weekly_consistency_pct,
    section_breakdown: sectionBreakdown,
    section_volume: sectionVolume,
    daily_practice_accuracy: dailyPracticeAccuracy
  };
}

export function computeAdvancedDetectors({
  dailyLogs,
  mocks,
  mockResults,
  errorLogs,
  dimensions,
  consistency,
  profile,
  refDate = new Date()
}) {
  const tz = profile?.timezone || 'Asia/Kolkata';
  const detectors = [];
  const { mocks: compMocks, comparable_results: compResults } = selectComparableMocks(mocks, mockResults);

  // 1. Weakness Convergence & Section Dependency
  const rootMap = {};
  for (const e of errorLogs) {
    const rc = e.root_cause || 'Not sure';
    if (rc === 'Not sure' || rc === 'Other') continue;
    if (!rootMap[rc]) rootMap[rc] = { codes: new Set(), sections: new Set(), count: 0 };
    rootMap[rc].codes.add(e.primary_error_code);
    rootMap[rc].sections.add(e.section);
    rootMap[rc].count += Number(e.occurrence_count || 1);
  }
  const topConv = Object.entries(rootMap).filter(([, v]) => v.codes.size >= 2).sort((a, b) => b[1].count - a[1].count)[0];
  detectors.push({
    id: 'weakness_convergence',
    layer: 'Error Intelligence',
    title: 'Weakness Convergence & Cross-Section Dependency',
    status: topConv ? 'alert' : 'clear',
    summary: topConv
      ? `"${topConv[0]}" drives ${topConv[1].count} mistakes across ${topConv[1].codes.size} error codes and ${topConv[1].sections.size} section(s).`
      : 'No multi-code root-cause convergence detected yet.'
  });

  // 2. Mistake Migration
  const cutoff14 = getLocalIsoDateDaysAgo(14, tz, refDate);
  const oldCodes = new Set(errorLogs.filter((e) => e.error_date < cutoff14 && e.status === 'Resolved').map((e) => e.primary_error_code));
  const newCodes = errorLogs.filter((e) => e.error_date >= cutoff14 && !oldCodes.has(e.primary_error_code));
  const migration = oldCodes.size >= 1 && newCodes.length >= 2;
  detectors.push({
    id: 'mistake_migration',
    layer: 'Error Intelligence',
    title: 'Mistake Migration',
    status: migration ? 'info' : 'clear',
    summary: migration
      ? `Resolved ${oldCodes.size} older error type(s), while ${newCodes[0].primary_error_code} emerged recently — watch for error shifting.`
      : 'No mistake migration pattern detected.'
  });

  // 3. Trend Divergence
  const recentLogs = [...dailyLogs].sort((a, b) => String(a.log_date).localeCompare(String(b.log_date))).slice(-14);
  const volSlope = linearSlope(recentLogs.map((l) => Number(l.total_questions || 0))) ?? 0;
  const accSlope = linearSlope(compMocks.slice(-5).map((m) => Number(m.accuracy || 0))) ?? 0;
  const divergent = recentLogs.length >= 4 && compMocks.length >= 3 && volSlope > 1 && accSlope < -0.5;
  detectors.push({
    id: 'trend_divergence',
    layer: 'Performance Intelligence',
    title: 'Preparation vs Performance Divergence',
    status: divergent ? 'warning' : 'clear',
    summary: divergent
      ? `Practice volume rising (+${round2(volSlope)} q/day) while comparable mock accuracy slipped (${round2(accSlope)}%/mock).`
      : 'Practice volume and accuracy trends are aligned.'
  });

  // 4. Performance Stagnation
  const stagnant = Object.values(dimensions.section_breakdown).filter((s) => s.mocks_count >= 3 && s.std_dev <= 1.25).map((s) => s.label);
  detectors.push({
    id: 'performance_stagnation',
    layer: 'Performance Intelligence',
    title: 'Performance Stagnation',
    status: stagnant.length ? 'warning' : 'clear',
    summary: stagnant.length ? `${stagnant.join(', ')} plateaued within ±1.25 marks across 3+ mocks.` : 'No multi-mock section plateau detected.'
  });

  // 5. False Improvement Detection
  let falseImp = false;
  if (compMocks.length >= 2) {
    const prev = compMocks[compMocks.length - 2];
    const curr = compMocks[compMocks.length - 1];
    falseImp =
      Number(curr.net_score) > Number(prev.net_score) &&
      (Number(curr.accuracy) < Number(prev.accuracy) - 2 || (curr.difficulty && prev.difficulty && curr.difficulty < prev.difficulty));
  }
  detectors.push({
    id: 'false_improvement',
    layer: 'Strategy Intelligence',
    title: 'False Improvement & Provider Adjustment',
    status: falseImp ? 'warning' : 'clear',
    summary: falseImp ? 'Latest net score rose while accuracy or paper difficulty dropped. Verify on a harder comparable paper.' : 'Score gains align with accuracy and difficulty.'
  });

  // 6. Section Imbalance
  const under = dimensions.practice_balance_detail.filter((s) => s.gap_pct < -8 && dimensions.practice_volume >= 50).sort((a, b) => a.gap_pct - b.gap_pct);
  detectors.push({
    id: 'section_imbalance',
    layer: 'Strategy Intelligence',
    title: 'Section Imbalance',
    status: under.length ? 'warning' : 'clear',
    summary: under.length ? `${under[0].label} is ${Math.abs(under[0].gap_pct)}% under-practiced vs blueprint share.` : 'Practice share aligns with active blueprint.'
  });

  // 7. Consistency Decay
  const decay = !consistency.campaign_paused && consistency.prev_7_active_days >= 3 && consistency.last_7_active_days < consistency.prev_7_active_days - 1;
  detectors.push({
    id: 'consistency_decay',
    layer: 'Activity Intelligence',
    title: 'Consistency Decay Early Warning',
    status: decay ? 'warning' : 'clear',
    summary: decay
      ? `Active study days dipped from ${consistency.prev_7_active_days} last week to ${consistency.last_7_active_days} this week.`
      : 'Weekly study cadence is stable.'
  });

  // 8. Confidence Calibration
  const highConfWrong = errorLogs.filter((e) => e.confidence === 'High' && e.outcome === 'Wrong').length;
  const totalTaggedConf = errorLogs.filter((e) => e.outcome === 'Wrong').length;
  const overConfPct = totalTaggedConf >= 5 ? round2((highConfWrong / totalTaggedConf) * 100) : 0;
  detectors.push({
    id: 'confidence_calibration',
    layer: 'Error Intelligence',
    title: 'Confidence Calibration',
    status: overConfPct >= 35 ? 'alert' : 'clear',
    summary:
      totalTaggedConf >= 5
        ? `${overConfPct}% of wrong answers (${highConfWrong}/${totalTaggedConf}) were marked High Confidence — ${overConfPct >= 35 ? 'sign of blind-spot overconfidence.' : 'well-calibrated self-assessment.'}`
        : 'Log confidence tags on 5+ wrong answers to measure calibration.'
  });

  // 9. Recovery Speed
  let recStatus = 'info';
  let recMsg = 'Needs 3+ comparable mocks to measure post-dip recovery speed.';
  if (compMocks.length >= 3) {
    let minI = 0;
    for (let i = 1; i < compMocks.length - 1; i++) if (Number(compMocks[i].net_score) < Number(compMocks[minI].net_score)) minI = i;
    const delta = round2(Number(compMocks[minI + 1].net_score) - Number(compMocks[minI].net_score));
    recStatus = delta > 0 ? 'positive' : 'warning';
    recMsg = delta > 0 ? `Bounced back +${delta} marks immediately after ${compMocks[minI].name}.` : `No bounce-back yet after ${compMocks[minI].name} (${delta} marks).`;
  }
  detectors.push({ id: 'recovery_analysis', layer: 'Performance Intelligence', title: 'Recovery Speed', status: recStatus, summary: recMsg });

  // 10. Mock Provider Analysis
  const byProv = {};
  for (const m of compMocks) {
    const p = m.provider || 'Unspecified';
    if (!byProv[p]) byProv[p] = { count: 0, scores: [], accuracies: [], difficulties: [] };
    byProv[p].count++;
    byProv[p].scores.push(Number(m.net_score || 0));
    byProv[p].accuracies.push(Number(m.accuracy || 0));
    if (m.difficulty) byProv[p].difficulties.push(Number(m.difficulty));
  }
  const providers = Object.entries(byProv).map(([provider, v]) => ({
    provider, count: v.count, avg_score: round2(mean(v.scores)), avg_accuracy: round2(mean(v.accuracies)), avg_difficulty: v.difficulties.length ? round2(mean(v.difficulties)) : null
  }));
  detectors.push({
    id: 'mock_provider_analysis',
    layer: 'Strategy Intelligence',
    title: 'Mock Provider Analysis',
    status: providers.length >= 2 ? 'info' : 'clear',
    summary: providers.length >= 2 ? `Tracking ${providers.length} providers on comparable mocks. Hardest average: ${[...providers].sort((a, b) => a.avg_score - b.avg_score)[0].provider}.` : 'Add comparable mocks from 2+ providers for cross-source calibration.',
    providers
  });

  // 11. Data Quality Warnings
  const missingTiming = mocks.filter((m) => !m.time_taken_minutes).length;
  const incompleteAutopsies = mocks.filter((m) => !m.autopsy_completed).length;
  detectors.push({
    id: 'data_quality',
    layer: 'Readiness Intelligence',
    title: 'Data Quality & Missing Evidence',
    status: missingTiming > 0 || incompleteAutopsies > 2 ? 'info' : 'clear',
    summary:
      mocks.length === 0
        ? 'No mocks logged yet — readiness cannot be assessed.'
        : `${missingTiming} mock(s) lack section timing; ${incompleteAutopsies} mock(s) await autopsy completion.`
  });

  // 12. Goal Realism (strictly comparable full mocks only — never blends incompatible full mocks)
  const target = Number(profile?.target_score || 110);
  const compFullGroup = selectComparableMocks(mocks.filter((m) => m.mock_type === 'full'), mockResults);
  const fullOnly = compFullGroup.mocks;
  const fullAvg = fullOnly.length ? round2(mean(fullOnly.map((m) => Number(m.net_score || 0)))) : null;
  const gapToTarget = fullAvg !== null ? round2(target - fullAvg) : null;
  detectors.push({
    id: 'goal_realism',
    layer: 'Readiness Intelligence',
    title: 'Goal Realism Check (No AIR Guarantee)',
    status: gapToTarget !== null && gapToTarget > 25 ? 'info' : 'positive',
    summary:
      gapToTarget !== null
        ? `Target ${target} vs full-mock average ${fullAvg} (gap: ${gapToTarget > 0 ? `+${gapToTarget}` : gapToTarget} marks). Velocity: ${dimensions.improvement_velocity === null ? 'needs 2+ full mocks' : `${dimensions.improvement_velocity >= 0 ? '+' : ''}${dimensions.improvement_velocity}/mock`}.`
        : `Aspirational target set at ${target}. Log 2+ full-length mocks to evaluate realistic trajectory.`
  });

  return detectors;
}

export function computeWeeklyDiscovery({ mocks, mockResults = [], errorLogs, dimensions, consistency }) {
  const full = selectComparableMocks(mocks.filter((m) => m.mock_type === 'full'), mockResults).mocks;
  if (full.length >= 3) {
    const last3 = full.slice(-3);
    if (last3[2].accuracy > last3[0].accuracy + 3) {
      return {
        tone: 'positive',
        headline: 'Sustained Accuracy Climb',
        detail: `Your full-mock accuracy improved from ${last3[0].accuracy}% (${last3[0].name}) to ${last3[2].accuracy}% (${last3[2].name}) across your last 3 comparable mocks.`
      };
    }
  }
  const codeCounts = {};
  for (const e of errorLogs) codeCounts[e.primary_error_code] = (codeCounts[e.primary_error_code] || 0) + Number(e.occurrence_count || 1);
  const topErr = Object.entries(codeCounts).sort((a, b) => b[1] - a[1])[0];
  if (topErr && topErr[1] >= 3) {
    return {
      tone: 'warning',
      headline: 'Most Persistent Mistake Signal',
      detail: `${topErr[0]} (${TAXONOMY_MAP[topErr[0]]?.label || topErr[0]}) remains your highest-frequency error (${topErr[1]} occurrences). Target this before adding new practice volume.`
    };
  }
  if (dimensions.practice_volume >= 50 || dimensions.sets_completed >= 5) {
    return {
      tone: 'info',
      headline: 'Weekly Rhythm Snapshot',
      detail: `You logged ${dimensions.practice_volume} questions${dimensions.sets_completed ? ` and ${dimensions.sets_completed} sets` : ''} across ${consistency.total_active_days} active day(s) with ${consistency.weekly_consistency_pct}% weekly consistency.`
    };
  }
  return {
    tone: 'info',
    headline: 'Establishing Your Baseline',
    detail: 'Log your first week of Daily Pulse entries, errors, and a diagnostic mock to unlock evidence-backed weekly discoveries.'
  };
}

export function computePersonalRecords({ dailyLogs, mocks, errorLogs, dimensions, consistency }) {
  const fullMocks = mocks.filter((m) => m.mock_type === 'full');
  const bestMock = fullMocks.length ? [...fullMocks].sort((a, b) => Number(b.net_score) - Number(a.net_score))[0] : mocks[0] || null;

  const secList = Object.values(dimensions.section_breakdown || {});
  const bestSecAcc = secList.length ? [...secList].sort((a, b) => b.best_accuracy - a.best_accuracy)[0] : null;
  const bestEfficiency = secList.filter((s) => s.efficiency_marks_per_min).sort((a, b) => b.efficiency_marks_per_min - a.efficiency_marks_per_min)[0] || null;

  const sortedLogs = [...dailyLogs].sort((a, b) => String(a.log_date).localeCompare(String(b.log_date)));
  let bestWeekVol = 0;
  for (let i = 0; i < sortedLogs.length; i++) {
    const start = new Date(`${sortedLogs[i].log_date}T00:00:00Z`).getTime();
    let sum = 0;
    for (let j = i; j < sortedLogs.length; j++) {
      const cur = new Date(`${sortedLogs[j].log_date}T00:00:00Z`).getTime();
      if (cur - start <= 6 * 86400000) sum += Number(sortedLogs[j].total_questions || 0);
      else break;
    }
    if (sum > bestWeekVol) bestWeekVol = sum;
  }

  const resolvedByCode = {};
  for (const e of errorLogs.filter((x) => x.status === 'Resolved')) {
    resolvedByCode[e.primary_error_code] = (resolvedByCode[e.primary_error_code] || 0) + 1;
  }
  const topResolved = Object.entries(resolvedByCode).sort((a, b) => b[1] - a[1])[0] || null;

  return {
    best_mock: bestMock ? `${bestMock.net_score}/${bestMock.max_marks} (${bestMock.name})` : 'No mock yet',
    best_section_accuracy: bestSecAcc ? `${bestSecAcc.best_accuracy}% (${bestSecAcc.label})` : 'No section data yet',
    highest_weekly_volume: bestWeekVol ? `${bestWeekVol} questions / 7d` : '0 questions',
    longest_sustainable_streak: `${consistency.longest_sustainable_streak} days`,
    most_resolved_error: topResolved ? `${topResolved[0]} (${topResolved[1]} resolved)` : 'None resolved yet',
    best_timed_efficiency: bestEfficiency ? `${bestEfficiency.efficiency_marks_per_min} marks/min (${bestEfficiency.label})` : 'Add section timings'
  };
}

export function computeJourneyArchive({ dailyLogs, mocks, errorLogs, unlockedRewards }) {
  const events = [];
  const sortedLogs = [...dailyLogs].sort((a, b) => String(a.log_date).localeCompare(String(b.log_date)));
  const sortedMocks = [...mocks].sort((a, b) => String(a.mock_date).localeCompare(String(b.mock_date)));
  const sortedErrors = [...errorLogs].sort((a, b) => String(a.error_date).localeCompare(String(b.error_date)));

  if (sortedLogs.length) {
    events.push({ date: sortedLogs[0].log_date, tag: 'ORIGIN', title: 'First Recorded Preparation Day', evidence: `${sortedLogs[0].total_questions} questions logged.` });
  }
  if (sortedMocks.length) {
    events.push({ date: sortedMocks[0].mock_date, tag: 'BASELINE', title: `First Mock: ${sortedMocks[0].name}`, evidence: `Scored ${sortedMocks[0].net_score}/${sortedMocks[0].max_marks} (${sortedMocks[0].accuracy}% accuracy).` });
  }
  let pb = -Infinity;
  for (const m of sortedMocks.filter((x) => x.mock_type === 'full')) {
    if (Number(m.net_score) > pb) {
      if (pb !== -Infinity) {
        events.push({ date: m.mock_date, tag: 'PERSONAL BEST', title: `New Personal Best: ${m.net_score}/${m.max_marks}`, evidence: `${m.name} (+${round2(Number(m.net_score) - pb)} over previous record).` });
      }
      pb = Number(m.net_score);
    }
  }
  const firstResolved = sortedErrors.find((e) => e.status === 'Resolved');
  if (firstResolved) {
    events.push({ date: firstResolved.error_date, tag: 'FORGE', title: `First Error Eliminated (${firstResolved.primary_error_code})`, evidence: `${TAXONOMY_MAP[firstResolved.primary_error_code]?.label || ''}` });
  }
  for (const r of (unlockedRewards || []).filter((x) => ['Epic', 'Legendary', 'Mythic'].includes(x.rarity)).slice(0, 5)) {
    events.push({ date: String(r.unlocked_at || '').slice(0, 10), tag: r.rarity.toUpperCase(), title: `Unlocked ${r.name}`, evidence: `${r.reward_type} added to Hall of Fame.` });
  }
  return events.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

export function computePersonalPerformanceTwin({ dailyLogs, mocks, mockResults, errorLogs, dimensions, consistency, confidence }) {
  const { mocks: compMocks, type: compType, comparable_results: compResults, normalized_pct_avg: compNormAvg, limitations: compLimitations } = selectComparableMocks(mocks, mockResults);

  const months = {};
  for (const log of dailyLogs) {
    const mKey = String(log.log_date).slice(0, 7);
    if (!months[mKey]) months[mKey] = { month: mKey, questions: 0, active_days: 0, mock_scores: [], accuracies: [] };
    months[mKey].questions += Number(log.total_questions || 0);
    if (Number(log.total_questions || 0) > 0 || Number(log.metadata?.sets_completed || 0) > 0) months[mKey].active_days++;
  }
  for (const m of compMocks) {
    const mKey = String(m.mock_date).slice(0, 7);
    if (!months[mKey]) months[mKey] = { month: mKey, questions: 0, active_days: 0, mock_scores: [], accuracies: [] };
    months[mKey].mock_scores.push(Number(m.net_score || 0));
    months[mKey].accuracies.push(Number(m.accuracy || 0));
  }
  const monthlySeries = Object.values(months).sort((a, b) => a.month.localeCompare(b.month)).map((x) => ({
    month: x.month, questions: x.questions, active_days: x.active_days, mock_count: x.mock_scores.length,
    avg_score: x.mock_scores.length ? round2(mean(x.mock_scores)) : null,
    avg_accuracy: x.accuracies.length ? round2(mean(x.accuracies)) : null
  }));

  const secProgress = {};
  for (const r of compResults) {
    const sk = canonicalSectionKey(r.section_key);
    if (!secProgress[sk]) secProgress[sk] = { label: r.section_label || sk, marks: [] };
    secProgress[sk].marks.push(Number(r.marks || 0));
  }
  const sectionDeltas = Object.entries(secProgress).filter(([, v]) => v.marks.length >= 2).map(([key, v]) => ({
    key, label: v.label, first: v.marks[0], latest: v.marks[v.marks.length - 1], delta: round2(v.marks[v.marks.length - 1] - v.marks[0])
  })).sort((a, b) => b.delta - a.delta);

  const eliminatedErrors = errorLogs.filter((e) => e.status === 'Resolved');
  const persistentErrors = errorLogs
    .filter((e) => e.is_repeated || e.status === 'Reopened' || Number(e.occurrence_count || 1) >= 2)
    .sort((a, b) => Number(b.occurrence_count || 1) - Number(a.occurrence_count || 1));

  const bestMonth = [...monthlySeries].filter((m) => m.questions > 0 || m.mock_count > 0)
    .sort((a, b) => ((b.avg_score || 0) * 0.5 + (b.avg_accuracy || 0) * 0.3 + b.active_days * 1.2) - ((a.avg_score || 0) * 0.5 + (a.avg_accuracy || 0) * 0.3 + a.active_days * 1.2))[0] || null;

  const velText =
    dimensions.improvement_velocity === null
      ? 'needs 2+ comparable mocks'
      : `${dimensions.improvement_velocity >= 0 ? '+' : ''}${dimensions.improvement_velocity}/mock`;

  const fiveLayers = [
    { num: '01', name: 'Activity Intelligence', summary: `${dimensions.practice_volume} questions${dimensions.sets_completed ? ` · ${dimensions.sets_completed} sets` : ''} across ${consistency.total_active_days} active day(s) (${dimensions.total_study_minutes} min).` },
    { num: '02', name: 'Performance Intelligence', summary: compMocks.length ? `${compType.toUpperCase()} avg ${dimensions.avg_net_score}, accuracy ${dimensions.attempt_accuracy}%, velocity ${velText}.` : 'Record comparable mocks to measure trajectory.' },
    { num: '03', name: 'Error Intelligence', summary: `${errorLogs.length} classified mistakes · ${dimensions.repeat_error_rate}% repeat rate · ${eliminatedErrors.length} verified resolved.` },
    { num: '04', name: 'Strategy Intelligence', summary: `Attempt rate ${dimensions.attempt_rate}% · Blueprint balance ${dimensions.practice_balance_score}/100 · SD ${dimensions.section_consistency_sd === null ? 'N/A' : `±${dimensions.section_consistency_sd}`}.` },
    { num: '05', name: 'Readiness Intelligence', summary: `Evidence confidence: ${confidence.level} (${confidence.score}/100). ${confidence.sample_sizes.full_mocks < 5 ? `Need ${5 - confidence.sample_sizes.full_mocks} more full mock(s) for Strong confidence.` : 'Multi-mock evidence threshold reached.'}` }
  ];

  return {
    five_layers: fiveLayers,
    comparable_mock_type: compType,
    starting_anchor: compMocks.length ? `${compMocks[0].name} (${compMocks[0].mock_date}): ${compMocks[0].net_score}/${compMocks[0].max_marks} (${compMocks[0].accuracy}% acc)` : 'No baseline mock recorded yet.',
    current_standing: compMocks.length ? `${compMocks[compMocks.length - 1].name} (${compMocks[compMocks.length - 1].mock_date}): ${compMocks[compMocks.length - 1].net_score}/${compMocks[compMocks.length - 1].max_marks} (${compMocks[compMocks.length - 1].accuracy}% acc)` : 'Record your first mock to establish standing.',
    net_delta_since_start: compMocks.length >= 2 ? round2(Number(compMocks[compMocks.length - 1].net_score) - Number(compMocks[0].net_score)) : null,
    most_improved_section: sectionDeltas[0] || null,
    most_declining_section: sectionDeltas.length > 1 ? sectionDeltas[sectionDeltas.length - 1] : null,
    eliminated_errors_count: eliminatedErrors.length,
    persistent_risk_errors: persistentErrors.slice(0, 5).map((e) => ({
      code: e.primary_error_code, label: TAXONOMY_MAP[e.primary_error_code]?.label || e.primary_error_code, section: e.section, occurrences: Number(e.occurrence_count || 1), status: e.status
    })),
    best_month: bestMonth,
    monthly_series: monthlySeries,
    consistency_summary: `${consistency.weekly_consistency_pct}% weekly · ${consistency.monthly_rhythm_pct}% 30-day rhythm · ${consistency.total_active_days} active day(s)`,
    self_vs_self: compMocks.length >= 2 ? `Median ${round2(median(compMocks.map((m) => Number(m.net_score))))} across ${compMocks.length} comparable ${compType} mock(s).` : 'Needs 2+ comparable mocks for self-vs-self comparison.'
  };
}

export function computeMockAutopsy(mock, sections, linkedErrors, allMocks, allMockResults = []) {
  const resultsByMockId = new Map();
  for (const r of allMockResults || []) {
    if (!r.mock_id) continue;
    if (!resultsByMockId.has(r.mock_id)) resultsByMockId.set(r.mock_id, []);
    resultsByMockId.get(r.mock_id).push(r);
  }
  if (mock?.id && Array.isArray(sections) && sections.length && !resultsByMockId.has(mock.id)) {
    resultsByMockId.set(mock.id, sections);
  }
  const targetSig = getMockComparabilitySignature(mock, resultsByMockId);
  const comparable = (allMocks || [])
    .filter((m) => m.id !== mock.id && getMockComparabilitySignature(m, resultsByMockId) === targetSig && String(m.mock_date) <= String(mock.mock_date))
    .sort((a, b) => String(b.mock_date).localeCompare(String(a.mock_date)));
  const prev = comparable[0] || null;
  const strategicFlags = [];
  if (Number(mock.attempt_rate) > 92 && Number(mock.accuracy) < 75) strategicFlags.push('Over-attempting detected: high attempt rate with <75% accuracy caused avoidable negative marks.');
  if (Number(mock.attempt_rate) < 70 && Number(mock.accuracy) > 85) strategicFlags.push('Under-attempting detected: high accuracy suggests leaving accessible questions unattempted.');
  if (Number(mock.total_unattempted) > Math.round(Number(mock.total_questions) * 0.25)) strategicFlags.push(`High unfinished count (${mock.total_unattempted}/${mock.total_questions} skipped). Check pacing.`);
  const timedSections = sections.filter((s) => s.time_minutes && s.time_minutes > 0);
  if (timedSections.length >= 2) {
    const totalT = timedSections.reduce((a, s) => a + Number(s.time_minutes), 0);
    for (const s of timedSections) {
      const timeShare = (Number(s.time_minutes) / totalT) * 100;
      const qShare = (Number(s.total_questions) / Math.max(1, Number(mock.total_questions))) * 100;
      if (timeShare - qShare > 12) strategicFlags.push(`Excessive time in ${s.section_label}: ${s.time_minutes}m (${round2(timeShare)}% of time for ${round2(qShare)}% of paper).`);
    }
  }
  if (!strategicFlags.length) strategicFlags.push('Balanced attempt-rate and time profile across recorded sections.');
  const cwRatio = Number(mock.total_wrong) > 0 ? round2(Number(mock.total_correct) / Number(mock.total_wrong)) : Number(mock.total_correct);
  return {
    delta_vs_prev: prev ? round2(Number(mock.net_score) - Number(prev.net_score)) : null,
    prev_mock_name: prev ? prev.name : null,
    correct_to_wrong_ratio: cwRatio,
    negative_marks_lost: Number(mock.negative_marks || 0),
    linked_errors_count: linkedErrors.length,
    repeat_errors_in_mock: linkedErrors.filter((e) => e.is_repeated).length,
    strategic_flags: strategicFlags
  };
}

// ============================================================================
// V8 SMART QUESTION-LEVEL & PLAIN-ENGLISH ANALYTICS ENGINE
// ============================================================================
export function computeV8QuestionAnalytics({
  questionLogs = [],
  sessions = [],
  mocks = [],
  errorLogs = [],
  dailyLogs = [],
  blueprint = null
}) {
  const posMark = Number(blueprint?.positive_mark ?? 1);
  const negMark = Number(blueprint?.negative_mark ?? 0.25);
  const oppLoss = round2(posMark + negMark);
  const qList = Array.isArray(questionLogs) ? questionLogs : [];
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalSkipped = 0;

  const bySection = {
    english: { label: 'English', total: 0, correct: 0, wrong: 0, skipped: 0, marks_lost: 0 },
    legal: { label: 'Legal Reasoning', total: 0, correct: 0, wrong: 0, skipped: 0, marks_lost: 0 },
    logical: { label: 'Logical Reasoning', total: 0, correct: 0, wrong: 0, skipped: 0, marks_lost: 0 },
    qt: { label: 'Quantitative Techniques', total: 0, correct: 0, wrong: 0, skipped: 0, marks_lost: 0 },
    gk: { label: 'Current Affairs & GK', total: 0, correct: 0, wrong: 0, skipped: 0, marks_lost: 0 }
  };

  const pairCounts = new Map();
  const codeMarksLost = new Map();
  const rightTimes = [];
  const wrongTimes = [];
  const weekdayStats = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => ({
    day: d,
    total: 0,
    correct: 0,
    wrong: 0
  }));

  for (const q of qList) {
    const sec = canonicalSectionKey(q.section);
    const out = String(q.outcome || '').toLowerCase();
    if (out === 'correct') totalCorrect++;
    else if (out === 'wrong') totalWrong++;
    else if (out === 'skipped') totalSkipped++;

    if (bySection[sec]) {
      bySection[sec].total++;
      if (out === 'correct') bySection[sec].correct++;
      else if (out === 'wrong') {
        bySection[sec].wrong++;
        bySection[sec].marks_lost = round2(bySection[sec].marks_lost + oppLoss);
      } else if (out === 'skipped') bySection[sec].skipped++;
    }

    if (q.time_seconds && Number(q.time_seconds) > 0) {
      if (out === 'correct') rightTimes.push(Number(q.time_seconds));
      else if (out === 'wrong') wrongTimes.push(Number(q.time_seconds));
    }

    if (out === 'wrong' && q.primary_error_code) {
      const pCode = String(q.primary_error_code);
      const prev = codeMarksLost.get(pCode) || { code: pCode, label: TAXONOMY_MAP[pCode]?.label || pCode, count: 0, marks_lost: 0 };
      prev.count += 1;
      prev.marks_lost = round2(prev.marks_lost + oppLoss);
      codeMarksLost.set(pCode, prev);

      if (q.secondary_error_code) {
        const sCode = String(q.secondary_error_code);
        const key = `${pCode} + ${sCode}`;
        const prevPair = pairCounts.get(key) || {
          pair: key,
          primary: pCode,
          primary_label: TAXONOMY_MAP[pCode]?.label || pCode,
          secondary: sCode,
          secondary_label: TAXONOMY_MAP[sCode]?.label || sCode,
          count: 0
        };
        prevPair.count += 1;
        pairCounts.set(key, prevPair);
      }
    }

    if (q.logged_date) {
      const dt = new Date(`${String(q.logged_date).slice(0, 10)}T12:00:00Z`);
      if (!Number.isNaN(dt.getTime())) {
        const wd = weekdayStats[dt.getUTCDay()];
        wd.total++;
        if (out === 'correct') wd.correct++;
        else if (out === 'wrong') wd.wrong++;
      }
    }
  }

  // Also include error_logs with primary + secondary pairs if logged outside question grid
  for (const e of Array.isArray(errorLogs) ? errorLogs : []) {
    if (e.question_log_id) continue; // already counted above
    const cnt = Number(e.occurrence_count || 1);
    const pCode = e.primary_error_code;
    if (pCode) {
      const prev = codeMarksLost.get(pCode) || { code: pCode, label: TAXONOMY_MAP[pCode]?.label || pCode, count: 0, marks_lost: 0 };
      prev.count += cnt;
      prev.marks_lost = round2(prev.marks_lost + cnt * oppLoss);
      codeMarksLost.set(pCode, prev);
    }
    if (pCode && e.secondary_error_code) {
      const sCode = String(e.secondary_error_code);
      const key = `${pCode} + ${sCode}`;
      const prevPair = pairCounts.get(key) || {
        pair: key,
        primary: pCode,
        primary_label: TAXONOMY_MAP[pCode]?.label || pCode,
        secondary: sCode,
        secondary_label: TAXONOMY_MAP[sCode]?.label || sCode,
        count: 0
      };
      prevPair.count += cnt;
      pairCounts.set(key, prevPair);
    }
  }

  const totalLogged = totalCorrect + totalWrong + totalSkipped;
  const totalAttempted = totalCorrect + totalWrong;
  const questionAccuracyPct = totalAttempted > 0 ? round2((totalCorrect / totalAttempted) * 100) : null;
  const netScoreEquivalent = round2(totalCorrect * posMark - totalWrong * negMark);
  const totalMarksLost = round2(totalWrong * oppLoss);

  // Skip discipline & guessing health
  const wrongShareOfMissed = totalWrong + totalSkipped > 0 ? round2((totalWrong / (totalWrong + totalSkipped)) * 100) : null;
  let skipVerdict = 'Log questions to measure your skipping vs. guessing habit.';
  let skipStatus = 'neutral';
  if (totalLogged >= 5) {
    if (totalWrong > totalSkipped * 3 && (questionAccuracyPct ?? 100) < 75) {
      skipVerdict = `You may be guessing too often on tricky questions. Skipping unsure ones saves -${negMark} negative marks.`;
      skipStatus = 'warning';
    } else if (totalSkipped > totalAttempted * 0.45) {
      skipVerdict = 'You are playing very safe and skipping many questions. Try attempting moderate-confidence questions.';
      skipStatus = 'watch';
    } else {
      skipVerdict = 'Healthy balance between attempting and skipping — your negative marking is well controlled.';
      skipStatus = 'strong';
    }
  }

  // Section Readiness Meter (0-100)
  const sectionReadiness = Object.entries(bySection).map(([key, s]) => {
    const att = s.correct + s.wrong;
    const acc = att > 0 ? round2((s.correct / att) * 100) : null;
    const volumeFactor = Math.min(1, s.total / 40);
    const readiness = acc !== null ? Math.round(acc * 0.75 + volumeFactor * 25) : 0;
    const status = s.total === 0 ? 'Not Logged' : readiness >= 78 ? 'Strong' : readiness >= 58 ? 'Building' : 'Needs Focus';
    return { key, ...s, accuracy_pct: acc, readiness_score: readiness, status };
  });

  // Time speed insight
  const avgRightSec = rightTimes.length ? round2(mean(rightTimes)) : null;
  const avgWrongSec = wrongTimes.length ? round2(mean(wrongTimes)) : null;
  let speedInsight = 'Optional: add seconds per question to spot whether mistakes come from rushing or overthinking.';
  if (avgRightSec !== null && avgWrongSec !== null) {
    if (avgWrongSec < avgRightSec * 0.8) {
      speedInsight = `Your wrong answers average ${avgWrongSec}s vs ${avgRightSec}s on right answers — you may be rushing mistakes.`;
    } else if (avgWrongSec > avgRightSec * 1.25) {
      speedInsight = `Your wrong answers average ${avgWrongSec}s vs ${avgRightSec}s on right answers — you may be getting stuck and overthinking.`;
    } else {
      speedInsight = `Balanced pacing: ${avgRightSec}s on right answers vs ${avgWrongSec}s on wrong answers.`;
    }
  }

  // Best & weakest weekday
  const weekdayBreakdown = weekdayStats.map((w) => {
    const att = w.correct + w.wrong;
    return { ...w, accuracy_pct: att > 0 ? round2((w.correct / att) * 100) : null };
  });
  const activeDays = weekdayBreakdown.filter((w) => w.total > 0);
  const bestDay = activeDays.length ? [...activeDays].sort((a, b) => (b.accuracy_pct ?? 0) - (a.accuracy_pct ?? 0))[0] : null;

  const topMarksLostCodes = [...codeMarksLost.values()].sort((a, b) => b.marks_lost - a.marks_lost).slice(0, 8);
  const topErrorPairs = [...pairCounts.values()].sort((a, b) => b.count - a.count).slice(0, 6);

  // Plain-English Top 3 Action Focus
  const actionFocus = [];
  if (topMarksLostCodes.length) {
    const top = topMarksLostCodes[0];
    actionFocus.push({
      title: `Fix ${top.code} (${top.label})`,
      impact: `Up to +${top.marks_lost} marks recoverable`,
      detail: `This single mistake happened ${top.count} time(s). Fixing it gives your fastest score jump.`
    });
  }
  const weakest = sectionReadiness.filter((s) => s.total > 0).sort((a, b) => a.readiness_score - b.readiness_score)[0];
  if (weakest && weakest.readiness_score < 78) {
    actionFocus.push({
      title: `Strengthen ${weakest.label}`,
      impact: `${weakest.accuracy_pct ?? 0}% accuracy across ${weakest.total} Qs`,
      detail: `Do 1–2 focused practice passages in ${weakest.label} and mark every wrong answer's root cause.`
    });
  }
  if (topErrorPairs.length) {
    const pair = topErrorPairs[0];
    actionFocus.push({
      title: `Break the ${pair.pair} combo`,
      impact: `Happened together ${pair.count}x`,
      detail: `"${pair.primary_label}" often happens alongside "${pair.secondary_label}". Pause 3 seconds to double-check before locking your option.`
    });
  }
  if (!actionFocus.length) {
    actionFocus.push({
      title: 'Log your first 10 questions in Smart Question Grid',
      impact: 'Unlocks full marks-lost & readiness analytics',
      detail: 'Mark each question Right, Wrong, or Skipped and tag Primary + Secondary reasons on wrong ones.'
    });
  }

  return {
    totals: {
      logged_questions: totalLogged,
      correct: totalCorrect,
      wrong: totalWrong,
      skipped: totalSkipped,
      accuracy_pct: questionAccuracyPct,
      net_score_equivalent: netScoreEquivalent,
      total_marks_lost: totalMarksLost
    },
    skip_discipline: {
      wrong_share_of_missed_pct: wrongShareOfMissed,
      status: skipStatus,
      verdict: skipVerdict
    },
    section_readiness: sectionReadiness,
    top_marks_lost_codes: topMarksLostCodes,
    top_error_pairs: topErrorPairs,
    speed_insight: {
      avg_right_seconds: avgRightSec,
      avg_wrong_seconds: avgWrongSec,
      summary: speedInsight
    },
    weekday_breakdown: weekdayBreakdown,
    best_day: bestDay,
    action_focus: actionFocus
  };
}
