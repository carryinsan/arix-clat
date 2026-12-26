// Shared CSV / JSON Question Import Parser, Live Preview Engine, In-App Samples & Per-Mock Question Analyzer

export const SECTION_LABELS = {
  english: 'English Language',
  legal: 'Legal Reasoning',
  logical: 'Logical Reasoning',
  qt: 'Quantitative Techniques',
  quantitative: 'Quantitative Techniques',
  gk: 'Current Affairs & GK'
};

export function normalizeImportSection(raw, mode = 'practice') {
  const s = String(raw || '').trim().toLowerCase();
  if (['english', 'english language', 'rc', 'en'].includes(s)) return 'english';
  if (['legal', 'legal reasoning', 'le'].includes(s)) return 'legal';
  if (['logical', 'logical reasoning', 'cr', 'lr'].includes(s)) return 'logical';
  if (['qt', 'quant', 'quantitative', 'quantitative techniques', 'maths', 'math'].includes(s)) {
    return mode === 'mock' ? 'quantitative' : 'qt';
  }
  if (['gk', 'ca', 'current affairs', 'current affairs & gk', 'general knowledge', 'gk/ca'].includes(s)) return 'gk';
  return '';
}

export function normalizeDifficulty(raw) {
  const d = String(raw || '').trim().toLowerCase();
  if (d === 'easy') return 'easy';
  if (d === 'standard' || d === 'medium' || d === 'moderate') return 'standard';
  if (d === 'advanced' || d === 'hard' || d === 'difficult') return 'advanced';
  return '';
}

export function normalizeConfidence(raw) {
  const c = String(raw || '').trim().toLowerCase();
  if (['high', 'medium', 'low'].includes(c)) return c;
  return '';
}

export function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseRawCsv(text) {
  const lines = String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { rawItems: [], parseError: 'Paste or upload CSV rows first.' };

  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
  const hasHeader = firstCols.some((h) =>
    ['question_number', 'q_no', 'q', 'section', 'outcome', 'selected', 'selected_option', 'skill_key', 'skill'].includes(h)
  );

  const headerMap = {};
  if (hasHeader) {
    firstCols.forEach((h, i) => {
      headerMap[h] = i;
    });
  }

  const pick = (cols, aliases, fallbackIdx = -1) => {
    if (hasHeader) {
      for (const a of aliases) {
        if (headerMap[a] !== undefined) return cols[headerMap[a]] ?? '';
      }
      return '';
    }
    return fallbackIdx >= 0 ? (cols[fallbackIdx] ?? '') : '';
  };

  const rawItems = [];
  const startIdx = hasHeader ? 1 : 0;
  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 2) continue;
    rawItems.push({
      question_number: pick(cols, ['question_number', 'q_no', 'q', 'question', 'num'], 0),
      section: pick(cols, ['section', 'sec'], 1),
      outcome: pick(cols, ['outcome', 'result', 'status'], -1),
      selected_option: pick(cols, ['selected_option', 'selected', 'your_option', 'marked'], hasHeader ? -1 : 2),
      correct_option: pick(cols, ['correct_option', 'correct', 'answer_key', 'key'], hasHeader ? -1 : 3),
      time_seconds: pick(cols, ['time_seconds', 'time_sec', 'seconds', 'time'], hasHeader ? -1 : 4),
      skill_key: pick(cols, ['skill_key', 'skill'], hasHeader ? -1 : 5),
      confidence_level: pick(cols, ['confidence_level', 'confidence', 'conf'], hasHeader ? -1 : 6),
      difficulty_level: pick(cols, ['difficulty_level', 'difficulty', 'diff'], hasHeader ? -1 : 7),
      passage_ref: pick(cols, ['passage_ref', 'passage', 'passage_id'], hasHeader ? -1 : 8),
      primary_error_code: pick(cols, ['primary_error_code', 'primary_error', 'error_code', 'primary'], hasHeader ? -1 : 9),
      secondary_error_code: pick(cols, ['secondary_error_code', 'secondary_error', 'secondary'], hasHeader ? -1 : 10),
      root_cause: pick(cols, ['root_cause', 'cause'], hasHeader ? -1 : 11),
      topic_key: pick(cols, ['topic_key', 'topic'], -1),
      answer_key_status: pick(cols, ['answer_key_status', 'key_status'], -1),
      notes: pick(cols, ['notes', 'note', 'comment'], -1)
    });
  }
  return { rawItems, parseError: null };
}

function parseRawJson(text) {
  try {
    const parsed = JSON.parse(String(text || '').trim());
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : Array.isArray(parsed?.rows)
          ? parsed.rows
          : null;
    if (!arr) {
      return { rawItems: [], parseError: 'JSON must be an array of question objects or an object with a "questions" array.' };
    }
    return { rawItems: arr, parseError: null };
  } catch (err) {
    return { rawItems: [], parseError: `Invalid JSON: ${err.message}` };
  }
}

export function parseQuestionImport({
  text = '',
  format = 'auto',
  mode = 'practice',
  taxonomy = null,
  skillTaxonomy = [],
  marking = { positive: 1, negative: 0.25 }
} = {}) {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    return { format: format === 'auto' ? 'csv' : format, rows: [], errors: [], warnings: [], summary: null };
  }

  const detectedFormat =
    format === 'auto'
      ? (trimmed.startsWith('[') || trimmed.startsWith('{') ? 'json' : 'csv')
      : format;

  const { rawItems, parseError } = detectedFormat === 'json' ? parseRawJson(trimmed) : parseRawCsv(trimmed);
  if (parseError) {
    return { format: detectedFormat, rows: [], errors: [parseError], warnings: [], summary: null };
  }
  if (!rawItems.length) {
    return { format: detectedFormat, rows: [], errors: ['No question rows found.'], warnings: [], summary: null };
  }

  const validSkills = new Set((skillTaxonomy || []).map((s) => s.key));
  const codeMap = new Map((taxonomy?.codes || []).map((c) => [c.code, c]));
  const errors = [];
  const warnings = [];
  const rows = [];
  const bySection = {};

  let right = 0;
  let wrong = 0;
  let skipped = 0;
  let pending = 0;
  let skillsTagged = 0;
  let difficultyTagged = 0;
  let passageTagged = 0;
  let confidenceTagged = 0;
  let mistakesLinked = 0;

  rawItems.forEach((item, idx) => {
    const qNo = Number(item.question_number ?? item.q_no ?? item.q ?? idx + 1) || (idx + 1);
    const sec = normalizeImportSection(item.section ?? item.sec, mode);
    if (!sec) {
      errors.push(`Row ${idx + 1} (Q${qNo}): missing or invalid section "${item.section || ''}". Use english, legal, logical, qt (or quantitative), or gk.`);
      return;
    }

    const selRaw = String(item.selected_option ?? item.selected ?? '').trim().toUpperCase();
    const corrRaw = String(item.correct_option ?? item.correct ?? '').trim().toUpperCase();
    const selected_option = ['A', 'B', 'C', 'D'].includes(selRaw) ? selRaw : '';
    const correct_option = ['A', 'B', 'C', 'D'].includes(corrRaw) ? corrRaw : '';

    const outRaw = String(item.outcome ?? item.result ?? '').trim().toLowerCase();
    let outcome = '';
    if (['correct', 'right', 'c', 'r'].includes(outRaw)) outcome = 'correct';
    else if (['wrong', 'incorrect', 'w'].includes(outRaw)) outcome = 'wrong';
    else if (['skipped', 'skip', 'unattempted', 's'].includes(outRaw)) outcome = 'skipped';
    else if (correct_option) {
      outcome = !selected_option ? 'skipped' : selected_option === correct_option ? 'correct' : 'wrong';
    } else if (mode === 'mock') {
      outcome = 'pending';
    }

    if (!outcome) {
      errors.push(`Row ${idx + 1} (Q${qNo}): provide outcome (correct/wrong/skipped) OR selected_option + correct_option.`);
      return;
    }

    const timeVal = item.time_seconds ?? item.time_sec ?? item.seconds ?? '';
    const time_seconds = timeVal !== '' && timeVal !== null && timeVal !== undefined && !Number.isNaN(Number(timeVal)) && Number(timeVal) > 0
      ? Math.min(3600, Math.round(Number(timeVal)))
      : null;

    const rawSkill = String(item.skill_key ?? item.skill ?? '').trim();
    let skill_key = '';
    if (rawSkill) {
      if (!validSkills.size || validSkills.has(rawSkill)) {
        skill_key = rawSkill;
      } else {
        warnings.push(`Q${qNo}: unknown skill "${rawSkill}" ignored (check Sample for valid 31 CLAT skill keys).`);
      }
    }

    const difficulty_level = normalizeDifficulty(item.difficulty_level ?? item.difficulty ?? item.diff);
    const confidence_level = normalizeConfidence(item.confidence_level ?? item.confidence ?? item.conf);
    const passage_ref = String(item.passage_ref ?? item.passage ?? '').trim().slice(0, 80);
    const topic_key = String(item.topic_key ?? item.topic ?? '').trim().slice(0, 80);
    const notes = String(item.notes ?? item.note ?? '').trim().slice(0, 400);

    let primary_error_code = null;
    let secondary_error_code = null;
    let root_cause = null;

    if (outcome === 'wrong') {
      const rawPrimary = String(item.primary_error_code ?? item.primary_error ?? item.error_code ?? '').trim().toUpperCase();
      const rawSecondary = String(item.secondary_error_code ?? item.secondary_error ?? '').trim().toUpperCase();
      const taxSec = sec === 'quantitative' ? 'qt' : sec;

      if (rawPrimary) {
        const entry = codeMap.get(rawPrimary);
        if (codeMap.size && !entry) {
          warnings.push(`Q${qNo}: unknown primary error code "${rawPrimary}" defaulted to NOT_SURE.`);
          primary_error_code = 'NOT_SURE';
        } else if (entry && entry.section && !['universal', 'preparation'].includes(entry.section) && entry.section !== taxSec) {
          warnings.push(`Q${qNo}: error code "${rawPrimary}" belongs to ${entry.section.toUpperCase()}, not ${taxSec.toUpperCase()} — defaulted to NOT_SURE.`);
          primary_error_code = 'NOT_SURE';
        } else {
          primary_error_code = rawPrimary;
        }
      } else {
        primary_error_code = 'NOT_SURE';
      }

      if (rawSecondary && rawSecondary !== primary_error_code) {
        const sEntry = codeMap.get(rawSecondary);
        if (!codeMap.size || (sEntry && (!sEntry.section || ['universal', 'preparation'].includes(sEntry.section) || sEntry.section === taxSec))) {
          secondary_error_code = rawSecondary;
        } else {
          warnings.push(`Q${qNo}: secondary error code "${rawSecondary}" is invalid for ${taxSec.toUpperCase()} and was skipped.`);
        }
      }

      root_cause = String(item.root_cause ?? item.cause ?? '').trim().slice(0, 100) || 'Not sure';
      mistakesLinked++;
    }

    if (outcome === 'correct') right++;
    else if (outcome === 'wrong') wrong++;
    else if (outcome === 'skipped') skipped++;
    else pending++;

    if (skill_key) skillsTagged++;
    if (difficulty_level) difficultyTagged++;
    if (passage_ref) passageTagged++;
    if (confidence_level) confidenceTagged++;

    if (!bySection[sec]) {
      bySection[sec] = { section: sec, total: 0, correct: 0, wrong: 0, skipped: 0, pending: 0 };
    }
    bySection[sec].total++;
    if (outcome === 'correct') bySection[sec].correct++;
    else if (outcome === 'wrong') bySection[sec].wrong++;
    else if (outcome === 'skipped') bySection[sec].skipped++;
    else bySection[sec].pending++;

    rows.push({
      question_number: qNo,
      section: sec,
      outcome,
      selected_option: selected_option || null,
      correct_option: correct_option || null,
      answer_key_status: String(item.answer_key_status || '').trim().toLowerCase() || (correct_option ? 'official_key' : 'self_reported'),
      time_seconds,
      skill_key: skill_key || null,
      difficulty_level: difficulty_level || null,
      passage_ref: passage_ref || null,
      confidence_level: confidence_level || null,
      primary_error_code,
      secondary_error_code,
      root_cause,
      topic_key: topic_key || null,
      notes
    });
  });

  const pos = Number(marking.positive ?? 1);
  const neg = Number(marking.negative ?? 0.25);
  const attempted = right + wrong;
  const scorableTotal = right + wrong + skipped;
  const net_score = Number((right * pos - wrong * neg).toFixed(2));
  const max_marks = Number((scorableTotal * pos).toFixed(2));
  const accuracy = attempted > 0 ? Number(((right / attempted) * 100).toFixed(1)) : 0;

  const sectionSummary = Object.values(bySection).map((s) => {
    const att = s.correct + s.wrong;
    const marks = Number((s.correct * pos - s.wrong * neg).toFixed(2));
    return {
      ...s,
      attempted: att,
      marks,
      accuracy: att > 0 ? Number(((s.correct / att) * 100).toFixed(1)) : 0
    };
  });

  return {
    format: detectedFormat,
    rows,
    errors,
    warnings,
    summary: {
      total: rows.length,
      correct: right,
      wrong,
      skipped,
      pending,
      attempted,
      net_score,
      max_marks,
      negative_marks: Number((wrong * neg).toFixed(2)),
      accuracy,
      skillsTagged,
      difficultyTagged,
      passageTagged,
      confidenceTagged,
      mistakesLinked,
      bySection: sectionSummary
    }
  };
}

// === IN-APP SAMPLES (CSV + JSON) FOR DAILY PRACTICE LOG ===
export const DAILY_PRACTICE_SAMPLE_CSV = [
  'question_number,section,outcome,time_seconds,skill_key,difficulty,passage_ref,confidence,primary_error_code,secondary_error_code,root_cause,notes',
  '1,english,correct,42,en_main_idea,standard,RC-P1,high,,,,Identified central theme cleanly',
  '2,english,wrong,58,en_inference,advanced,RC-P1,medium,EN03,EX02,Rushed reading,"Over-inferred beyond passage scope"',
  '3,legal,correct,50,le_rule_extraction,standard,LE-P1,high,,,,Matched statutory rule accurately',
  '4,legal,wrong,74,le_fact_application,advanced,LE-P1,high,LE03,LE02,Overthinking / changed right answer,"Missed exception clause in proviso"',
  '5,logical,skipped,30,lr_assumption,advanced,LR-P1,low,,,,Skipped tricky assumption under time',
  '6,qt,wrong,95,qt_percentage,standard,QT-Set1,medium,QT02,,Time pressure / panic,"Used wrong base for percentage change"'
].join('\n');

export const DAILY_PRACTICE_SAMPLE_JSON = JSON.stringify(
  {
    questions: [
      {
        question_number: 1,
        section: 'english',
        outcome: 'correct',
        time_seconds: 42,
        skill_key: 'en_main_idea',
        difficulty: 'standard',
        passage_ref: 'RC-P1',
        confidence: 'high',
        notes: 'Identified central theme cleanly'
      },
      {
        question_number: 2,
        section: 'english',
        outcome: 'wrong',
        time_seconds: 58,
        skill_key: 'en_inference',
        difficulty: 'advanced',
        passage_ref: 'RC-P1',
        confidence: 'medium',
        primary_error_code: 'EN03',
        secondary_error_code: 'EX02',
        root_cause: 'Rushed reading',
        notes: 'Over-inferred beyond passage scope'
      },
      {
        question_number: 3,
        section: 'legal',
        outcome: 'correct',
        time_seconds: 50,
        skill_key: 'le_rule_extraction',
        difficulty: 'standard',
        passage_ref: 'LE-P1',
        confidence: 'high'
      },
      {
        question_number: 4,
        section: 'legal',
        outcome: 'wrong',
        time_seconds: 74,
        skill_key: 'le_fact_application',
        difficulty: 'advanced',
        passage_ref: 'LE-P1',
        confidence: 'high',
        primary_error_code: 'LE03',
        secondary_error_code: 'LE02',
        root_cause: 'Overthinking / changed right answer',
        notes: 'Missed exception clause in proviso'
      },
      {
        question_number: 5,
        section: 'logical',
        outcome: 'skipped',
        time_seconds: 30,
        skill_key: 'lr_assumption',
        difficulty: 'advanced',
        passage_ref: 'LR-P1',
        confidence: 'low'
      },
      {
        question_number: 6,
        section: 'qt',
        outcome: 'wrong',
        time_seconds: 95,
        skill_key: 'qt_percentage',
        difficulty: 'standard',
        passage_ref: 'QT-Set1',
        confidence: 'medium',
        primary_error_code: 'QT02',
        secondary_error_code: '',
        root_cause: 'Time pressure / panic',
        notes: 'Used wrong base for percentage change'
      }
    ]
  },
  null,
  2
);

// === IN-APP SAMPLES (CSV + JSON) FOR MOCKS ===
export const MOCK_SAMPLE_CSV = [
  'q_no,section,selected,correct,time_sec,skill_key,difficulty,passage_ref,confidence,primary_error_code,secondary_error_code,root_cause,notes',
  '1,english,B,B,40,en_main_idea,standard,RC-P1,high,,,,Clean main idea elimination',
  '2,english,C,A,64,en_inference,advanced,RC-P1,medium,EN03,EX02,Rushed reading,"Picked extreme inference option"',
  '3,legal,A,C,72,le_fact_application,advanced,LE-P1,high,LE03,LE02,Overthinking / changed right answer,"Ignored statutory exception"',
  '4,logical,D,D,52,lr_assumption,standard,LR-P1,low,,,,Guessed right — review assumption logic',
  '5,quantitative,,B,35,qt_percentage,advanced,QT-Set1,low,,,,Skipped long calculation',
  '6,gk,C,A,22,gk_event_recall,easy,GK-P1,medium,GK02,,Not sure,"Confused committee chairperson"'
].join('\n');

export const MOCK_SAMPLE_JSON = JSON.stringify(
  {
    questions: [
      {
        question_number: 1,
        section: 'english',
        selected_option: 'B',
        correct_option: 'B',
        time_seconds: 40,
        skill_key: 'en_main_idea',
        difficulty: 'standard',
        passage_ref: 'RC-P1',
        confidence: 'high',
        notes: 'Clean main idea elimination'
      },
      {
        question_number: 2,
        section: 'english',
        selected_option: 'C',
        correct_option: 'A',
        time_seconds: 64,
        skill_key: 'en_inference',
        difficulty: 'advanced',
        passage_ref: 'RC-P1',
        confidence: 'medium',
        primary_error_code: 'EN03',
        secondary_error_code: 'EX02',
        root_cause: 'Rushed reading',
        notes: 'Picked extreme inference option'
      },
      {
        question_number: 3,
        section: 'legal',
        selected_option: 'A',
        correct_option: 'C',
        time_seconds: 72,
        skill_key: 'le_fact_application',
        difficulty: 'advanced',
        passage_ref: 'LE-P1',
        confidence: 'high',
        primary_error_code: 'LE03',
        secondary_error_code: 'LE02',
        root_cause: 'Overthinking / changed right answer',
        notes: 'Ignored statutory exception'
      },
      {
        question_number: 4,
        section: 'logical',
        selected_option: 'D',
        correct_option: 'D',
        time_seconds: 52,
        skill_key: 'lr_assumption',
        difficulty: 'standard',
        passage_ref: 'LR-P1',
        confidence: 'low',
        notes: 'Guessed right — review assumption logic'
      },
      {
        question_number: 5,
        section: 'quantitative',
        selected_option: '',
        correct_option: 'B',
        time_seconds: 35,
        skill_key: 'qt_percentage',
        difficulty: 'advanced',
        passage_ref: 'QT-Set1',
        confidence: 'low',
        notes: 'Skipped long calculation'
      },
      {
        question_number: 6,
        section: 'gk',
        selected_option: 'C',
        correct_option: 'A',
        time_seconds: 22,
        skill_key: 'gk_event_recall',
        difficulty: 'easy',
        passage_ref: 'GK-P1',
        confidence: 'medium',
        primary_error_code: 'GK02',
        secondary_error_code: '',
        root_cause: 'Not sure',
        notes: 'Confused committee chairperson'
      }
    ]
  },
  null,
  2
);

export function downloadSampleFile(filename, content, mime = 'text/plain;charset=utf-8') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// === PER-MOCK QUESTION-LEVEL ANALYSIS (Skills, Difficulty, Passage, Confidence, Primary/Secondary Errors & Root Causes) ===
export function computeMockQuestionAnalysis(mockQuestions = [], skillTaxonomy = [], errorTaxonomy = []) {
  const qs = Array.isArray(mockQuestions) ? mockQuestions : [];
  const skillLabelMap = new Map((skillTaxonomy || []).map((s) => [s.key, s.label]));
  const errLabelMap = new Map((errorTaxonomy || []).map((c) => [c.code, c.label]));

  const bucketStats = (map, key, label, q) => {
    if (!map.has(key)) {
      map.set(key, { key, label, total: 0, correct: 0, wrong: 0, skipped: 0, time_sum: 0, time_n: 0 });
    }
    const b = map.get(key);
    b.total++;
    if (q.outcome === 'correct') b.correct++;
    else if (q.outcome === 'wrong') b.wrong++;
    else b.skipped++;
    if (Number(q.time_seconds) > 0) {
      b.time_sum += Number(q.time_seconds);
      b.time_n++;
    }
  };

  const finalize = (map) =>
    Array.from(map.values()).map((b) => {
      const att = b.correct + b.wrong;
      return {
        ...b,
        attempted: att,
        accuracy_pct: att > 0 ? Math.round((b.correct / att) * 100) : null,
        avg_sec: b.time_n > 0 ? Math.round(b.time_sum / b.time_n) : null
      };
    });

  const skillsMap = new Map();
  const diffMap = new Map();
  const passageMap = new Map();
  const confMap = new Map();
  const primaryErrMap = new Map();
  const secondaryErrMap = new Map();
  const rootCauseMap = new Map();

  let wrongCount = 0;
  let highConfWrong = 0;
  let lowConfCorrect = 0;

  for (const q of qs) {
    if (q.skill_key) {
      bucketStats(skillsMap, q.skill_key, skillLabelMap.get(q.skill_key) || q.skill_key, q);
    }
    const dl = normalizeDifficulty(q.difficulty_level) || 'untagged';
    bucketStats(diffMap, dl, dl === 'untagged' ? 'Untagged' : dl[0].toUpperCase() + dl.slice(1), q);

    if (q.passage_ref) {
      bucketStats(passageMap, q.passage_ref, q.passage_ref, q);
    }

    const cl = normalizeConfidence(q.confidence_level) || 'unrecorded';
    bucketStats(confMap, cl, cl === 'unrecorded' ? 'Unrecorded' : cl[0].toUpperCase() + cl.slice(1), q);
    if (cl === 'high' && q.outcome === 'wrong') highConfWrong++;
    if (cl === 'low' && q.outcome === 'correct') lowConfCorrect++;

    if (q.outcome === 'wrong') {
      wrongCount++;
      const pCode = q.primary_error_code || 'NOT_SURE';
      primaryErrMap.set(pCode, (primaryErrMap.get(pCode) || 0) + 1);
      if (q.secondary_error_code) {
        secondaryErrMap.set(q.secondary_error_code, (secondaryErrMap.get(q.secondary_error_code) || 0) + 1);
      }
      const rc = q.root_cause || 'Not sure';
      rootCauseMap.set(rc, (rootCauseMap.get(rc) || 0) + 1);
    }
  }

  const bySkill = finalize(skillsMap).sort((a, b) => (a.accuracy_pct ?? 999) - (b.accuracy_pct ?? 999) || b.wrong - a.wrong);
  const diffOrder = { easy: 0, standard: 1, advanced: 2, untagged: 3 };
  const byDifficulty = finalize(diffMap).sort((a, b) => (diffOrder[a.key] ?? 9) - (diffOrder[b.key] ?? 9));
  const byPassage = finalize(passageMap).sort((a, b) => b.wrong - a.wrong || (a.accuracy_pct ?? 999) - (b.accuracy_pct ?? 999));
  const confOrder = { high: 0, medium: 1, low: 2, unrecorded: 3 };
  const byConfidence = finalize(confMap).sort((a, b) => (confOrder[a.key] ?? 9) - (confOrder[b.key] ?? 9));

  const primaryErrors = Array.from(primaryErrMap.entries())
    .map(([code, count]) => ({ code, label: errLabelMap.get(code) || code, count }))
    .sort((a, b) => b.count - a.count);

  const secondaryErrors = Array.from(secondaryErrMap.entries())
    .map(([code, count]) => ({ code, label: errLabelMap.get(code) || code, count }))
    .sort((a, b) => b.count - a.count);

  const rootCauses = Array.from(rootCauseMap.entries())
    .map(([cause, count]) => ({ cause, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total_questions: qs.length,
    wrong_count: wrongCount,
    high_conf_wrong: highConfWrong,
    low_conf_correct: lowConfCorrect,
    by_skill: bySkill,
    by_difficulty: byDifficulty,
    by_passage: byPassage,
    by_confidence: byConfidence,
    primary_errors: primaryErrors,
    secondary_errors: secondaryErrors,
    root_causes: rootCauses
  };
}
