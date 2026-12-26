// Strict Server-Side Input Validation & Sanitization (V6)
// Fixes:
// 1. Sets vs Questions separation (never counts 3 sets as 3 questions)
// 2. Section-wise daily accuracy support
// 3. Bug 1 Fix: New errors ALWAYS start at status 'New' (status transitions exclusively via evidence-checked PATCH)
// 4. Bug 2 Fix: New mocks ALWAYS start with autopsy_completed = false; strict blueprint section validation, duplicate key rejection, full-mock blueprint completeness & total_questions check, and blueprint_version preservation
// 5. Strict Error section validation + taxonomy-section cross-check + realistic single-entry cap (<= 10)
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

const DEFAULT_BLUEPRINT_SECTIONS = [
  { key: 'english', label: 'English Language', questions: 24, enabled: true },
  { key: 'legal', label: 'Legal Reasoning', questions: 32, enabled: true },
  { key: 'logical', label: 'Logical Reasoning', questions: 24, enabled: true },
  { key: 'qt', label: 'Quantitative Techniques', questions: 12, enabled: true },
  { key: 'gk', label: 'Current Affairs & GK', questions: 28, enabled: true }
];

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
      totalQuestions = 0;
      for (const k of Object.keys(rawSectionCounts)) {
        sectionCounts[k] = 0;
      }
    }
  } else {
    sectionCounts = { ...rawSectionCounts };
    totalQuestions = rawTotalUnits;
  }

  const sectionAccuracy = {};
  if (body.section_accuracy && typeof body.section_accuracy === 'object') {
    for (const [k, accObj] of Object.entries(body.section_accuracy)) {
      const key = cleanText(k, 40).toLowerCase();
      if (!validSectionSet.has(key) || !accObj || typeof accObj !== 'object') continue;
      const rawC = Number(accObj.correct ?? 0);
      const rawW = Number(accObj.wrong ?? 0);
      if (!Number.isFinite(rawC) || !Number.isFinite(rawW) || rawC < 0 || rawW < 0) {
        errors.push(`${key}: Correct and wrong counts must be non-negative numbers.`);
        continue;
      }
      const c = Math.round(rawC);
      const w = Math.round(rawW);
      if (c + w === 0) continue;
      const knownSecQ = Number(sectionCounts[key] || 0);
      if (knownSecQ <= 0) {
        errors.push(
          `${key}: Cannot record question-level accuracy (${c} correct, ${w} wrong) when 0 known questions were logged for "${key}". Provide questions_per_set or log questions for this section.`
        );
        continue;
      }
      if (c + w > knownSecQ) {
        errors.push(`${key}: Correct (${c}) + Wrong (${w}) exceeds logged questions (${knownSecQ}).`);
        continue;
      }
      sectionAccuracy[key] = {
        attempted: c + w,
        correct: c,
        wrong: w,
        accuracy: Number(((c / (c + w)) * 100).toFixed(2))
      };
    }
  }

  const durationMinutes = clampInt(body.duration_minutes ?? 0, 0, 960);
  const hasRawCorrect = body.correct_count !== undefined && body.correct_count !== '' && body.correct_count !== null;
  const hasRawWrong = body.wrong_count !== undefined && body.wrong_count !== '' && body.wrong_count !== null;
  let correctCount = hasRawCorrect ? clampInt(body.correct_count, 0, 10000) : null;
  let wrongCount = hasRawWrong ? clampInt(body.wrong_count, 0, 10000) : null;

  if ((hasRawCorrect || hasRawWrong) && totalQuestions <= 0) {
    errors.push('Cannot record question-level correct/wrong counts on a set-only session without questions_per_set.');
  }

  if (correctCount === null && wrongCount === null && Object.keys(sectionAccuracy).length > 0) {
    correctCount = Object.values(sectionAccuracy).reduce((s, x) => s + x.correct, 0);
    wrongCount = Object.values(sectionAccuracy).reduce((s, x) => s + x.wrong, 0);
  }

  if (totalQuestions > 0 && (correctCount ?? 0) + (wrongCount ?? 0) > totalQuestions) {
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
      confirm_duplicate: Boolean(body.confirm_duplicate || body.force_duplicate)
    }
  };
}

export function validateMockInput(body, tz = 'Asia/Kolkata', options = {}) {
  const {
    blueprint = null,
    allowPreCompletedAutopsy = false // ONLY true for trusted backup restore
  } = options || {};

  const errors = [];
  const name = cleanText(body.name, 140);
  if (!name) errors.push('Mock name or number is required.');
  const provider = cleanText(body.provider, 100) || 'Self / Unspecified';
  const localToday = getLocalIsoDate(tz);
  const mockDate = isValidIsoDate(body.mock_date) ? body.mock_date : localToday;
  if (!allowPreCompletedAutopsy && mockDate > localToday) {
    errors.push(`Completed mock date (${mockDate}) cannot be in the future (local date: ${localToday}).`);
  }
  const mockType = ['sectional', 'mini', 'full'].includes(body.mock_type)
    ? body.mock_type
    : 'full';

  const bpSections = Array.isArray(blueprint?.sections) && blueprint.sections.length
    ? blueprint.sections.filter((s) => s.enabled !== false)
    : DEFAULT_BLUEPRINT_SECTIONS;
  const allowedBpMap = new Map(bpSections.map((s) => [String(s.key).toLowerCase(), s]));
  const bpTotalQuestions = Number(
    blueprint?.total_questions || bpSections.reduce((sum, s) => sum + Number(s.questions || 0), 0)
  );
  const blueprintKey = cleanText(blueprint?.blueprint_key || body.blueprint_id, 64) || 'clat-standard-120';
  const blueprintVersion = cleanText(
    body.blueprint_version ||
      `${blueprintKey}@${bpTotalQuestions}q@${blueprint?.positive_mark ?? 1}:${blueprint?.negative_mark ?? 0.25}`,
    96
  );

  const posMark = clampFloat(body.positive_mark ?? blueprint?.positive_mark ?? 1, 0.25, 10);
  const negMark = clampFloat(body.negative_mark ?? blueprint?.negative_mark ?? 0.25, 0, 5);
  const durationMinutes = clampInt(body.duration_minutes ?? blueprint?.duration_minutes ?? 120, 5, 360);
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

  const seenKeys = new Set();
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
    if (!key) {
      errors.push('Every mock section must specify a valid section_key.');
      continue;
    }
    if (!allowedBpMap.has(key)) {
      errors.push(`Unknown or disabled section key "${key}". Allowed blueprint sections: ${[...allowedBpMap.keys()].join(', ')}.`);
      continue;
    }
    if (seenKeys.has(key)) {
      errors.push(`Duplicate section key "${key}" in mock submission.`);
      continue;
    }
    seenKeys.add(key);

    const bpSec = allowedBpMap.get(key);
    const label = cleanText(s.section_label || bpSec?.label || key, 80);
    const total = clampInt(s.total_questions, 0, 300);
    const correct = clampInt(s.correct, 0, 300);
    const wrong = clampInt(s.wrong, 0, 300);
    if (total === 0 && correct === 0 && wrong === 0) continue;
    if (total <= 0) {
      errors.push(`${label}: total_questions must be greater than 0.`);
      continue;
    }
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
    errors.push('Enter results for at least one active blueprint section.');
  }

  // Strict full-mock completeness, per-section blueprint distribution & marking scheme verification
  if (mockType === 'full' && !allowPreCompletedAutopsy) {
    const providedKeys = new Set(sections.map((s) => s.section_key));
    const missingKeys = [...allowedBpMap.keys()].filter((k) => !providedKeys.has(k));
    if (missingKeys.length > 0) {
      errors.push(
        `Full mock must include all enabled blueprint sections. Missing: ${missingKeys.join(', ')}. Log as "sectional" or "mini" if partial.`
      );
    }
    for (const sec of sections) {
      const bpSec = allowedBpMap.get(sec.section_key);
      const expectedSecQ = Number(bpSec?.questions || 0);
      if (expectedSecQ > 0 && sec.total_questions !== expectedSecQ) {
        errors.push(
          `Full mock section "${sec.section_key}" has ${sec.total_questions} questions, but active blueprint requires ${expectedSecQ}.`
        );
      }
    }
    if (bpTotalQuestions > 0 && totalQuestions !== bpTotalQuestions) {
      errors.push(
        `Full mock total questions (${totalQuestions}) must match active blueprint total (${bpTotalQuestions}). Update your blueprint or log as "mini"/"sectional".`
      );
    }
    const bpPos = Number(blueprint?.positive_mark ?? 1);
    const bpNeg = Number(blueprint?.negative_mark ?? 0.25);
    if (Math.abs(posMark - bpPos) > 0.001 || Math.abs(negMark - bpNeg) > 0.001) {
      errors.push(
        `Full mock marking scheme (+${posMark}/-${negMark}) must match active blueprint (+${bpPos}/-${bpNeg}).`
      );
    }
  }

  totalScore = Number(totalScore.toFixed(2));
  maxMarks = Number(maxMarks.toFixed(2));
  const overallAccuracy =
    totalAttempted > 0 ? Number(((totalCorrect / totalAttempted) * 100).toFixed(2)) : 0;
  const overallAttemptRate =
    totalQuestions > 0 ? Number(((totalAttempted / totalQuestions) * 100).toFixed(2)) : 0;
  const negativeMarks = Number((totalWrong * negMark).toFixed(2));

  // Bug 2 Fix: Always force autopsy_completed = false on creation (cannot pre-declare analysed!)
  const autopsyCompleted = allowPreCompletedAutopsy ? Boolean(body.autopsy_completed) : false;

  return {
    valid: errors.length === 0,
    errors,
    data: {
      name,
      provider,
      mock_date: mockDate,
      mock_type: mockType,
      blueprint_id: blueprintVersion,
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
      autopsy_completed: autopsyCompleted,
      self_reported: true,
      force_duplicate: Boolean(body.force_duplicate),
      sections
    }
  };
}

export function validateErrorInput(body, tz = 'Asia/Kolkata', allowedSections = null, options = {}) {
  const { allowStatus = false } = options || {};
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

  // Bug 1 Fix: Newly created errors MUST ALWAYS start at 'New'.
  // Status transitions happen exclusively via the mastery-verified PATCH /api/errors/:id endpoint.
  const status = allowStatus && ERROR_STATUS_FLOW.includes(body.status) ? body.status : 'New';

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

export function validateQuestionItems(questions, tz = 'Asia/Kolkata', allowedSections = ['english', 'legal', 'logical', 'qt', 'gk']) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { valid: false, errors: ['Provide at least one question item.'] };
  }
  if (questions.length > 350) {
    return { valid: false, errors: ['Maximum 350 individual questions per session.'] };
  }
  const allowedSet = new Set(allowedSections.map((s) => String(s).toLowerCase()));
  const validOutcomes = new Set(['correct', 'wrong', 'skipped']);
  const errors = [];
  const cleaned = [];
  const sectionCounts = {};
  const sectionAccuracy = {};

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i] || {};
    const rawSec = cleanText(q.section, 32).toLowerCase();
    const secAlias = {
      quantitative: 'qt',
      quant: 'qt',
      'quantitative techniques': 'qt',
      maths: 'qt',
      ca: 'gk',
      'current affairs': 'gk',
      'current affairs & gk': 'gk',
      'general knowledge': 'gk',
      'gk/ca': 'gk',
      'english language': 'english',
      rc: 'english',
      en: 'english',
      'legal reasoning': 'legal',
      le: 'legal',
      'logical reasoning': 'logical',
      cr: 'logical',
      lr: 'logical'
    };
    const sec = secAlias[rawSec] || rawSec;
    if (!allowedSet.has(sec)) {
      errors.push(`Question #${i + 1}: invalid section "${sec}".`);
      continue;
    }
    const outcome = cleanText(q.outcome, 16).toLowerCase();
    if (!validOutcomes.has(outcome)) {
      errors.push(`Question #${i + 1}: outcome must be correct, wrong, or skipped.`);
      continue;
    }
    const qNum = clampInt(q.question_number ?? i + 1, 1, 500);
    const timeSec = q.time_seconds !== undefined && q.time_seconds !== null && q.time_seconds !== ''
      ? clampInt(q.time_seconds, 1, 3600)
      : null;

    let primaryCode = null;
    let secondaryCode = null;
    let rootCause = null;
    const notes = cleanText(q.notes || '', 400);

    if (outcome === 'wrong') {
      const pCode = cleanText(q.primary_error_code || 'NOT_SURE', 32).toUpperCase();
      if (!TAXONOMY_MAP[pCode]) {
        errors.push(`Question #${qNum}: unknown primary error code "${pCode}".`);
        continue;
      }
      const pEntry = TAXONOMY_MAP[pCode];
      if (pEntry.section && !['universal', 'preparation'].includes(pEntry.section) && pEntry.section !== sec) {
        errors.push(`Question #${qNum}: error code ${pCode} belongs to ${pEntry.section}, not ${sec}.`);
        continue;
      }
      primaryCode = pCode;

      if (q.secondary_error_code) {
        const sCode = cleanText(q.secondary_error_code, 32).toUpperCase();
        if (sCode && sCode !== pCode) {
          if (!TAXONOMY_MAP[sCode]) {
            errors.push(`Question #${qNum}: unknown secondary error code "${sCode}".`);
            continue;
          }
          const sEntry = TAXONOMY_MAP[sCode];
          if (sEntry.section && !['universal', 'preparation'].includes(sEntry.section) && sEntry.section !== sec) {
            errors.push(`Question #${qNum}: secondary error code ${sCode} belongs to ${sEntry.section}, not ${sec}.`);
            continue;
          }
          secondaryCode = sCode;
        }
      }
      rootCause = cleanText(q.root_cause || 'Not sure', 100) || 'Not sure';
    }

    sectionCounts[sec] = (sectionCounts[sec] || 0) + 1;
    if (!sectionAccuracy[sec]) sectionAccuracy[sec] = { correct: 0, wrong: 0 };
    if (outcome === 'correct') sectionAccuracy[sec].correct += 1;
    else if (outcome === 'wrong') sectionAccuracy[sec].wrong += 1;

    cleaned.push({
      question_number: qNum,
      section: sec,
      source_name: cleanText(q.source_name || 'Practice Set', 120) || 'Practice Set',
      outcome,
      time_seconds: timeSec,
      primary_error_code: primaryCode,
      secondary_error_code: secondaryCode,
      root_cause: rootCause,
      skill_key: q.skill_key ? cleanText(q.skill_key, 60) : null,
      topic_key: q.topic_key ? cleanText(q.topic_key, 80) : null,
      difficulty_level: (() => {
        const d = String(q.difficulty_level || '').trim().toLowerCase();
        if (d === 'hard') return 'advanced';
        if (d === 'medium') return 'standard';
        return ['easy', 'standard', 'advanced'].includes(d) ? d : null;
      })(),
      passage_word_count: q.passage_word_count !== undefined && q.passage_word_count !== null && q.passage_word_count !== '' ? clampInt(q.passage_word_count, 0, 10000) : null,
      passage_read_seconds: q.passage_read_seconds !== undefined && q.passage_read_seconds !== null && q.passage_read_seconds !== '' ? clampInt(q.passage_read_seconds, 0, 7200) : null,
      response_order: q.response_order !== undefined && q.response_order !== null && q.response_order !== '' ? clampInt(q.response_order, 1, 500) : null,
      first_selected_option: q.first_selected_option ? cleanText(q.first_selected_option, 20) : null,
      confidence_level: ['high', 'medium', 'low'].includes(String(q.confidence_level || '').toLowerCase()) ? String(q.confidence_level).toLowerCase() : null,
      passage_ref: q.passage_ref ? cleanText(q.passage_ref, 80) : null,
      selected_option: q.selected_option ? cleanText(String(q.selected_option).toUpperCase(), 4) : null,
      correct_option: q.correct_option ? cleanText(String(q.correct_option).toUpperCase(), 4) : null,
      answer_key_status: q.answer_key_status ? cleanText(String(q.answer_key_status).toLowerCase(), 32) : null,
      notes
    });
  }

  if (errors.length) return { valid: false, errors: errors.slice(0, 6) };
  return { valid: true, items: cleaned, sectionCounts, sectionAccuracy };
}
