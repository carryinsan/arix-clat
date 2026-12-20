import { getLocalIsoDateDaysAgo, getLocalWeekKey } from './time.js';
// ArixCLAT Next-Evolution Gamification Universe: THE ARIX UNIVERSE
// - 3 Strictly Separate Progression Tracks: Player Level (XP), Skill Mastery (Evidence), Campaign Progress (Milestones)
// - 8 Explorable Architectural Locations (Zero Maintenance Decay!)
// - Max 3 Active Weekly Quests (No Daily Pressure) + 5 Weekly Boss Encounters
// - 6 Hall of Fame Rooms + Evolving Signature Trophy + 5-Stage 3D Arix Core
// - 90 Achievements + 16 Prestigious Collectibles (5 Rarities, Zero Loot Boxes)

export const RANK_LADDER = [
  { level: 1, title: 'Initiate', minXp: 0, color: '#64748b' },
  { level: 2, title: 'Pathfinder', minXp: 150, color: '#38bdf8' },
  { level: 3, title: 'Scholar', minXp: 400, color: '#06b6d4' },
  { level: 4, title: 'Analyst', minXp: 800, color: '#3b82f6' },
  { level: 5, title: 'Strategist', minXp: 1400, color: '#6366f1' },
  { level: 6, title: 'Specialist', minXp: 2200, color: '#8b5cf6' },
  { level: 7, title: 'Elite', minXp: 3300, color: '#a855f7' },
  { level: 8, title: 'Grandmaster', minXp: 4700, color: '#eab308' },
  { level: 9, title: 'Sovereign', minXp: 6500, color: '#f59e0b' },
  { level: 10, title: 'Apex', minXp: 9000, color: '#facc15' }
];

export const XP_ECONOMY = Object.freeze({
  daily_pulse: 10,
  study_session: 5,
  error_investigation: 8,
  scheduled_review: 6,
  sectional_mock: 20,
  mini_mock: 25,
  full_mock: 35,
  mock_autopsy: 20,
  weekly_review: 25,
  monthly_report: 50,
  sustained_improvement: 40
});

export const REALMS = [
  {
    realm_key: 'awakening',
    month_order: 1,
    month_name: 'April 2027',
    location: 'Origin Sanctuary',
    represents: 'Beginning the journey',
    title: 'The Awakening',
    subtitle: 'Baseline Establishment',
    visual_unlock: 'Illuminated central sanctuary & crystal arch',
    accent: '#38bdf8',
    deliverable: 'Baseline Intelligence Report',
    milestone_rule: 'Log 5 active days, 1 mock, and 5 classified errors',
    check: (ctx) => ctx.activeDays >= 5 && ctx.totalMocks >= 1 && ctx.totalErrors >= 5
  },
  {
    realm_key: 'foundation',
    month_order: 2,
    month_name: 'May 2027',
    location: 'Knowledge Gardens',
    represents: 'Preparation consistency',
    title: 'The Foundation',
    subtitle: 'Consistency Development',
    visual_unlock: 'Luminous terraced gardens & cyan aqueducts',
    accent: '#06b6d4',
    deliverable: 'First Meaningful Monthly Trend Report',
    milestone_rule: 'Log 14 active days, 3 mocks, and 60%+ weekly consistency',
    check: (ctx) => ctx.activeDays >= 14 && ctx.totalMocks >= 3 && ctx.weeklyConsistency >= 60
  },
  {
    realm_key: 'forge',
    month_order: 3,
    month_name: 'June 2027',
    location: 'Crystal Forge',
    represents: 'Error correction',
    title: 'The Forge',
    subtitle: 'Error Intelligence',
    visual_unlock: 'Molten amber forge spire & error-refining rings',
    accent: '#f97316',
    deliverable: 'Deep Error Intelligence Report',
    milestone_rule: 'Log 25 errors, resolve 3+ recurring mistakes, 5 mocks',
    check: (ctx) => ctx.totalErrors >= 25 && ctx.resolvedErrors >= 3 && ctx.totalMocks >= 5
  },
  {
    realm_key: 'ascendant',
    month_order: 4,
    month_name: 'July 2027',
    location: 'Observatory',
    represents: 'Performance intelligence',
    title: 'The Ascendant',
    subtitle: 'Competitive Pattern Awareness',
    visual_unlock: 'Celestial dome & sky-bridge constellations',
    accent: '#3b82f6',
    deliverable: 'Pattern and Strategy Intelligence Report',
    milestone_rule: 'Complete 8 mocks across 2+ providers and 1,500+ total questions',
    check: (ctx) => ctx.totalMocks >= 8 && ctx.providerCount >= 2 && ctx.totalQuestions >= 1500
  },
  {
    realm_key: 'observatory',
    month_order: 5,
    month_name: 'August 2027',
    location: 'Strategy Tower',
    represents: 'Mock analysis',
    title: 'The Observatory',
    subtitle: 'Advanced Trend Analysis',
    visual_unlock: 'Twin tactical spires & orbital radar rings',
    accent: '#8b5cf6',
    deliverable: 'Comprehensive Five-Month Performance Audit',
    milestone_rule: 'Complete 12 mocks, 45 active days, and 3,000+ total questions',
    check: (ctx) => ctx.totalMocks >= 12 && ctx.activeDays >= 45 && ctx.totalQuestions >= 3000
  },
  {
    realm_key: 'citadel',
    month_order: 6,
    month_name: 'September 2027',
    location: 'Hall of Champions',
    represents: 'Achievements',
    title: 'The Citadel',
    subtitle: 'Execution Consistency',
    visual_unlock: 'Grand colonnade & floating trophy monuments',
    accent: '#a855f7',
    deliverable: 'Competitive Performance Review',
    milestone_rule: 'Complete 18 mocks, 70%+ accuracy average, and 65 active days',
    check: (ctx) => ctx.totalMocks >= 18 && ctx.avgAccuracy >= 70 && ctx.activeDays >= 65
  },
  {
    realm_key: 'summit',
    month_order: 7,
    month_name: 'October 2027',
    location: 'Celestial Citadel',
    represents: 'Long-term milestones',
    title: 'The Summit',
    subtitle: 'Performance Optimisation',
    visual_unlock: 'Golden citadel rings & elevated crown towers',
    accent: '#eab308',
    deliverable: 'Final Optimisation Report',
    milestone_rule: 'Complete 25 mocks, resolve 15+ errors, and 90 active days',
    check: (ctx) => ctx.totalMocks >= 25 && ctx.resolvedErrors >= 15 && ctx.activeDays >= 90
  },
  {
    realm_key: 'apex',
    month_order: 8,
    month_name: 'November 2027',
    location: 'Apex Summit',
    represents: 'Final campaign completion',
    title: 'The Apex',
    subtitle: 'Final Readiness & Consolidation',
    visual_unlock: 'Fully illuminated Arix Universe & Apex Halo',
    accent: '#facc15',
    deliverable: 'The ArixCLAT Grand Performance Report',
    milestone_rule: 'Complete 35 mocks, 120 active days, and 8,000+ total questions',
    check: (ctx) => ctx.totalMocks >= 35 && ctx.activeDays >= 120 && ctx.totalQuestions >= 8000
  }
];

// Max 3 Active Weekly Quests (Study First Protocol: no daily pressure, no infinite refreshes)
export const WEEKLY_QUESTS = [
  {
    quest_key: 'precision_mission',
    title: 'The Precision Mission',
    description: 'Record and classify at least 3 mistakes from your completed practice or mocks this week.',
    rarity: 'Rare',
    reward_shards: 30,
    check: (ctx) => ctx.recentErrors7d >= 3
  },
  {
    quest_key: 'consistency_mission',
    title: 'The Consistency Mission',
    description: 'Complete at least 75% of your realistic planned study days this week.',
    rarity: 'Rare',
    reward_shards: 35,
    check: (ctx) => ctx.weeklyConsistency >= 75
  },
  {
    quest_key: 'intelligence_mission',
    title: 'The Intelligence Mission',
    description: 'Complete a full/sectional mock or generate your Weekly AI Performance Briefing.',
    rarity: 'Epic',
    reward_shards: 50,
    check: (ctx) => ctx.recentMocks7d.length >= 1 || ctx.recentWeeklyReports7d >= 1
  }
];

export const WEEKLY_BOSSES = [
  {
    boss_key: 'precision_guardian',
    name: 'Precision Guardian',
    domain: 'Accuracy',
    requirement: 'Achieve >= 80% accuracy on a mock this week (min 20 attempted)',
    reward_shards: 40,
    reward_mastery: 15,
    check: (ctx) => ctx.recentMocks7d.some((m) => Number(m.total_attempted) >= 20 && Number(m.accuracy) >= 80)
  },
  {
    boss_key: 'consistency_guardian',
    name: 'Consistency Guardian',
    domain: 'Rhythm',
    requirement: 'Meet >= 80% of your planned study days this week',
    reward_shards: 35,
    reward_mastery: 10,
    check: (ctx) => ctx.weeklyConsistency >= 80
  },
  {
    boss_key: 'error_guardian',
    name: 'Error Guardian',
    domain: 'Error Intelligence',
    requirement: 'Move at least 2 logged errors to Action Taken / Monitoring / Resolved this week',
    reward_shards: 40,
    reward_mastery: 15,
    check: (ctx) => ctx.actedErrorsCount >= 2
  },
  {
    boss_key: 'endurance_guardian',
    name: 'Endurance Guardian',
    domain: 'Full Simulation',
    requirement: 'Complete and log a full-length mock this week',
    reward_shards: 45,
    reward_mastery: 15,
    check: (ctx) => ctx.recentMocks7d.some((m) => m.mock_type === 'full')
  },
  {
    boss_key: 'recovery_guardian',
    name: 'Recovery Guardian',
    domain: 'Resilience',
    requirement: 'Improve net score over your previous comparable mock or complete a comeback session',
    reward_shards: 35,
    reward_mastery: 12,
    check: (ctx) => ctx.comebackDetected || ctx.latestMockImproved
  }
];

export const HALL_ROOMS = [
  { id: 'consistency', name: 'Hall of Consistency', subtitle: 'Discipline & sustainable study rhythm' },
  { id: 'mocks', name: 'Hall of Mocks', subtitle: 'Full simulations & sectional milestones' },
  { id: 'precision', name: 'Hall of Precision', subtitle: 'Error elimination & accuracy breakthroughs' },
  { id: 'achievements', name: 'Hall of Achievements', subtitle: 'Signature collectibles & emblems' },
  { id: 'records', name: 'Hall of Personal Records', subtitle: 'Your all-time highest benchmarks' },
  { id: 'campaign', name: 'Hall of Campaign Completion', subtitle: 'April–November 2027 Ascent monuments' }
];

export function computeLevelFromXp(xp) {
  const safeXp = Math.max(0, Number(xp || 0));
  let current = RANK_LADDER[0];
  let next = RANK_LADDER[1] || null;
  for (let i = 0; i < RANK_LADDER.length; i++) {
    if (safeXp >= RANK_LADDER[i].minXp) {
      current = RANK_LADDER[i];
      next = RANK_LADDER[i + 1] || null;
    }
  }
  const progressPct = next ? Math.min(100, Math.round(((safeXp - current.minXp) / (next.minXp - current.minXp)) * 100)) : 100;
  return {
    level: current.level,
    title: current.title,
    color: current.color,
    xp: safeXp,
    next_level_xp: next ? next.minXp : current.minXp,
    xp_to_next: next ? Math.max(0, next.minXp - safeXp) : 0,
    progress_pct: progressPct
  };
}

export function computeCoreStage({ level, masteryPoints, completedRealms }) {
  if (completedRealms >= 7 || level >= 9) {
    return { stage: 5, name: 'Apex Celestial Core', color: '#facc15', secondary: '#a855f7', description: 'Fully illuminated celestial core with triple orbital rings.' };
  }
  if (completedRealms >= 5 || masteryPoints >= 250 || level >= 7) {
    return { stage: 4, name: 'Golden-Blue Layered Core', color: '#eab308', secondary: '#38bdf8', description: 'Dual-layered energy lattice powered by sustained mastery.' };
  }
  if (completedRealms >= 3 || masteryPoints >= 100 || level >= 5) {
    return { stage: 3, name: 'Expanding Energy Structure', color: '#8b5cf6', secondary: '#22d3ee', description: 'Multi-ring crystalline geometry reflecting active forge progress.' };
  }
  if (completedRealms >= 1 || level >= 2) {
    return { stage: 2, name: 'Bright Crystalline Core', color: '#22d3ee', secondary: '#3b82f6', description: 'Faceted cyan crystal activated by early consistency.' };
  }
  return { stage: 1, name: 'Origin Energy Sphere', color: '#3b82f6', secondary: '#38bdf8', description: 'Initial sanctuary core awaiting your first milestones.' };
}

export function computeMasteryPoints({ mocks, errorLogs, dimensions, consistency, masteryRecords = [] }) {
  const fullMocks = mocks.filter((m) => m.mock_type === 'full');
  let mastery = 0;
  if (mocks.length >= 3 && dimensions.attempt_accuracy >= 70) mastery += Math.round((dimensions.attempt_accuracy - 65) * 4);
  const resolved = errorLogs.filter((e) => e.status === 'Resolved').length;
  mastery += resolved * 12;
  if (fullMocks.length >= 3 && dimensions.improvement_velocity > 0) mastery += Math.min(120, Math.round(dimensions.improvement_velocity * 25));
  if (fullMocks.length >= 4 && dimensions.section_consistency_sd <= 6) mastery += 60;
  if (dimensions.practice_volume >= 300 && dimensions.practice_balance_score >= 75) mastery += 40;
  if (consistency.total_active_days >= 20 && consistency.monthly_rhythm_pct >= 75) mastery += 35;
  const ledgerPts = (masteryRecords || []).reduce((s, r) => s + Number(r.mastery_points ?? r.points ?? 0), 0);
  mastery += ledgerPts;
  return Math.max(0, Math.round(mastery));
}

export function buildAchievementCatalog() {
  const list = [];
  const add = (code, category, name, description, rarity, shards, ruleFn) =>
    list.push({ code, category, name, description, rarity, shards, ruleFn });

  const dayMilestones = [
    [1, 'First Log', 'Record your very first preparation entry', 'Common', 10],
    [3, 'Three-Day Spark', 'Log meaningful preparation on 3 distinct days', 'Common', 15],
    [7, 'Seven-Day Rhythm', 'Accumulate 7 active preparation days', 'Common', 20],
    [14, 'Fortnight Cadence', 'Accumulate 14 active preparation days', 'Rare', 30],
    [21, 'Habit Architect', 'Accumulate 21 active preparation days', 'Rare', 35],
    [30, 'Thirty-Day Discipline', 'Accumulate 30 active preparation days', 'Rare', 45],
    [45, 'Mid-Quarter Anchor', 'Accumulate 45 active preparation days', 'Epic', 60],
    [60, 'Sixty-Day Sentinel', 'Accumulate 60 active preparation days', 'Epic', 75],
    [90, 'Quartermaster', 'Accumulate 90 active preparation days', 'Epic', 100],
    [120, 'The Unshaken', 'Maintain 120 active preparation days across the campaign', 'Legendary', 140],
    [150, 'Iron Rhythm', 'Accumulate 150 active preparation days', 'Legendary', 175],
    [180, 'Six-Month Pillar', 'Accumulate 180 active preparation days', 'Legendary', 220],
    [210, 'Unbroken Momentum', 'Accumulate 210 active preparation days', 'Mythic', 300]
  ];
  for (const [n, name, desc, rar, sh] of dayMilestones) add(`CON_DAYS_${n}`, 'Consistency', name, desc, rar, sh, (c) => c.activeDays >= n);
  add('CON_STREAK_7', 'Consistency', 'Weekly Rhythm Lock', 'Reach a 7-day flexible rhythm streak', 'Rare', 30, (c) => c.streak >= 7);
  add('CON_STREAK_21', 'Consistency', 'Tri-Week Flow', 'Reach a 21-day flexible rhythm streak', 'Epic', 70, (c) => c.streak >= 21);
  add('CON_STREAK_50', 'Consistency', 'Fifty-Day Pulse', 'Reach a 50-day flexible rhythm streak', 'Legendary', 150, (c) => c.streak >= 50);
  add('CON_WEEK_100', 'Consistency', 'Perfect Week', 'Hit 100% weekly planned consistency', 'Rare', 35, (c) => c.weeklyConsistency >= 100);
  add('CON_MONTH_85', 'Consistency', 'Monthly Commitment Medal', 'Sustain 85%+ 30-day preparation rhythm', 'Epic', 80, (c) => c.monthlyRhythm >= 85 && c.activeDays >= 20);
  add('CON_COMEBACK', 'Consistency', 'Return to Ascent', 'Re-establish practice after a 3+ day interruption', 'Rare', 35, (c) => c.comebackDetected);
  add('CON_MULTI_SESS', 'Consistency', 'Split-Session Tactician', 'Log 2+ study sessions in a single day', 'Common', 15, (c) => c.maxSessionsInADay >= 2);

  const mockMilestones = [
    [1, 'First Mock', 'Record your first mock result', 'Common', 15],
    [3, 'Early Calibrator', 'Record 3 mock results', 'Common', 25],
    [5, 'Five-Mock Baseline', 'Record 5 mock results', 'Rare', 40],
    [10, 'Ten-Mock Veteran', 'Record 10 mock results', 'Rare', 65],
    [15, 'Fifteen-Mock Tactician', 'Record 15 mock results', 'Epic', 85],
    [20, 'Twenty-Mock Commander', 'Record 20 mock results', 'Epic', 110],
    [30, 'Legendary Mock Analyst', 'Record 30 mock results with structured analysis', 'Legendary', 160],
    [40, 'Forty-Mock Titan', 'Record 40 mock results', 'Legendary', 200],
    [50, 'Fifty-Mock Milestone', 'Record 50 mock results', 'Mythic', 300]
  ];
  for (const [n, name, desc, rar, sh] of mockMilestones) add(`MCK_CNT_${n}`, 'Mocks', name, desc, rar, sh, (c) => c.totalMocks >= n);
  const fullMilestones = [
    [1, 'First Full Simulation', 'Complete and log 1 full-length mock', 'Common', 20],
    [5, 'Full-Simulation Regular', 'Complete 5 full-length mocks', 'Rare', 50],
    [10, 'Full-Simulation Veteran', 'Complete 10 full-length mocks', 'Epic', 90],
    [20, 'Endurance Specialist', 'Complete 20 full-length mocks', 'Legendary', 160],
    [35, 'Apex Simulator', 'Complete 35 full-length mocks', 'Mythic', 260]
  ];
  for (const [n, name, desc, rar, sh] of fullMilestones) add(`MCK_FULL_${n}`, 'Mocks', name, desc, rar, sh, (c) => c.fullMocks >= n);
  add('MCK_PROV_2', 'Mocks', 'Dual-Source Calibrator', 'Log mocks from 2 distinct providers', 'Rare', 35, (c) => c.providerCount >= 2);
  add('MCK_PROV_3', 'Mocks', 'Multi-Provider Analyst', 'Log mocks from 3+ distinct providers', 'Epic', 70, (c) => c.providerCount >= 3);
  add('MCK_AUTOPSY_1', 'Mocks', 'First Mock Autopsy', 'Complete a detailed mock autopsy', 'Common', 20, (c) => c.autopsies >= 1);
  add('MCK_AUTOPSY_10', 'Mocks', 'Forensic Examiner', 'Complete 10 mock autopsies', 'Epic', 80, (c) => c.autopsies >= 10);
  add('MCK_CONSISTENT', 'Mocks', 'Consistency Over Perfection', 'Keep score SD <= 5 across 4+ full mocks', 'Legendary', 150, (c) => c.fullMocks >= 4 && c.scoreSd <= 5);
  add('MCK_TIMED', 'Mocks', 'Time Ledger Keeper', 'Log section-wise timings across 5+ mocks', 'Rare', 40, (c) => c.timedMocks >= 5);

  const errMilestones = [
    [1, 'First Error Investigation', 'Classify your first mistake in the Error Vault', 'Common', 10],
    [10, 'Error Hunter', 'Classify 10 mistakes with taxonomy codes', 'Common', 20],
    [25, 'Pattern Seeker', 'Classify 25 mistakes in the Error Vault', 'Rare', 40],
    [50, 'Taxonomy Specialist', 'Classify 50 mistakes across sections', 'Epic', 75],
    [100, 'Error Vault Master', 'Classify 100 structured error entries', 'Legendary', 140],
    [200, 'Grand Archivist', 'Classify 200 structured error entries', 'Mythic', 240]
  ];
  for (const [n, name, desc, rar, sh] of errMilestones) add(`ERR_LOG_${n}`, 'Errors', name, desc, rar, sh, (c) => c.totalErrors >= n);
  const resMilestones = [
    [1, 'First Correction', 'Resolve 1 tracked error through evidence', 'Common', 20],
    [3, 'Error Breaker', 'Resolve 3 recurring tracked errors', 'Epic', 65],
    [10, 'Weakness Forger', 'Resolve 10 tracked errors', 'Epic', 95],
    [25, 'Zero-Leak Tactician', 'Resolve 25 tracked errors', 'Legendary', 180],
    [50, 'Flaw Annihilator', 'Resolve 50 tracked errors', 'Mythic', 300]
  ];
  for (const [n, name, desc, rar, sh] of resMilestones) add(`ERR_RES_${n}`, 'Errors', name, desc, rar, sh, (c) => c.resolvedErrors >= n);
  add('ERR_ROOT_5', 'Errors', 'Root Cause Detective', 'Tag specific root causes on 5+ mistakes', 'Common', 20, (c) => c.rootTaggedErrors >= 5);
  add('ERR_ROOT_25', 'Errors', 'Convergence Hunter', 'Tag specific root causes on 25+ mistakes', 'Rare', 50, (c) => c.rootTaggedErrors >= 25);
  add('ERR_ALL_SEC', 'Errors', 'Full-Spectrum Audit', 'Classify errors across all 5 CLAT sections', 'Rare', 40, (c) => c.errorSectionsCount >= 5);
  add('ERR_EN_CLEAN', 'Errors', 'English Diagnostic', 'Investigate 5+ English errors', 'Common', 20, (c) => (c.errorsBySec.english || 0) >= 5);
  add('ERR_LE_CLEAN', 'Errors', 'Legal Diagnostic', 'Investigate 5+ Legal Reasoning errors', 'Common', 20, (c) => (c.errorsBySec.legal || 0) >= 5);
  add('ERR_LR_CLEAN', 'Errors', 'Logical Diagnostic', 'Investigate 5+ Logical Reasoning errors', 'Common', 20, (c) => (c.errorsBySec.logical || 0) >= 5);
  add('ERR_QT_CLEAN', 'Errors', 'QT Diagnostic', 'Investigate 5+ Quantitative Techniques errors', 'Common', 20, (c) => (c.errorsBySec.qt || 0) >= 5);

  const volMilestones = [
    [100, 'First Century', 'Log 100 practice questions', 'Common', 15],
    [500, 'Five Hundred Strong', 'Log 500 practice questions', 'Common', 30],
    [1000, 'Thousand-Question Mark', 'Log 1,000 practice questions', 'Rare', 50],
    [2500, 'Volume Architect', 'Log 2,500 practice questions', 'Epic', 85],
    [5000, 'Five-Thousand Forge', 'Log 5,000 practice questions', 'Legendary', 150],
    [10000, 'Ten-Thousand Apex', 'Log 10,000 practice questions', 'Mythic', 280]
  ];
  for (const [n, name, desc, rar, sh] of volMilestones) add(`PRF_VOL_${n}`, 'Performance', name, desc, rar, sh, (c) => c.totalQuestions >= n);
  add('PRF_ACC_75', 'Performance', 'Accuracy Breakthrough', 'Sustain >= 75% accuracy across 3+ mocks', 'Rare', 50, (c) => c.totalMocks >= 3 && c.avgAccuracy >= 75);
  add('PRF_ACC_82', 'Performance', 'Precision Vanguard', 'Sustain >= 82% accuracy across 5+ mocks', 'Epic', 100, (c) => c.totalMocks >= 5 && c.avgAccuracy >= 82);
  add('PRF_ACC_88', 'Performance', 'Surgical Accuracy', 'Sustain >= 88% accuracy across 8+ mocks', 'Legendary', 200, (c) => c.totalMocks >= 8 && c.avgAccuracy >= 88);
  add('PRF_PB_85', 'Performance', 'Personal Best: 85+', 'Score 85+ net marks in a full mock', 'Rare', 45, (c) => c.bestFullScore >= 85);
  add('PRF_PB_95', 'Performance', 'Personal Best: 95+', 'Score 95+ net marks in a full mock', 'Epic', 85, (c) => c.bestFullScore >= 95);
  add('PRF_PB_100', 'Performance', 'Centurion', 'Break 100+ net marks in a full mock', 'Legendary', 150, (c) => c.bestFullScore >= 100);
  add('PRF_PB_105', 'Performance', 'Elite 105+ Threshold', 'Score 105+ net marks in a full mock', 'Legendary', 220, (c) => c.bestFullScore >= 105);
  add('PRF_PB_110', 'Performance', 'Apex 110+ Breakthrough', 'Score 110+ net marks in a full mock', 'Mythic', 350, (c) => c.bestFullScore >= 110);
  add('PRF_BAL_80', 'Performance', 'Balanced Performance', 'Achieve 80%+ section balance with 500+ questions', 'Rare', 45, (c) => c.totalQuestions >= 500 && c.balanceScore >= 80);
  add('PRF_QT_250', 'Performance', 'QT Relentless', 'Log 250+ Quantitative Techniques questions', 'Rare', 45, (c) => (c.sectionVolume.qt || 0) >= 250);
  add('PRF_QT_750', 'Performance', 'QT Mastery Builder', 'Log 750+ Quantitative Techniques questions', 'Epic', 95, (c) => (c.sectionVolume.qt || 0) >= 750);
  add('PRF_LR_500', 'Performance', 'Logical Fortress', 'Log 500+ Logical Reasoning questions', 'Rare', 45, (c) => (c.sectionVolume.logical || 0) >= 500);
  add('PRF_LE_500', 'Performance', 'Legal Counsel', 'Log 500+ Legal Reasoning questions', 'Rare', 45, (c) => (c.sectionVolume.legal || 0) >= 500);
  add('PRF_RECOVER', 'Performance', 'Section Recovery', 'Improve net score over your previous full mock', 'Common', 25, (c) => c.latestMockImproved);

  for (const r of REALMS) {
    add(
      `CMP_${r.realm_key.toUpperCase()}`,
      'Campaign',
      r.month_order === 8 ? 'The Complete Ascent' : `${r.title} Unlocked`,
      `Complete milestones for ${r.month_name}: ${r.location}`,
      r.month_order <= 2 ? 'Rare' : r.month_order <= 5 ? 'Epic' : r.month_order <= 7 ? 'Legendary' : 'Mythic',
      r.month_order * 35,
      r.check
    );
  }
  add('CMP_MASTERY_100', 'Campaign', 'Mastery Initiate', 'Earn 100 evidence-based Mastery Points', 'Rare', 40, (c) => c.masteryPoints >= 100);
  add('CMP_MASTERY_300', 'Campaign', 'Mastery Strategist', 'Earn 300 evidence-based Mastery Points', 'Epic', 90, (c) => c.masteryPoints >= 300);
  add('CMP_MASTERY_600', 'Campaign', 'Mastery Sovereign', 'Earn 600 evidence-based Mastery Points', 'Legendary', 180, (c) => c.masteryPoints >= 600);
  add('CMP_BOSS_3', 'Campaign', 'Guardian Slayer', 'Defeat 3+ Weekly Boss Encounters in one week', 'Epic', 85, (c) => c.bossesDefeatedCount >= 3);

  return list;
}

export const ACHIEVEMENT_CATALOG = buildAchievementCatalog();

export const REWARD_VAULT_CATALOG = [
  { code: 'AVATAR_INITIATE', name: 'Sanctuary Crest Avatar', type: 'Signature Avatar', room: 'achievements', rarity: 'Common', cost_shards: 0, unlock_hint: 'Default starter avatar', trophy_shape: 'octahedron', color: '#38bdf8' },
  { code: 'AVATAR_PATHFINDER', name: 'Cyber Compass Avatar', type: 'Signature Avatar', room: 'achievements', rarity: 'Common', cost_shards: 40, unlock_hint: 'Early exploration milestone', trophy_shape: 'icosahedron', color: '#06b6d4' },
  { code: 'EMBLEM_PULSE', name: '7-Day Rhythm Emblem', type: 'Animated Emblem', room: 'consistency', rarity: 'Rare', cost_shards: 60, unlock_hint: 'Weekly consistency milestone', trophy_shape: 'torus', color: '#3b82f6' },
  { code: 'TROPHY_FIRST_MOCK', name: 'First Simulation Obelisk', type: '3D Trophy', room: 'mocks', rarity: 'Common', cost_shards: 30, unlock_hint: 'Record your first mock', trophy_shape: 'cone', color: '#38bdf8' },
  { code: 'TROPHY_ERROR_CRYSTAL', name: 'Azure Error-Breaker Crystal', type: '3D Trophy', room: 'precision', rarity: 'Rare', cost_shards: 80, unlock_hint: 'Resolve recurring mistakes', trophy_shape: 'octahedron', color: '#0ea5e9' },
  { code: 'TROPHY_FORGE_ANVIL', name: 'Forge of Precision Core', type: '3D Trophy', room: 'precision', rarity: 'Epic', cost_shards: 140, unlock_hint: 'Unlock Crystal Forge realm', trophy_shape: 'dodecahedron', color: '#f97316' },
  { code: 'TROPHY_PB_MONUMENT', name: 'Golden Personal Best Monument', type: '3D Trophy', room: 'records', rarity: 'Legendary', cost_shards: 220, unlock_hint: 'Achieve 100+ full mock score', trophy_shape: 'torusKnot', color: '#eab308' },
  { code: 'TROPHY_APEX_ARTIFACT', name: 'The Apex Commemorative Artifact', type: '3D Trophy', room: 'campaign', rarity: 'Mythic', cost_shards: 400, unlock_hint: 'Complete the 8-Month Ascent', trophy_shape: 'torusKnot', color: '#facc15' },
  { code: 'THEME_CYBER_NAVY', name: 'Arix Command Navy', type: 'Command Center Theme', room: 'achievements', rarity: 'Common', cost_shards: 0, unlock_hint: 'Default theme', trophy_shape: 'box', color: '#0f172a' },
  { code: 'THEME_OBSERVATORY', name: 'Celestial Observatory Theme', type: 'Command Center Theme', room: 'campaign', rarity: 'Epic', cost_shards: 150, unlock_hint: 'Observatory visual aura', trophy_shape: 'sphere', color: '#8b5cf6' },
  { code: 'THEME_SUMMIT_GOLD', name: 'Golden Summit Theme', type: 'Command Center Theme', room: 'records', rarity: 'Legendary', cost_shards: 260, unlock_hint: 'Summit prestige palette', trophy_shape: 'icosahedron', color: '#f59e0b' },
  { code: 'TITLE_TACTICIAN', name: 'Title: Forensic Tactician', type: 'Legendary Title', room: 'precision', rarity: 'Rare', cost_shards: 75, unlock_hint: 'Master Error Vault analysis', trophy_shape: 'cylinder', color: '#6366f1' },
  { code: 'TITLE_UNBROKEN', name: 'Title: The Unshaken', type: 'Legendary Title', room: 'consistency', rarity: 'Epic', cost_shards: 160, unlock_hint: 'Long-term consistency', trophy_shape: 'cylinder', color: '#a855f7' },
  { code: 'TITLE_SOVEREIGN', name: 'Title: Apex Sovereign', type: 'Legendary Title', room: 'campaign', rarity: 'Mythic', cost_shards: 350, unlock_hint: 'Extraordinary mastery', trophy_shape: 'dodecahedron', color: '#facc15' },
  { code: 'EFFECT_AURA_CYAN', name: 'Quantum Core Aura', type: 'Energy Effect', room: 'mocks', rarity: 'Rare', cost_shards: 90, unlock_hint: 'Mastery milestone effect', trophy_shape: 'torus', color: '#22d3ee' },
  { code: 'EFFECT_SOLAR_CROWN', name: 'Solar Apex Halo', type: 'Energy Effect', room: 'campaign', rarity: 'Legendary', cost_shards: 240, unlock_hint: 'High-mastery halo effect', trophy_shape: 'torusKnot', color: '#fbbf24' }
];

export function evaluateGamificationState({
  profile,
  dailyLogs,
  sessions,
  mocks,
  errorLogs,
  weeklyReports = [],
  dimensions,
  consistency,
  claimedMissions = [],
  masteryRecords = [],
  refDate = new Date()
}) {
  const tz = profile?.timezone || 'Asia/Kolkata';
  const cutoff7 = getLocalIsoDateDaysAgo(6, tz, refDate);
  const weekKey = getLocalWeekKey(tz, refDate);
  const claimedSet = new Set(claimedMissions || []);
  const fullMocks = mocks.filter((m) => m.mock_type === 'full');
  const sortedFull = [...fullMocks].sort((a, b) => String(a.mock_date).localeCompare(String(b.mock_date)));
  const latestMockImproved =
    sortedFull.length >= 2 && Number(sortedFull[sortedFull.length - 1].net_score) > Number(sortedFull[sortedFull.length - 2].net_score);

  const sessionsPerDay = {};
  for (const s of sessions || []) sessionsPerDay[s.log_date] = (sessionsPerDay[s.log_date] || 0) + 1;
  const maxSessionsInADay = Math.max(0, ...Object.values(sessionsPerDay));

  const providers = new Set(mocks.map((m) => m.provider).filter(Boolean));
  const errorsBySec = {};
  const errSecs = new Set();
  for (const e of errorLogs) {
    errorsBySec[e.section] = (errorsBySec[e.section] || 0) + Number(e.occurrence_count || 1);
    errSecs.add(e.section);
  }

  const masteryPoints = computeMasteryPoints({ mocks, errorLogs, dimensions, consistency, masteryRecords });

  const ctx = {
    activeDays: consistency.total_active_days,
    streak: consistency.rhythm_streak_days,
    weeklyConsistency: consistency.weekly_consistency_pct,
    monthlyRhythm: consistency.monthly_rhythm_pct,
    comebackDetected: consistency.comeback_detected,
    maxSessionsInADay,
    totalMocks: mocks.length,
    fullMocks: fullMocks.length,
    providerCount: providers.size,
    autopsies: mocks.filter((m) => m.autopsy_completed).length,
    timedMocks: mocks.filter((m) => Number(m.time_taken_minutes || 0) > 0).length,
    scoreSd: dimensions.section_consistency_sd ?? 99,
    totalErrors: errorLogs.reduce((s, e) => s + Number(e.occurrence_count || 1), 0),
    resolvedErrors: errorLogs.filter((e) => e.status === 'Resolved').length,
    actedErrorsCount: errorLogs.filter((e) => e.error_date >= cutoff7 && ['Action Taken', 'Monitoring', 'Resolved'].includes(e.status)).length,
    recentErrors7d: errorLogs.filter((e) => e.error_date >= cutoff7).length,
    recentWeeklyReports7d: weeklyReports.filter((r) => String(r.created_at || '').slice(0, 10) >= cutoff7).length,
    rootTaggedErrors: errorLogs.filter((e) => e.root_cause && e.root_cause !== 'Not sure').length,
    errorSectionsCount: errSecs.size,
    errorsBySec,
    totalQuestions: dimensions.practice_volume,
    avgAccuracy: dimensions.attempt_accuracy,
    bestFullScore: fullMocks.length ? Math.max(...fullMocks.map((m) => Number(m.net_score || 0))) : 0,
    balanceScore: dimensions.practice_balance_score,
    sectionVolume: dimensions.section_volume,
    latestMockImproved,
    masteryPoints,
    recentMocks7d: mocks.filter((m) => m.mock_date >= cutoff7),
    bossesDefeatedCount: 0
  };

  const bosses = WEEKLY_BOSSES.map((b) => {
    const defeated = Boolean(b.check(ctx));
    const claimKey = `${weekKey}:${b.boss_key}`;
    const claimed = claimedSet.has(claimKey);
    return {
      boss_key: b.boss_key, mission_key: b.boss_key, claim_key: claimKey,
      name: b.name, domain: b.domain, requirement: b.requirement,
      reward_shards: b.reward_shards, reward_mastery: b.reward_mastery,
      defeated, claimed, claimable: defeated && !claimed
    };
  });
  ctx.bossesDefeatedCount = bosses.filter((b) => b.defeated).length;

  const weeklyQuests = WEEKLY_QUESTS.map((q) => {
    const completed = Boolean(q.check(ctx));
    const claimKey = `${weekKey}:${q.quest_key}`;
    const claimed = claimedSet.has(claimKey);
    return {
      quest_key: q.quest_key, mission_key: q.quest_key, claim_key: claimKey,
      title: q.title, description: q.description,
      rarity: q.rarity, reward_shards: q.reward_shards,
      completed, claimed, claimable: completed && !claimed
    };
  });

  const realms = REALMS.map((r) => ({
    realm_key: r.realm_key, month_order: r.month_order, month_name: r.month_name,
    location: r.location, represents: r.represents, title: r.title, subtitle: r.subtitle,
    visual_unlock: r.visual_unlock, accent: r.accent, deliverable: r.deliverable,
    milestone_rule: r.milestone_rule,
    unlocked: r.month_order === 1 ? true : Boolean(r.check(ctx)),
    milestone_completed: Boolean(r.check(ctx))
  }));

  const achievements = ACHIEVEMENT_CATALOG.map((a) => ({
    code: a.code, category: a.category, name: a.name, description: a.description,
    rarity: a.rarity, shards: a.shards, unlocked: Boolean(a.ruleFn(ctx))
  }));

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const completedRealmsCount = realms.filter((r) => r.milestone_completed).length;
  const levelInfo = computeLevelFromXp(profile?.xp || 0);
  const coreStage = computeCoreStage({ level: levelInfo.level, masteryPoints, completedRealms: completedRealmsCount });

  // Evolving Signature Trophy (evolves strictly from milestones & mastery, never raw XP)
  const signatureStage = Math.min(5, 1 + Math.floor(completedRealmsCount / 2) + (masteryPoints >= 200 ? 1 : 0));
  const signatureTrophy = {
    code: 'SIGNATURE_TROPHY',
    name: `Arix Signature Artifact — Tier ${signatureStage}`,
    type: 'Evolving Signature Trophy',
    rarity: signatureStage >= 5 ? 'Mythic' : signatureStage >= 4 ? 'Legendary' : signatureStage >= 3 ? 'Epic' : signatureStage >= 2 ? 'Rare' : 'Common',
    stage: signatureStage,
    trophy_shape: signatureStage >= 4 ? 'torusKnot' : signatureStage >= 3 ? 'dodecahedron' : signatureStage >= 2 ? 'icosahedron' : 'octahedron',
    color: coreStage.color,
    unlocked: true,
    unlock_hint: `Evolved from ${completedRealmsCount}/8 campaign milestones & ${masteryPoints} evidence mastery points.`
  };

  return {
    currencies: { xp: Number(profile?.xp || 0), arix_shards: Number(profile?.arix_shards || 0), mastery_points: masteryPoints },
    tracks: {
      player_level: { label: 'Player Level', value: `LVL ${levelInfo.level} · ${levelInfo.title}`, pct: levelInfo.progress_pct },
      skill_mastery: { label: 'Skill Mastery', value: `${masteryPoints} pts`, pct: Math.min(100, Math.round((masteryPoints / 600) * 100)) },
      campaign_progress: { label: 'Campaign Progress', value: `${completedRealmsCount} / 8 Realms`, pct: Math.round((completedRealmsCount / 8) * 100) }
    },
    level: levelInfo,
    core_stage: coreStage,
    signature_trophy: signatureTrophy,
    hall_rooms: HALL_ROOMS,
    rank_ladder: RANK_LADDER,
    realms,
    week_key: weekKey,
    weekly_quests: weeklyQuests,
    bosses,
    achievements,
    achievements_summary: { unlocked: unlockedCount, total: achievements.length },
    reward_catalog: REWARD_VAULT_CATALOG
  };
}
