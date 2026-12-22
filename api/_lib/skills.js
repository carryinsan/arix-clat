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
export const ORIGINAL_PRACTICE_SETS = Object.freeze({
  english: {
    id: 'orig_en_01',
    title: 'Original English RC — Urban Shade & Heat Equity',
    section: 'english',
    suggested_minutes: 6,
    passage:
      'Municipal planners often measure heatwaves solely through regional weather stations located near open airports. Yet within dense cities, surface temperatures can differ by six degrees Celsius between tree-lined avenues and concrete transit corridors. Critics argue that citywide advisories obscure this micro-climate divide, leaving outdoor workers in unshaded districts exposed even when average readings appear moderate. While reflective roofing offers immediate relief, ecologists caution that engineered surfaces cannot replicate the evaporative cooling and stormwater retention of mature urban canopies.',
    questions: [
      {
        q_no: 1,
        skill_key: 'en_main_idea',
        difficulty: 'standard',
        prompt: 'Which statement best captures the central argument of the passage?',
        options: {
          A: 'Airport weather stations should be replaced by private rooftop sensors.',
          B: 'Citywide temperature averages mask local heat disparities that require ecological as well as engineered solutions.',
          C: 'Reflective roofs are ineffective at reducing urban heat compared to transit corridors.',
          D: 'Outdoor workers are unaffected by moderate regional temperatures.'
        },
        correct_option: 'B',
        explanation: 'The passage contrasts airport averages with intra-city micro-climates and notes that reflective roofs help immediately but cannot replace urban tree canopies.'
      },
      {
        q_no: 2,
        skill_key: 'en_inference',
        difficulty: 'standard',
        prompt: 'What can be most reasonably inferred about a city that relies exclusively on reflective roofing?',
        options: {
          A: 'It will eliminate all micro-climate temperature gaps within a year.',
          B: 'It may lower surface heat quickly yet miss secondary ecological benefits like stormwater retention.',
          C: 'It will experience hotter temperatures near open airports.',
          D: 'It no longer needs heat advisories for outdoor workers.'
        },
        correct_option: 'B',
        explanation: 'The final sentence states reflective roofing offers immediate relief but cannot replicate evaporative cooling and stormwater retention.'
      },
      {
        q_no: 3,
        skill_key: 'en_tone',
        difficulty: 'standard',
        prompt: 'The author’s tone toward relying solely on airport weather averages is best described as:',
        options: {
          A: 'Mocking and dismissive',
          B: 'Analytical and constructively critical',
          C: 'Indifferent and detached',
          D: 'Celebratory and optimistic'
        },
        correct_option: 'B',
        explanation: 'The passage explains the limitation calmly with concrete evidence and balances engineered vs. ecological remedies.'
      }
    ]
  },
  legal: {
    id: 'orig_le_01',
    title: 'Original Legal Reasoning — Duty of Care & Intervening Acts',
    section: 'legal',
    suggested_minutes: 6,
    passage:
      'Principle: A warehouse operator owes a duty of reasonable care to prevent stored hazardous materials from escaping onto neighbouring land. Liability for negligence arises only when a breach of this duty directly causes foreseeable harm. However, if an independent third party commits a deliberate, unforeseeable act that breaks the chain of causation, the original operator is not liable for the resulting harm unless the operator’s own carelessness made that third-party act reasonably foreseeable.',
    questions: [
      {
        q_no: 1,
        skill_key: 'le_fact_application',
        difficulty: 'standard',
        prompt: 'Meera stores industrial dye in sealed drums inside a locked, guarded compound. During a sudden burglary using specialised cutting gear, intruders puncture a drum and dye flows into a neighbour’s garden. Applying the principle, is Meera liable?',
        options: {
          A: 'Yes, because hazardous material escaped from her land regardless of fault.',
          B: 'No, because the deliberate burglary broke the chain of causation and her precautions did not make it foreseeable.',
          C: 'Yes, because any burglary is automatically foreseeable for every warehouse.',
          D: 'No, because dye is never a hazardous material.'
        },
        correct_option: 'B',
        explanation: 'The compound was locked and guarded, so Meera did not breach reasonable care; the deliberate third-party burglary broke the chain of causation.'
      },
      {
        q_no: 2,
        skill_key: 'le_changed_fact',
        difficulty: 'advanced',
        prompt: 'Changed Fact: Suppose Meera left the compound gate unlocked for three weeks despite two prior break-ins reported on the same street, and vandals opened an unsealed valve. How does the outcome change?',
        options: {
          A: 'Meera remains non-liable because vandals are still third parties.',
          B: 'Meera is likely liable because her carelessness made the third-party interference reasonably foreseeable.',
          C: 'Only the neighbour is liable for not building a wall.',
          D: 'Liability disappears because the gate was open in daylight.'
        },
        correct_option: 'B',
        explanation: 'Under the exception in the final clause, leaving the gate unlocked after prior break-ins makes third-party tampering reasonably foreseeable.'
      }
    ]
  },
  logical: {
    id: 'orig_lr_01',
    title: 'Original Logical Reasoning — Library Study Hours & Exam Scores',
    section: 'logical',
    suggested_minutes: 5,
    passage:
      'A university survey found that students who spent more than 15 hours per week inside the main library scored 18% higher on final examinations than peers who studied under 5 hours there. Based on this finding, the Dean concluded that extending library opening hours by three hours each night will raise the university’s overall examination average.',
    questions: [
      {
        q_no: 1,
        skill_key: 'lr_assumption',
        difficulty: 'standard',
        prompt: 'Which assumption is required by the Dean’s conclusion?',
        options: {
          A: 'All students prefer studying late at night rather than in the morning.',
          B: 'Greater access to the library will cause students who currently study less to study more effectively, rather than merely reflecting pre-existing study habits.',
          C: 'Final examinations are graded on a strict curve.',
          D: 'The main library currently lacks seating during daytime hours.'
        },
        correct_option: 'B',
        explanation: 'The Dean treats correlation between library hours and high scores as causation that longer hours will increase overall scores.'
      },
      {
        q_no: 2,
        skill_key: 'lr_weaken',
        difficulty: 'standard',
        prompt: 'Which of the following, if true, most seriously weakens the Dean’s plan?',
        options: {
          A: 'Library utility bills will rise by 4% during examination month.',
          B: 'Students who score highest already finish their library study before 8 PM and rarely use late-night hours, while lower-scoring students study off-campus due to evening jobs.',
          C: 'The university recently added 500 new e-books to its online catalogue.',
          D: 'Some students study in groups rather than alone.'
        },
        correct_option: 'B',
        explanation: 'If neither group will meaningfully use the extra late-night hours, extending opening hours will not raise the overall average.'
      }
    ]
  },
  quantitative: {
    id: 'orig_qt_01',
    title: 'Original Quantitative Caselet — Solar Microgrid Output',
    section: 'quantitative',
    suggested_minutes: 6,
    passage:
      'A district operates two community solar microgrids, Alpha and Beta. In April, Alpha generated 480 kWh and Beta generated 320 kWh. In May, Alpha’s output increased by 25%, while Beta’s output decreased by 15%. Every kWh generated is sold at a flat tariff of ₹6.',
    questions: [
      {
        q_no: 1,
        skill_key: 'qt_percentage',
        difficulty: 'standard',
        prompt: 'What was the combined energy output (in kWh) of Alpha and Beta in May?',
        options: {
          A: '842 kWh',
          B: '872 kWh',
          C: '880 kWh',
          D: '912 kWh'
        },
        correct_option: 'B',
        explanation: 'Alpha in May = 480 × 1.25 = 600 kWh. Beta in May = 320 × 0.85 = 272 kWh. Total = 600 + 272 = 872 kWh.'
      },
      {
        q_no: 2,
        skill_key: 'qt_ratio',
        difficulty: 'standard',
        prompt: 'What is the ratio of Alpha’s May output to Beta’s May output in simplest form?',
        options: {
          A: '75 : 34',
          B: '15 : 8',
          C: '25 : 17',
          D: '30 : 17'
        },
        correct_option: 'A',
        explanation: '600 : 272 divided by 8 gives 75 : 34.'
      },
      {
        q_no: 3,
        skill_key: 'qt_arithmetic',
        difficulty: 'standard',
        prompt: 'How much additional revenue (in ₹) did the combined microgrids earn in May compared to April?',
        options: {
          A: '₹360',
          B: '₹432',
          C: '₹480',
          D: '₹520'
        },
        correct_option: 'B',
        explanation: 'April total = 480 + 320 = 800 kWh. May total = 872 kWh. Increase = 72 kWh × ₹6 = ₹432.'
      }
    ]
  },
  gk: {
    id: 'orig_gk_01',
    title: 'Original GK & Constitutional Context — Judicial Institutions',
    section: 'gk',
    suggested_minutes: 4,
    passage:
      'Under the Constitution of India, the Supreme Court serves as the final court of appeal and the guardian of Fundamental Rights. Writ jurisdiction is conferred not only on the Supreme Court for enforcing Fundamental Rights, but also on High Courts for both Fundamental Rights and other legal purposes.',
    questions: [
      {
        q_no: 1,
        skill_key: 'gk_constitutional',
        difficulty: 'standard',
        prompt: 'Which Articles of the Constitution of India confer writ jurisdiction on the Supreme Court and the High Courts respectively?',
        options: {
          A: 'Article 14 and Article 21',
          B: 'Article 32 and Article 226',
          C: 'Article 136 and Article 227',
          D: 'Article 142 and Article 214'
        },
        correct_option: 'B',
        explanation: 'Article 32 empowers the Supreme Court to issue writs for Fundamental Rights; Article 226 empowers High Courts for Fundamental Rights and any other purpose.'
      },
      {
        q_no: 2,
        skill_key: 'gk_institution',
        difficulty: 'standard',
        prompt: 'Which writ is issued by a higher court to direct a public authority to perform a public duty it has failed or refused to perform?',
        options: {
          A: 'Habeas Corpus',
          B: 'Mandamus',
          C: 'Quo Warranto',
          D: 'Certiorari'
        },
        correct_option: 'B',
        explanation: 'Mandamus ("we command") compels a public official or body to perform a mandatory public duty.'
      }
    ]
  }
});
