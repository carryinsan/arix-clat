// Controlled Versioned CLAT Skill Taxonomy (Section -> Skill) & Curated Original Starter Practice Sets
export const SKILL_TAXONOMY_VERSION = 'v9.0-clat';

export const SKILL_TAXONOMY = Object.freeze([
  // English Language
  { key: 'en_main_idea', section: 'english', label: 'Main Idea & Central Theme' },
  { key: 'en_inference', section: 'english', label: 'Reading Inference' },
  { key: 'en_tone', section: 'english', label: 'Author Tone & Attitude' },
  { key: 'en_vocab_context', section: 'english', label: 'Vocabulary in Context' },
  { key: 'en_arg_structure', section: 'english', label: 'Passage & Argument Structure' },
  { key: 'en_comparison', section: 'english', label: 'Cross-Viewpoint Comparison' },

  // Legal Reasoning
  { key: 'le_rule_extraction', section: 'legal', label: 'Principle & Rule Extraction' },
  { key: 'le_element_id', section: 'legal', label: 'Legal Element Identification' },
  { key: 'le_fact_application', section: 'legal', label: 'Application to Facts' },
  { key: 'le_exception_handling', section: 'legal', label: 'Exceptions & Provisos' },
  { key: 'le_changed_fact', section: 'legal', label: 'Changed-Fact Variants' },

  // Logical Reasoning
  { key: 'lr_conclusion', section: 'logical', label: 'Identifying Conclusions' },
  { key: 'lr_assumption', section: 'logical', label: 'Hidden Assumptions' },
  { key: 'lr_inference', section: 'logical', label: 'Logical Inference' },
  { key: 'lr_strengthen', section: 'logical', label: 'Strengthening Arguments' },
  { key: 'lr_weaken', section: 'logical', label: 'Weakening Arguments' },
  { key: 'lr_flaw', section: 'logical', label: 'Logical Flaws & Fallacies' },
  { key: 'lr_evaluate', section: 'logical', label: 'Evaluating Arguments' },

  // Quantitative Techniques
  { key: 'qt_data_extraction', section: 'quantitative', label: 'Data Extraction (Tables/Charts)' },
  { key: 'qt_ratio', section: 'quantitative', label: 'Ratios & Proportions' },
  { key: 'qt_percentage', section: 'quantitative', label: 'Percentages & Change' },
  { key: 'qt_average', section: 'quantitative', label: 'Averages & Weighted Means' },
  { key: 'qt_comparison', section: 'quantitative', label: 'Quantitative Comparison' },
  { key: 'qt_arithmetic', section: 'quantitative', label: 'Arithmetic Accuracy' },
  { key: 'qt_multi_step', section: 'quantitative', label: 'Multi-Step Caselets' },

  // Current Affairs including General Knowledge
  { key: 'gk_event_recall', section: 'gk', label: 'Event & Fact Recall' },
  { key: 'gk_chronology', section: 'gk', label: 'Chronology & Milestones' },
  { key: 'gk_institution', section: 'gk', label: 'Institutions & Functions' },
  { key: 'gk_scheme_report', section: 'gk', label: 'Schemes, Indices & Reports' },
  { key: 'gk_constitutional', section: 'gk', label: 'Constitutional & Legal Context' },
  { key: 'gk_international', section: 'gk', label: 'International Relations & Treaties' }
]);

export const SKILL_MAP = Object.freeze(
  SKILL_TAXONOMY.reduce((acc, s) => {
    acc[s.key] = s;
    return acc;
  }, {})
);

export function normalizeSectionKey(sec) {
  const s = String(sec || '').trim().toLowerCase();
  if (s === 'qt' || s === 'quant' || s === 'quantitative techniques') return 'quantitative';
  if (s === 'ca' || s === 'current affairs' || s === 'general knowledge' || s === 'gk/ca') return 'gk';
  if (s === 'english language' || s === 'rc' || s === 'en') return 'english';
  if (s === 'legal reasoning' || s === 'le') return 'legal';
  if (s === 'logical reasoning' || s === 'cr' || s === 'lr') return 'logical';
  return s || 'general';
}

export const CURRENT_AFFAIRS_THEMES = Object.freeze([
  'National',
  'International',
  'Polity & Constitution',
  'Law & Judiciary',
  'Economy & Finance',
  'Government Schemes',
  'Reports & Indices',
  'Appointments & Awards',
  'Science & Environment',
  'Organisations & Agreements'
]);

// Original starter practice sets (100% original, never scraped from coaching providers)
// Zero hardcoded passages: all practice passages are generated 100% live via OpenRouter.
export const ORIGINAL_PRACTICE_SETS = {};
