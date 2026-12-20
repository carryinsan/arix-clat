// Strict Server-Side Input Validation & Sanitization (V3)
// Fixes:
// 1. Sets vs Questions separation (never counts 3 sets as 3 questions)
// 2. Section-wise daily accuracy support
// 3. Strict Error section validation + taxonomy-section cross-check + realistic single-entry cap (<= 10)
// 4. Timezone-aware default dates (Asia/Kolkata default)
import { TAXONOMY_MAP, ERROR_STATUS_FLOW } from './taxonomy.js';
import { getLocalIsoDate } from './time.js';

export const VALID_SECTIONS = new Set([
  'english',
  'legal',
  'logical',
  'qt',
  'gk',
  'universal',
  'preparation'
]);

export function clampInt(val, min = 0, max = 10000) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function clampFloat(val, min = 0, max = 10000) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Number(n.toFixed(2))));
}

export function cleanText(val, maxLen = 400) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidIsoDate(str) {
  if (typeof str !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(str);
}

export function validateSessionInput(body, tz = 'Asia/Kolkata', allowedSections = null) {
  const errors = [];
  const logDate = isValidIsoDate(body.log_date) ? body.log_date : getLocalIsoDate(tz);
  const mode = ['express', 'standard', 'detailed'].includes(body.entry_mode)
    ? body.entry_mode
    : 'express';
  const sessionLabel = ['Morning', 'Afternoon', 'Evening', 'Night', 'Custom'].includes(
    body.session_label
  )
    ? body.session_label
    : 'Custom';
  const countUnit = ['questions_attempted', 'sets_completed'].includes(body.count_unit)
    ? body.count_unit
    : 'questions_attempted';

  const validSectionSet = allowedSections ? new Set([...VALID_SECTIONS, ...allowedSections]) : VALID_SECTIONS;

  const rawCounts =
    body.section_counts && typeof body.section_counts === 'object' ? body.section_counts : {};
  const rawSectionCounts = {};
  let rawTotalUnits = 0;
  for (const [k, v] of Object.entries(rawCounts)) {
    const key = cleanText(k, 40).toLowerCase();
    if (!key) continue;
    if (!validSectionSet.has(key)) {
      errors.push(`Unknown section key in session: "${key}".`);
      continue;
    }
    const count = clampInt(v, 0, 500);
    rawSectionCounts[key] = count;
    rawTotalUnits += count;
  }

  if (rawTotalUnits <= 0) {
    errors.push('Enter at least 1 question or set in at least one section.');
  }

  // Strictly separate "sets_completed" from "questions_attempted"
  // Never falsely report 3 sets as 3 questions!
  let totalQuestions = 0;
  let sectionCounts = {};
  let setsCompleted = 0;
  let questionsPerSet = null;
  let sectionSets = null;

  if (countUnit === 'sets_completed') {
    setsCompleted = rawTotalUnits;
    sectionSets = { ...rawSectionCounts };
    if (
      body.questions_per_set !== undefined &&
      body.questions_per_set !== null &&
      body.questions_per_set !== ''
    ) {
      const qps = Number(body.questions_per_set);
      if (!Number.isFinite(qps) || qps < 1 || qps > 50) {
        errors.push('questions_per_set must be between 1 and 50.');
      } else {
        questionsPerSet = Math.round(qps);
        for (const [k, v] of Object.entries(rawSectionCounts)) {
          sectionCounts[k] = v * questionsPerSet;
          totalQuestions += v * questionsPerSet;
        }
      }
    } else {
      // Sets logged without questions_per_set => total_questions stays 0 so question-volume metrics remain unpolluted
      totalQuestions = 0;
      for (const k of Object.keys(rawSectionCounts)) {
        sectionCounts[k] = 0;
      }
    }
  } else {
    sectionCounts = { ...rawSectionCounts };
    totalQuestions = rawTotalUnits;
  }

  // Optional section-wise accuracy breakdown: { english: { correct: 18, wrong: 2 }, ... }
  const sectionAccuracy = {};
  if (body.section_accuracy && typeof body.section_accuracy === 'object') {
    for (const [k, accObj] of Object.entries(body.section_accuracy)) {
      const key = cleanText(k, 40).toLowerCase();
      if (!validSectionSet.has(key) || !accObj || typeof accObj !== 'object') continue;
      const maxForSec = sectionCounts[key] || 500;
      const c = clampInt(accObj.correct ?? 0, 0, maxForSec);
      const w = clampInt(accObj.wrong ?? 0, 0, maxForSec);
      if (sectionCounts[key] > 0 && c + w > sectionCounts[key]) {
        errors.push(`${key}: Correct (${c}) + Wrong (${w}) exceeds logged questions (${sectionCounts[key]}).`);
      } else if (c + w > 0) {
        sectionAccuracy[key] = {
          attempted: c + w,
          correct: c,
          wrong: w,
          accuracy: Number(((c / (c + w)) * 100).toFixed(2))
        };
      }
    }
  }

  const durationMinutes = clampInt(body.duration_minutes ?? 0, 0, 960);
  const accuracyMax = totalQuestions > 0 ? totalQuestions : 500;
  let correctCount =
    body.correct_count !== undefined && body.correct_count !== '' && body.correct_count !== null
      ? clampInt(body.correct_count, 0, accuracyMax)
      : null;
  let wrongCount =
    body.wrong_count !== undefined && body.wrong_count !== '' && body.wrong_count !== null
      ? clampInt(body.wrong_count, 0, accuracyMax)
      : null;

  // Derive aggregate correct/wrong from section_accuracy if not explicitly given
  if (correctCount === null && wrongCount === null && Object.keys(sectionAccuracy).length > 0) {
    correctCount = Object.values(sectionAccuracy).reduce((s, x) => s + x.correct, 0);
    wrongCount = Object.values(sectionAccuracy).reduce((s, x) => s + x.wrong, 0);
  }

  if (
    totalQuestions > 0 &&
    correctCount !== null &&
    wrongCount !== null &&
    correctCount + wrongCount > totalQuestions
  ) {
    errors.push('Correct + Wrong cannot exceed total questions logged in this session.');
  }

  const difficulty =
    body.difficulty !== undefined && body.difficulty !== null && body.difficulty !== ''
      ? clampInt(body.difficulty, 1, 5)
      : null;

  const metadata = {
    ...(body.metadata && typeof body.metadata === 'object' ? body.metadata : {}),
    sets_completed: setsCompleted,
    questions_per_set: questionsPerSet,
    section_sets: sectionSets,
    section_accuracy: Object.keys(sectionAccuracy).length ? sectionAccuracy : null
  };

  return {
    valid: errors.length === 0,
    errors,
    data: {
      log_date: logDate,
      entry_mode: mode,
      session_label: sessionLabel,
      count_unit: countUnit,
      section_counts: sectionCounts,
      total_questions: totalQuestions,
      duration_minutes: durationMinutes,
      source_provider: cleanText(body.source_provider, 120),
      topic: cleanText(body.topic, 160),
      correct_count: correctCount,
      wrong_count: wrongCount,
      difficulty,
      notes: cleanText(body.notes, 600),
      metadata,
      self_reported: true,
      force_duplicate: Boolean(body.force_duplicate)
    }
  };
}

export function validateMockInput(body, tz = 'Asia/Kolkata') {
  const errors = [];
  const name = cleanText(body.name, 140);
  if (!name) errors.push('Mock name or number is required.');
  const provider = cleanText(body.provider, 100) || 'Self / Unspecified';
  const mockDate = isValidIsoDate(body.mock_date) ? body.mock_date : getLocalIsoDate(tz);
  const mockType = ['sectional', 'mini', 'full'].includes(body.mock_type)
    ? body.mock_type
    : 'full';
  const posMark = clampFloat(body.positive_mark ?? 1, 0.25, 10);
  const negMark = clampFloat(body.negative_mark ?? 0.25, 0, 5);
  const durationMinutes = clampInt(body.duration_minutes ?? 120, 5, 360);
  const difficulty =
    body.difficulty !== undefined && body.difficulty !== null && body.difficulty !== ''
      ? clampInt(body.difficulty, 1, 5)
      : null;
  const cohortPercentile =
    body.cohort_percentile !== undefined &&
    body.cohort_percentile !== null &&
    body.cohort_percentile !== ''
      ? clampFloat(body.cohort_percentile, 0, 100)
      : null;
  const cohortRank =
    body.cohort_rank !== undefined && body.cohort_rank !== null && body.cohort_rank !== ''
      ? clampInt(body.cohort_rank, 1, 500000)
      : null;

  const rawSections = Array.isArray(body.sections) ? body.sections : [];
  if (!rawSections.length) errors.push('At least one section result is required.');

  const sections = [];
  let totalQuestions = 0;
  let totalAttempted = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalSkipped = 0;
  let totalScore = 0;
  let maxMarks = 0;
  let totalTimeRecorded = 0;

  for (const s of rawSections) {
    const key = cleanText(s.section_key, 40).toLowerCase();
    const label = cleanText(s.section_label || s.section_key, 80);
    const total = clampInt(s.total_questions, 0, 300);
    const correct = clampInt(s.correct, 0, 300);
    const wrong = clampInt(s.wrong, 0, 300);
    if (total === 0 && correct === 0 && wrong === 0) continue;
    if (correct + wrong > total) {
      errors.push(`${label}: Correct (${correct}) + Wrong (${wrong}) exceeds section total (${total}).`);
    }
    const attempted = correct + wrong;
    const skipped = Math.max(0, total - attempted);
    const score = Number((correct * posMark - wrong * negMark).toFixed(2));
    const secMax = Number((total * posMark).toFixed(2));
    const accuracy = attempted > 0 ? Number(((correct / attempted) * 100).toFixed(2)) : 0;
    const attemptRate = total > 0 ? Number(((attempted / total) * 100).toFixed(2)) : 0;
    const timeTaken =
      s.time_minutes !== undefined && s.time_minutes !== null && s.time_minutes !== ''
        ? clampInt(s.time_minutes, 0, 300)
        : null;

    if (timeTaken !== null) totalTimeRecorded += timeTaken;
    totalQuestions += total;
    totalAttempted += attempted;
    totalCorrect += correct;
    totalWrong += wrong;
    totalSkipped += skipped;
    totalScore += score;
    maxMarks += secMax;

    sections.push({
      section_key: key,
      section_label: label,
      total_questions: total,
      attempted,
      correct,
      wrong,
      unattempted: skipped,
      time_minutes: timeTaken,
      marks: score,
      max_marks: secMax,
      accuracy,
      attempt_rate: attemptRate,
      attempt_order: s.attempt_order ? clampInt(s.attempt_order, 1, 10) : null
    });
  }

  if (!sections.length) {
    errors.push('Enter results for at least one active section.');
  }

  totalScore = Number(totalScore.toFixed(2));
  maxMarks = Number(maxMarks.toFixed(2));
  const overallAccuracy =
    totalAttempted > 0 ? Number(((totalCorrect / totalAttempted) * 100).toFixed(2)) : 0;
  const overallAttemptRate =
    totalQuestions > 0 ? Number(((totalAttempted / totalQuestions) * 100).toFixed(2)) : 0;
  const negativeMarks = Number((totalWrong * negMark).toFixed(2));

  return {
    valid: errors.length === 0,
    errors,
    data: {
      name,
      provider,
      mock_date: mockDate,
      mock_type: mockType,
      blueprint_id: cleanText(body.blueprint_id, 64) || 'clat-standard-120',
      total_questions: totalQuestions,
      duration_minutes: durationMinutes,
      time_taken_minutes: totalTimeRecorded > 0 ? totalTimeRecorded : null,
      max_marks: maxMarks,
      positive_mark: posMark,
      negative_mark: negMark,
      total_attempted: totalAttempted,
      total_correct: totalCorrect,
      total_wrong: totalWrong,
      total_unattempted: totalSkipped,
      net_score: totalScore,
      negative_marks: negativeMarks,
      accuracy: overallAccuracy,
      attempt_rate: overallAttemptRate,
      difficulty,
      cohort_percentile: cohortPercentile,
      cohort_rank: cohortRank,
      notes: cleanText(body.notes, 800),
      autopsy_completed: Boolean(body.autopsy_completed),
      self_reported: true,
      force_duplicate: Boolean(body.force_duplicate),
      sections
    }
  };
}

export function validateErrorInput(body, tz = 'Asia/Kolkata', allowedSections = null) {
  const errors = [];
  const section = cleanText(body.section, 40).toLowerCase();
  const validSectionSet = allowedSections ? new Set([...VALID_SECTIONS, ...allowedSections]) : VALID_SECTIONS;

  if (!section || !validSectionSet.has(section)) {
    errors.push(`Invalid section "${section || '(empty)'}". Allowed: english, legal, logical, qt, gk, universal, preparation.`);
  }

  const primaryCode = cleanText(body.primary_error_code, 20).toUpperCase();
  const primaryEntry = TAXONOMY_MAP[primaryCode];
  if (!primaryEntry) {
    errors.push(`Unknown primary error code: ${primaryCode || '(empty)'}`);
  } else if (
    section &&
    primaryEntry.section !== 'universal' &&
    primaryEntry.section !== 'preparation' &&
    primaryEntry.section !== section
  ) {
    errors.push(
      `Error code ${primaryCode} belongs to section "${primaryEntry.section}", not "${section}".`
    );
  }

  const secondaryCode = body.secondary_error_code
    ? cleanText(body.secondary_error_code, 20).toUpperCase()
    : null;
  if (secondaryCode && !TAXONOMY_MAP[secondaryCode]) {
    errors.push(`Unknown secondary error code: ${secondaryCode}`);
  }

  const outcome = ['Wrong', 'Skipped', 'Correct-by-Luck'].includes(body.outcome)
    ? body.outcome
    : 'Wrong';
  const confidence = ['High', 'Medium', 'Low'].includes(body.confidence)
    ? body.confidence
    : 'Medium';
  const status = ERROR_STATUS_FLOW.includes(body.status) ? body.status : 'New';

  const rawCount = body.count ?? body.occurrence_count ?? 1;
  const numCount = Number(rawCount);
  if (!Number.isFinite(numCount) || numCount < 1 || numCount > 10) {
    errors.push('Single-entry error count must be between 1 and 10 (log separate entries for distinct mock/practice occurrences).');
  }
  const occurrences = clampInt(numCount, 1, 10);

  const errorDate = isValidIsoDate(body.error_date) ? body.error_date : getLocalIsoDate(tz);

  return {
    valid: errors.length === 0,
    errors,
    data: {
      section: section || 'english',
      source_name: cleanText(body.source_name, 140) || 'Daily Practice',
      mock_id: body.mock_id || null,
      question_ref: cleanText(body.question_ref, 40),
      outcome,
      primary_error_code: primaryCode,
      secondary_error_code: secondaryCode,
      root_cause: cleanText(body.root_cause, 120) || 'Not sure',
      confidence,
      is_repeated: Boolean(body.is_repeated),
      status,
      occurrence_count: occurrences,
      error_date: errorDate,
      notes: cleanText(body.notes, 600)
    }
  };
}
