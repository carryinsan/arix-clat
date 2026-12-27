// Single Consolidated Vercel Serverless Function for ArixCLAT V3 (1/12 Hobby Plan Limit)
import { CONFIG, SESSION_COOKIE_NAME, SESSION_PRESENCE_COOKIE, SESSION_MAX_AGE_SECONDS, hashPassword, verifyPassword, signUserToken, verifyUserToken, hashPin } from './_lib/config.js';
import { evaluateSessionIntegrity, evaluateErrorResolutionEvidence } from './_lib/integrity.js';
import { db as defaultDb } from './_lib/supabase.js';
import { redis as defaultRedis } from './_lib/redis.js';
import { runAnalystQuery as defaultRunAnalyst } from './_lib/groq.js';
import { getLocalIsoDate, getLocalIsoDateDaysAgo, getLocalMonthKey, getLocalWeekKey } from './_lib/time.js';
import {
  computeEvidenceConfidence,
  computeConsistency,
  computePerformanceDimensions,
  computeAdvancedDetectors,
  computePersonalPerformanceTwin,
  computeMockAutopsy,
  computeWeeklyDiscovery,
  computePersonalRecords,
  computeJourneyArchive,
  computeV8QuestionAnalytics
} from './_lib/analytics.js';
import {
  XP_ECONOMY,
  REWARD_VAULT_CATALOG,
  computeLevelFromXp,
  evaluateGamificationState
} from './_lib/gamification.js';
import { ERROR_TAXONOMY, ERROR_FAMILIES, ROOT_CAUSES, ERROR_STATUS_FLOW } from './_lib/taxonomy.js';
import { SKILL_TAXONOMY } from './_lib/skills.js';
import { sanitizeOpenRouterKeys, maskOpenRouterKeys, MAX_OPENROUTER_KEYS, OPENROUTER_MODEL } from './_lib/openrouter.js';
import { computeV9AdvancedAnalytics, buildAdaptiveDailyPlan } from './_lib/v9engine.js';
import { computeTier1Analytics } from './_lib/analytics_v10.js';
import { handleV9Routes } from './_lib/v9routes.js';
import { computeV11Bundle } from './_lib/v11engine.js';
import { loadV11Store, handleV11Routes } from './_lib/v11routes.js';
import {
  validateSessionInput,
  validateMockInput,
  validateErrorInput,
  validateQuestionItems,
  cleanText,
  clampInt,
  clampFloat
} from './_lib/validator.js';

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(payload));
}

async function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    if (Buffer.concat(chunks).length > 5 * 1024 * 1024) {
      throw new Error('Payload too large');
    }
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON payload');
  }
}

function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'local';
}


const USER_SCOPED_TABLES = new Set([
  'profile',
  'exam_blueprints',
  'daily_logs',
  'study_sessions',
  'question_logs',
  'section_performance',
  'mocks',
  'mock_results',
  'error_logs',
  'error_occurrences',
  'performance_metrics',
  'weekly_reports',
  'monthly_reports',
  'goals',
  'missions',
  'xp_transactions',
  'mastery_records',
  'rewards',
  'audit_records',
  'app_state_store',
  'user_skill_mastery',
  'revision_items',
  'revision_reviews',
  'preparation_plans',
  'preparation_tasks',
  'mock_import_jobs',
  'learning_events',
  'study_materials',
  'current_affairs_items',
  'ai_prep_runs',
  'practice_fingerprints',
  'analytics_interventions',
  'study_timer_sessions'
]);

const USER_SCOPED_UPSERT_TABLES = new Set([
  'exam_blueprints',
  'daily_logs',
  'section_performance',
  'missions',
  'rewards',
  'user_skill_mastery',
  'preparation_plans',
  'practice_fingerprints'
]);

function scopeAppStateQuery(query, userId) {
  const prefix = `${userId}::`;
  return String(query || '').replace(/state_key=eq\.([^&]+)/g, (_, val) => {
    const decoded = decodeURIComponent(val);
    const full = decoded.startsWith(prefix) ? decoded : `${prefix}${decoded}`;
    return `state_key=eq.${encodeURIComponent(full)}`;
  });
}

function stripAppStatePrefix(rows, userId) {
  const prefix = `${userId}::`;
  if (!Array.isArray(rows)) return rows;
  return rows.map((r) => {
    if (r && typeof r.state_key === 'string' && r.state_key.startsWith(prefix)) {
      return { ...r, state_key: r.state_key.slice(prefix.length) };
    }
    return r;
  });
}

function createUserScopedDb(rootDb, userId) {
  const uid = String(userId);
  const uidFilter = `user_id=eq.${encodeURIComponent(uid)}`;
  const prefix = `${uid}::`;

  function withUserFilter(table, query = '') {
    if (!USER_SCOPED_TABLES.has(table)) return query;
    const q = table === 'app_state_store' ? scopeAppStateQuery(query, uid) : String(query || '');
    return q ? `${uidFilter}&${q}` : uidFilter;
  }

  function withUserPayload(table, payload) {
    if (!USER_SCOPED_TABLES.has(table)) return payload;
    const tagRow = (row) => {
      if (!row || typeof row !== 'object') return row;
      const copy = { ...row, user_id: uid };
      if (table === 'app_state_store' && typeof copy.state_key === 'string' && !copy.state_key.startsWith(prefix)) {
        copy.state_key = `${prefix}${copy.state_key}`;
      }
      return copy;
    };
    return Array.isArray(payload) ? payload.map(tagRow) : tagRow(payload);
  }

  return {
    health: () => rootDb.health(),
    rpc: (fnName, params = {}) => (typeof rootDb.rpc === 'function' ? rootDb.rpc(fnName, params) : Promise.reject(new Error('RPC not available'))),
    select: async (table, query = '') => {
      const res = await rootDb.select(table, withUserFilter(table, query));
      return table === 'app_state_store' ? stripAppStatePrefix(res, uid) : res;
    },
    insert: async (table, payload, options) => {
      const res = await rootDb.insert(table, withUserPayload(table, payload), options);
      return table === 'app_state_store' ? stripAppStatePrefix(res, uid) : res;
    },
    upsert: async (table, payload, onConflict) => {
      let conflict = onConflict;
      if (USER_SCOPED_UPSERT_TABLES.has(table) && conflict && !String(conflict).startsWith('user_id,')) {
        conflict = `user_id,${conflict}`;
      }
      const res = await rootDb.upsert(table, withUserPayload(table, payload), conflict);
      return table === 'app_state_store' ? stripAppStatePrefix(res, uid) : res;
    },
    update: async (table, query, payload) => {
      const cleanPayload = payload && typeof payload === 'object' ? { ...payload } : payload;
      if (cleanPayload && typeof cleanPayload === 'object') delete cleanPayload.user_id;
      const res = await rootDb.update(table, withUserFilter(table, query), cleanPayload);
      return table === 'app_state_store' ? stripAppStatePrefix(res, uid) : res;
    },
    remove: async (table, query) => {
      return rootDb.remove(table, withUserFilter(table, query));
    }
  };
}

function createUserScopedRedis(rootRedis, userId) {
  const ns = `u:${userId}:`;
  return {
    health: () => rootRedis.health(),
    rateLimit: (key, limit, windowSec) => rootRedis.rateLimit(key, limit, windowSec),
    getJson: (key) => rootRedis.getJson(`${ns}${key}`),
    setJson: (key, value, ttlSec) => rootRedis.setJson(`${ns}${key}`, value, ttlSec),
    del: (key) => rootRedis.del(`${ns}${key}`),
    acquireLock: (key, ttlSec = 15) => rootRedis.acquireLock(`${ns}${key}`, ttlSec),
    releaseLock: (key, token) => rootRedis.releaseLock(`${ns}${key}`, token),
    invalidateAnalyticsCache: async () => {
      await Promise.all([
        rootRedis.del(`${ns}arix:cache:bootstrap`),
        rootRedis.del(`${ns}analytics:bootstrap`),
        rootRedis.del(`${ns}analytics:twin`),
        rootRedis.del(`${ns}analytics:weekly`)
      ]).catch(() => {});
    }
  };
}

function parseCookies(req) {
  const raw = req.headers?.cookie || '';
  const out = {};
  if (!raw) return out;
  for (const part of String(raw).split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function isHttpsRequest(req) {
  const proto = req.headers?.['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.includes('https')) return true;
  return Boolean(req.socket?.encrypted);
}

function setSlidingSessionCookies(req, res, token) {
  if (!res || typeof res.setHeader !== 'function') return;
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  const cookies = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax${secure}`,
    `${SESSION_PRESENCE_COOKIE}=1; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; SameSite=Lax${secure}`
  ];
  res.setHeader('Set-Cookie', cookies);
  res.setHeader('X-Arix-Refresh-Token', token);
  res.setHeader('Access-Control-Expose-Headers', 'X-Arix-Refresh-Token');
}

function clearSessionCookies(req, res) {
  if (!res || typeof res.setHeader !== 'function') return;
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`,
    `${SESSION_PRESENCE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
  ]);
}

function extractAuthToken(req) {
  const headerToken = req.headers?.['x-arix-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) return headerToken.trim();
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req);
  if (cookies[SESSION_COOKIE_NAME]) return cookies[SESSION_COOKIE_NAME];
  return '';
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function createHandler({ db: rootDb = defaultDb, redis: rootRedis = defaultRedis, runAnalystQuery = defaultRunAnalyst } = {}) {
  function createUserContext(userId, userEmail = '', defaultName = 'CLAT 2028 Aspirant') {
    const db = createUserScopedDb(rootDb, userId);
    const redis = createUserScopedRedis(rootRedis, userId);

  async function getPrimaryProfile() {
    const rows = await db.select('profile', 'order=created_at.asc&limit=1');
    if (rows.length) return rows[0];
    const created = await db.insert('profile', {
      aspirant_name: cleanText(defaultName || 'CLAT 2028 Aspirant', 100),
      target_exam: 'CLAT UG 2028',
      target_nlu: 'GNLU — B.Sc. LL.B. (All-India General)',
      target_score: 110,
      timezone: 'Asia/Kolkata',
      rest_days_per_week: 1,
      preferred_entry_mode: 'express',
      xp: 0,
      level: 1,
      arix_shards: 25,
      mastery_points: 0,
      active_theme: 'THEME_CYBER_NAVY',
      active_avatar: 'AVATAR_INITIATE',
      active_title: 'Initiate',
      metadata: { visual_mode: 'immersive' }
    });
    return Array.isArray(created) ? created[0] : created;
  }

  async function getActiveBlueprint() {
    const rows = await db.select('exam_blueprints', 'is_active=eq.true&order=updated_at.desc&limit=1');
    if (rows.length) return rows[0];
    const fallback = {
      blueprint_key: 'clat-standard-120',
      name: 'CLAT Standard Blueprint (Configurable for 2028)',
      total_questions: 120,
      duration_minutes: 120,
      positive_mark: 1.0,
      negative_mark: 0.25,
      is_active: true,
      sections: [
        { key: 'english', label: 'English Language', questions: 24, enabled: true },
        { key: 'legal', label: 'Legal Reasoning', questions: 32, enabled: true },
        { key: 'logical', label: 'Logical Reasoning', questions: 24, enabled: true },
        { key: 'qt', label: 'Quantitative Techniques', questions: 12, enabled: true },
        { key: 'gk', label: 'Current Affairs & GK', questions: 28, enabled: true }
      ]
    };
    const inserted = await db.upsert('exam_blueprints', fallback, 'blueprint_key');
    return Array.isArray(inserted) ? inserted[0] : fallback;
  }

  // Concurrency-locked, idempotent, timezone-aware XP & Shard ledger
  async function awardXpAndShards({
    profile,
    activityType,
    baseXp = 0,
    baseShards = 0,
    referenceId = null,
    note = '',
    uniquePerReference = false,
    bypassDailyShardCap = false
  }) {
    const tz = profile?.timezone || 'Asia/Kolkata';
    const today = getLocalIsoDate(tz);
    const lockKey = uniquePerReference && referenceId
      ? `tx:${activityType}:${referenceId}`
      : `profile:${profile.id}`;

    const lockToken = await redis.acquireLock(lockKey, 15);
    if (!lockToken) {
      return {
        xp_awarded: 0,
        shards_awarded: 0,
        duplicate_blocked: true,
        daily_cap_applied: false,
        leveled_up: false,
        old_level: computeLevelFromXp(profile.xp),
        new_level: computeLevelFromXp(profile.xp)
      };
    }

    try {
      // Idempotency guard: prevent double-crediting for the exact same referenceId + activityType
      if (uniquePerReference && referenceId) {
        const existingTx = await db.select(
          'xp_transactions',
          `activity_type=eq.${encodeURIComponent(activityType)}&reference_id=eq.${encodeURIComponent(String(referenceId))}&limit=1`
        );
        if (existingTx.length > 0) {
          return {
            xp_awarded: 0,
            shards_awarded: 0,
            duplicate_blocked: true,
            daily_cap_applied: false,
            leveled_up: false,
            old_level: computeLevelFromXp(profile.xp),
            new_level: computeLevelFromXp(profile.xp)
          };
        }
      }

      // Reload latest profile balance inside lock to prevent lost updates on concurrent requests
      const freshProfileRows = await db.select('profile', `id=eq.${profile.id}&limit=1`);
      const freshProfile = freshProfileRows[0] || profile;

      const todayTx = await db.select('xp_transactions', `tx_date=eq.${today}&select=xp_amount,shards_amount,activity_type`);
      const todayXpTotal = todayTx.reduce((s, t) => s + Number(t.xp_amount || 0), 0);
      const todayRepeatableShards = todayTx
        .filter((t) => !['achievement_unlock', 'weekly_quest', 'weekly_boss'].includes(t.activity_type))
        .reduce((s, t) => s + Number(t.shards_amount || 0), 0);

      const remainingXpCap = Math.max(0, CONFIG.limits.dailyXpCap - todayXpTotal);
      const grantedXp = Math.min(Math.max(0, baseXp), remainingXpCap);

      const remainingShardCap = Math.max(0, CONFIG.limits.dailyShardCap - todayRepeatableShards);
      const grantedShards = bypassDailyShardCap
        ? Math.max(0, baseShards)
        : Math.min(Math.max(0, baseShards), remainingShardCap);

      const capApplied = grantedXp < baseXp || grantedShards < baseShards;

      const oldLevel = computeLevelFromXp(freshProfile.xp);
      const newXp = Number(freshProfile.xp || 0) + grantedXp;
      const newShards = Number(freshProfile.arix_shards || 0) + grantedShards;
      const newLevel = computeLevelFromXp(newXp);

      if (grantedXp > 0 || grantedShards > 0) {
        const finalNote = capApplied ? `${note} (daily cap applied)` : note;
        let rpcHandled = false;
        try {
          const rpcRes = await db.rpc('arix_credit_ledger', {
            p_user_id: userId,
            p_tx_date: today,
            p_activity_type: activityType,
            p_xp_amount: grantedXp,
            p_shards_amount: grantedShards,
            p_mastery_points: 0,
            p_reference_id: referenceId ? String(referenceId) : null,
            p_note: finalNote
          });
          if (rpcRes && typeof rpcRes === 'object') {
            rpcHandled = true;
            if (rpcRes.duplicate) {
              return {
                xp_awarded: 0,
                shards_awarded: 0,
                duplicate_blocked: true,
                daily_cap_applied: false,
                leveled_up: false,
                old_level: oldLevel,
                new_level: oldLevel
              };
            }
            const updatedXp = Number(rpcRes.xp ?? newXp);
            const updatedShards = Number(rpcRes.arix_shards ?? newShards);
            const updatedLevel = computeLevelFromXp(updatedXp);
            if (updatedLevel.level !== freshProfile.level) {
              await db.update('profile', `id=eq.${freshProfile.id}`, {
                level: updatedLevel.level,
                updated_at: new Date().toISOString()
              }).catch(() => {});
            }
            profile.xp = updatedXp;
            profile.level = updatedLevel.level;
            profile.arix_shards = updatedShards;
          }
        } catch {
          // Fallback to transactional-safe direct writes if RPC not available (e.g., unit test mock)
        }
        if (!rpcHandled) {
          await db.insert('xp_transactions', {
            tx_date: today,
            activity_type: activityType,
            xp_amount: grantedXp,
            shards_amount: grantedShards,
            reference_id: referenceId ? String(referenceId) : null,
            note: finalNote
          });
          await db.update('profile', `id=eq.${freshProfile.id}`, {
            xp: newXp,
            level: newLevel.level,
            arix_shards: newShards,
            updated_at: new Date().toISOString()
          });
          profile.xp = newXp;
          profile.level = newLevel.level;
          profile.arix_shards = newShards;
        }
      }

      return {
        xp_awarded: grantedXp,
        shards_awarded: grantedShards,
        duplicate_blocked: false,
        daily_cap_applied: capApplied,
        leveled_up: newLevel.level > oldLevel.level,
        old_level: oldLevel,
        new_level: newLevel
      };
    } finally {
      await redis.releaseLock(lockKey, lockToken);
    }
  }

  async function recomputeDailyLog(logDate) {
    const sessions = await db.select('study_sessions', `log_date=eq.${logDate}&order=created_at.asc`);
    const merged = {};
    const mergedSets = {};
    const secPerf = {};
    let totalQ = 0;
    let totalSets = 0;
    let totalMin = 0;

    for (const s of sessions) {
      totalQ += Number(s.total_questions || 0);
      totalSets += Number(s.metadata?.sets_completed || 0);
      totalMin += Number(s.duration_minutes || 0);

      const sc = s.section_counts || {};
      const activeSecKeys = Object.entries(sc).filter(([, v]) => Number(v || 0) > 0);
      for (const [k, v] of Object.entries(sc)) {
        merged[k] = (merged[k] || 0) + Number(v || 0);
      }
      for (const [k, v] of Object.entries(s.metadata?.section_sets || {})) {
        mergedSets[k] = (mergedSets[k] || 0) + Number(v || 0);
      }

      // Compute section-wise daily accuracy rollups into public.section_performance
      const secAcc = s.metadata?.section_accuracy;
      if (secAcc && typeof secAcc === 'object') {
        for (const [k, acc] of Object.entries(secAcc)) {
          if (!secPerf[k]) secPerf[k] = { attempted: 0, correct: 0, wrong: 0, duration_minutes: 0 };
          secPerf[k].attempted += Number(acc.attempted || 0);
          secPerf[k].correct += Number(acc.correct || 0);
          secPerf[k].wrong += Number(acc.wrong || 0);
        }
      } else if (
        activeSecKeys.length === 1 &&
        s.correct_count !== null &&
        s.correct_count !== undefined &&
        s.wrong_count !== null &&
        s.wrong_count !== undefined
      ) {
        const onlyKey = activeSecKeys[0][0];
        if (!secPerf[onlyKey]) secPerf[onlyKey] = { attempted: 0, correct: 0, wrong: 0, duration_minutes: 0 };
        secPerf[onlyKey].attempted += Number(s.correct_count) + Number(s.wrong_count);
        secPerf[onlyKey].correct += Number(s.correct_count);
        secPerf[onlyKey].wrong += Number(s.wrong_count);
        secPerf[onlyKey].duration_minutes += Number(s.duration_minutes || 0);
      }
    }

    if (!sessions.length) {
      await db.remove('daily_logs', `log_date=eq.${logDate}`);
      await db.remove('section_performance', `period_date=eq.${logDate}`);
      return null;
    }

    const row = await db.upsert(
      'daily_logs',
      {
        log_date: logDate,
        section_counts: merged,
        total_questions: totalQ,
        duration_minutes: totalMin,
        session_count: sessions.length,
        metadata: { sets_completed: totalSets, section_sets: mergedSets },
        self_reported: true,
        updated_at: new Date().toISOString()
      },
      'log_date'
    );

    // Bug 5 Fix: Rebuild ALL section_performance rows for logDate (delete stale rows first!)
    try {
      await db.remove('section_performance', `period_date=eq.${logDate}`);
      for (const [secKey, vals] of Object.entries(secPerf)) {
        if (vals.attempted <= 0) continue;
        await db.upsert(
          'section_performance',
          {
            period_date: logDate,
            section_key: secKey,
            attempted: vals.attempted,
            correct: vals.correct,
            wrong: vals.wrong,
            accuracy: Number(((vals.correct / vals.attempted) * 100).toFixed(2)),
            duration_minutes: vals.duration_minutes
          },
          'period_date,section_key'
        );
      }
    } catch {
      // Non-blocking if section_performance constraint unavailable
    }

    return Array.isArray(row) ? row[0] : row;
  }

  async function logAudit(entityType, entityId, action, summary, diff = {}) {
    try {
      await db.insert('audit_records', {
        entity_type: entityType,
        entity_id: String(entityId || ''),
        action,
        summary: cleanText(summary, 300),
        diff
      });
    } catch {
      // Non-blocking audit write
    }
  }

  async function fetchAllRows(table, baseQuery = '', pageSize = 1000, maxRows = 10000) {
    const all = [];
    let offset = 0;
    let truncated = false;
    while (all.length < maxRows) {
      const lim = Math.min(pageSize, maxRows - all.length);
      const sep = baseQuery ? '&' : '';
      const q = `${baseQuery}${sep}limit=${lim}&offset=${offset}`;
      const page = await db.select(table, q).catch(() => []);
      if (!Array.isArray(page) || page.length === 0) break;
      all.push(...page);
      if (page.length < lim) break;
      offset += page.length;
      if (all.length >= maxRows) {
        truncated = true;
        break;
      }
    }
    return { rows: all, truncated };
  }

  async function buildFullState(useCache = true) {
    if (useCache) {
      const cached = await redis.getJson('arix:cache:bootstrap');
      if (cached) return cached;
    }

    const [
      profile,
      blueprint,
      dailyLogsRes,
      sessionsRes,
      sectionPerformanceRes,
      mocksRes,
      mockResultsRes,
      errorLogsRes,
      goals,
      unlockedRewards,
      weeklyReports,
      monthlyReports,
      auditRecords,
      claimedRows,
      masteryRecords,
      questionLogsRes,
      aiHistoryRows,
      tutorHistoryRows,
      revisionItemsRes,
      currentAffairsRes,
      studyMaterials,
      learningEvents,
      revisionReviewsRes,
      preparationTasksRes,
      errorOccurrencesRes,
      practiceFingerprintsRes,
      analyticsInterventions,
      studyTimerSessionsRes
    ] = await Promise.all([
      getPrimaryProfile(),
      getActiveBlueprint(),
      fetchAllRows('daily_logs', 'order=log_date.desc', 1000, 3000),
      fetchAllRows('study_sessions', 'order=created_at.desc', 1000, 5000),
      fetchAllRows('section_performance', 'order=period_date.desc', 1000, 5000),
      fetchAllRows('mocks', 'order=mock_date.desc,created_at.desc', 1000, 2000),
      fetchAllRows('mock_results', 'order=created_at.asc', 1000, 10000),
      fetchAllRows('error_logs', 'order=error_date.desc,created_at.desc', 1000, 5000),
      db.select('goals', 'order=created_at.desc&limit=100'),
      db.select('rewards', 'order=unlocked_at.desc&limit=200'),
      db.select('weekly_reports', 'order=created_at.desc&limit=40'),
      db.select('monthly_reports', 'order=created_at.desc&limit=24'),
      db.select('audit_records', 'order=created_at.desc&limit=80'),
      db.select('app_state_store', 'namespace=eq.weekly_claims&limit=200').catch(() => []),
      db.select('mastery_records', 'order=created_at.desc&limit=500').catch(() => []),
      fetchAllRows('question_logs', 'order=created_at.desc', 1000, 10000),
      db.select('app_state_store', 'namespace=eq.ai_analyst&state_key=eq.chat_history&limit=1').catch(() => []),
      db.select('app_state_store', 'namespace=eq.ai_tutor&state_key=eq.chat_history&limit=1').catch(() => []),
      fetchAllRows('revision_items', 'state=neq.withdrawn&order=due_date.asc', 1000, 3000),
      fetchAllRows('current_affairs_items', 'order=published_date.desc,created_at.desc', 500, 2000),
      db.select('study_materials', 'order=created_at.desc&limit=60').catch(() => []),
      db.select('learning_events', 'order=event_time.desc&limit=60').catch(() => []),
      fetchAllRows('revision_reviews', 'order=created_at.desc', 1000, 10000),
      fetchAllRows('preparation_tasks', 'order=due_date.desc,created_at.desc', 1000, 3000),
      fetchAllRows('error_occurrences', 'order=occurred_on.desc,created_at.desc', 1000, 10000),
      fetchAllRows('practice_fingerprints', 'order=created_at.desc', 1000, 3000),
      db.select('analytics_interventions', 'order=created_at.desc&limit=200').catch(() => []),
      fetchAllRows('study_timer_sessions', 'order=started_at.desc', 1000, 3000)
    ]);
    const datasetCoverage = {
      truncated: Boolean(
        dailyLogsRes.truncated || sessionsRes.truncated || mocksRes.truncated ||
        mockResultsRes.truncated || errorLogsRes.truncated || questionLogsRes.truncated ||
        revisionReviewsRes.truncated
      ),
      question_logs_truncated: Boolean(questionLogsRes.truncated),
      daily_logs_loaded: dailyLogsRes.rows.length,
      question_logs_loaded: questionLogsRes.rows.length,
      mocks_loaded: mocksRes.rows.length,
      error_logs_loaded: errorLogsRes.rows.length,
      revision_reviews_loaded: revisionReviewsRes.rows.length,

      sessions_loaded: sessionsRes.rows.length,

      tables: {

        daily_logs: { loaded: dailyLogsRes.rows.length, truncated: Boolean(dailyLogsRes.truncated) },

        study_sessions: { loaded: sessionsRes.rows.length, truncated: Boolean(sessionsRes.truncated) },

        mocks: { loaded: mocksRes.rows.length, truncated: Boolean(mocksRes.truncated) },

        mock_results: { loaded: mockResultsRes.rows.length, truncated: Boolean(mockResultsRes.truncated) },

        error_logs: { loaded: errorLogsRes.rows.length, truncated: Boolean(errorLogsRes.truncated) },

        question_logs: { loaded: questionLogsRes.rows.length, truncated: Boolean(questionLogsRes.truncated) },

        revision_items: { loaded: revisionItemsRes.rows.length, truncated: Boolean(revisionItemsRes.truncated) },

        revision_reviews: { loaded: revisionReviewsRes.rows.length, truncated: Boolean(revisionReviewsRes.truncated) },

        preparation_tasks: { loaded: preparationTasksRes.rows.length, truncated: Boolean(preparationTasksRes.truncated) },

        error_occurrences: { loaded: errorOccurrencesRes.rows.length, truncated: Boolean(errorOccurrencesRes.truncated) },

        study_timer_sessions: { loaded: studyTimerSessionsRes.rows.length, truncated: Boolean(studyTimerSessionsRes.truncated) }

      }

    };
    const dailyLogs = dailyLogsRes.rows;
    const sessions = sessionsRes.rows;
    const sectionPerformance = sectionPerformanceRes.rows;
    const mocks = mocksRes.rows;
    const mockResults = mockResultsRes.rows;
    const errorLogs = errorLogsRes.rows;
    const questionLogs = questionLogsRes.rows;
    const revisionItems = revisionItemsRes.rows;
    const currentAffairs = currentAffairsRes.rows;
    const revisionReviews = revisionReviewsRes.rows;
    const preparationTasks = preparationTasksRes.rows;
    const errorOccurrences = errorOccurrencesRes.rows;
    const practiceFingerprints = practiceFingerprintsRes.rows;
    const studyTimerSessions = studyTimerSessionsRes.rows;
    const aiHistory = Array.isArray(aiHistoryRows?.[0]?.data?.items) ? aiHistoryRows[0].data.items : [];
    const tutorHistory = Array.isArray(tutorHistoryRows?.[0]?.data?.items) ? tutorHistoryRows[0].data.items : [];

    const claimedMissions = (claimedRows || []).map((r) => r.state_key);
    const confidence = computeEvidenceConfidence({ dailyLogs, mocks, mockResults, errorLogs });
    const consistency = computeConsistency({ dailyLogs, profile });
    const dimensions = computePerformanceDimensions({
      dailyLogs,
      mocks,
      mockResults,
      errorLogs,
      blueprint,
      consistency,
      sectionPerformance
    });
    const detectors = computeAdvancedDetectors({
      dailyLogs,
      mocks,
      mockResults,
      errorLogs,
      dimensions,
      consistency,
      profile
    });
    const twin = computePersonalPerformanceTwin({
      dailyLogs,
      mocks,
      mockResults,
      errorLogs,
      dimensions,
      consistency,
      confidence
    });
    const weeklyDiscovery = computeWeeklyDiscovery({ mocks, mockResults, errorLogs, dimensions, consistency });
    const personalRecords = computePersonalRecords({ dailyLogs, mocks, errorLogs, dimensions, consistency });
    const journeyArchive = computeJourneyArchive({ dailyLogs, mocks, errorLogs, unlockedRewards });
    const gamification = evaluateGamificationState({
      profile,
      dailyLogs,
      sessions,
      mocks,
      errorLogs,
      weeklyReports,
      dimensions,
      consistency,
      claimedMissions,
      masteryRecords
    });

    // Persist newly unlocked achievements and credit their Arix Shards (idempotent, locked)
    try {
      const dbAch = await db.select('achievements', 'unlocked=eq.true&select=code');
      const alreadySaved = new Set(dbAch.map((a) => a.code));
      const newlyUnlocked = gamification.achievements.filter((a) => a.unlocked && !alreadySaved.has(a.code));
      if (newlyUnlocked.length > 0) {
        const nowIso = new Date().toISOString();
        let bonusShards = 0;
        for (const a of newlyUnlocked) {
          bonusShards += Number(a.shards || 0);
          await db.update('achievements', `code=eq.${encodeURIComponent(a.code)}`, {
            unlocked: true,
            unlocked_at: nowIso
          });
        }
        if (bonusShards > 0) {
          await awardXpAndShards({
            profile,
            activityType: 'achievement_unlock',
            baseXp: 0,
            baseShards: bonusShards,
            referenceId: newlyUnlocked.map((x) => x.code).sort().join(',').slice(0, 120),
            note: `Unlocked ${newlyUnlocked.length} achievement(s)`,
            uniquePerReference: true,
            bypassDailyShardCap: true
          });
          gamification.currencies.arix_shards = Number(profile.arix_shards || 0);
        }
        await db.update('profile', `id=eq.${profile.id}`, {
          mastery_points: gamification.currencies.mastery_points,
          updated_at: nowIso
        });
      }
    } catch {
      // Non-blocking if achievements table not yet seeded
    }

    const resultsByMock = {};
    for (const r of mockResults) {
      if (!resultsByMock[r.mock_id]) resultsByMock[r.mock_id] = [];
      resultsByMock[r.mock_id].push(r);
    }
    const mocksWithSections = mocks.map((m) => ({
      ...m,
      sections: resultsByMock[m.id] || []
    }));

    const safeProfile = { ...profile };
    const pinProtected = Boolean(safeProfile.pin_hash);
    safeProfile.account_email = userEmail || '';
    const rawMeta = safeProfile.metadata && typeof safeProfile.metadata === 'object' ? { ...safeProfile.metadata } : {};
    safeProfile.has_custom_groq_key = Boolean(rawMeta.custom_groq_key);
    safeProfile.openrouter_keys_status = maskOpenRouterKeys(rawMeta.openrouter_keys || []);
    safeProfile.openrouter_key_count = safeProfile.openrouter_keys_status.length;
    safeProfile.openrouter_model = OPENROUTER_MODEL;
    safeProfile.daily_study_minutes = Number(rawMeta.daily_study_minutes || 60);
    safeProfile.rest_days = Array.isArray(rawMeta.rest_days) ? rawMeta.rest_days : ['Sunday'];
    delete rawMeta.custom_groq_key;
    delete rawMeta.openrouter_keys;
    safeProfile.metadata = rawMeta;

    const localTodayIso = getLocalIsoDate(safeProfile.timezone || 'Asia/Kolkata');
    const v9Analytics = computeV9AdvancedAnalytics({
      questionLogs,
      mocks: mocksWithSections,
      errorLogs,
      revisionItems,
      blueprint,
      todayIso: localTodayIso
    });
    const todayPlan = buildAdaptiveDailyPlan({
      todayIso: localTodayIso,
      availableMinutes: safeProfile.daily_study_minutes,
      restDays: safeProfile.rest_days,
      skillMap: v9Analytics.skill_map,
      revisionItems,
      currentAffairs,
      errorLogs,
      mocks: mocksWithSections,
      dailyLogs
    });
    delete safeProfile.pin_hash;
    safeProfile.pin_protected = pinProtected;
    safeProfile.visual_mode =
      safeProfile.metadata?.visual_mode ||
      (safeProfile.reduced_motion ? 'reduced_motion' : safeProfile.low_power_mode ? 'standard' : 'immersive');

    const v11Store = await loadV11Store(db);
    const v11TodayIso = getLocalIsoDate(safeProfile.timezone || 'Asia/Kolkata');
    const v11Bundle = computeV11Bundle({
      todayIso: v11TodayIso,
      profile: safeProfile,
      sessions,
      timerSessions: studyTimerSessions,
      dailyLogs,
      mocks: mocksWithSections,
      mockResults,
      questionLogs,
      errorLogs,
      revisionItems,
      currentAffairs,
      planTasks: preparationTasks,
      v11Store
    });

    const state = {
      server_time: new Date().toISOString(),
      local_today: getLocalIsoDate(safeProfile.timezone || 'Asia/Kolkata'),
      profile: safeProfile,
      blueprint,
      daily_logs: dailyLogs,
      sessions,
      question_logs: questionLogs.slice(0, 500),
      section_performance: sectionPerformance,
      mocks: mocksWithSections,
      error_logs: errorLogs,
      goals,
      unlocked_rewards: unlockedRewards,
      weekly_reports: weeklyReports,
      monthly_reports: monthlyReports,
      ai_history: aiHistory,
      tutor_history: tutorHistory,
      revision_items: revisionItems,
      current_affairs: currentAffairs,
      study_materials: studyMaterials,
      learning_events: learningEvents,
      today_plan: todayPlan,
      skill_taxonomy: SKILL_TAXONOMY,
      v11: v11Bundle,
      audit_records: auditRecords,
      analytics: {
        confidence,
        consistency,
        dimensions,
        detectors,
        twin,
        weekly_discovery: weeklyDiscovery,
        personal_records: personalRecords,
        journey_archive: journeyArchive,
        question_analytics: computeV8QuestionAnalytics({ questionLogs, sessions, mocks, errorLogs, dailyLogs, blueprint }),
        v9: v9Analytics,
        tier1: computeTier1Analytics({
          profile: safeProfile,
          blueprint,
          dailyLogs,
          sessions,
          mocks: mocksWithSections,
          mockResults,
          errorLogs,
          errorOccurrences,
          unlockedRewards,
          datasetCoverage,
          questionLogs,
          revisionItems,
          revisionReviews,
          preparationTasks,
          currentAffairs,
          practiceFingerprints,
          timerSessions: studyTimerSessions,
          interventions: analyticsInterventions,
          baseDetectors: detectors,
          twin,
          weeklyDiscovery,
          personalRecords,
          journeyArchive,
          consistency,
          dimensions,
          confidence,
          v9Analytics,
          todayIso: localTodayIso
        })
      },
      gamification,
      taxonomy: {
        families: ERROR_FAMILIES,
        codes: ERROR_TAXONOMY,
        root_causes: ROOT_CAUSES,
        status_flow: ERROR_STATUS_FLOW
      }
    };

    await redis.setJson('arix:cache:bootstrap', state, 45);
    return state;
  }

    return {
      db,
      redis,
      getPrimaryProfile,
      getActiveBlueprint,
      awardXpAndShards,
      recomputeDailyLog,
      logAudit,
      buildFullState
    };
  }

  return async function handler(req, res) {
    try {
      const urlObj = new URL(req.url || '/', `http://${req.headers?.host || 'localhost'}`);
      let pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
      const rewritePath = urlObj.searchParams.get('__arix_path') || req.query?.__arix_path || '';
      if (rewritePath) {
        const cleanSeg = (Array.isArray(rewritePath) ? rewritePath.join('/') : String(rewritePath)).replace(/^\/+|\/+$/g, '');
        pathname = cleanSeg ? `/api/${cleanSeg}` : '/api';
      } else if (pathname === '/api/index' || pathname === '/api/index.js' || (!pathname.startsWith('/api/') && pathname !== '/api')) {
        const qp = req.query?.path ?? urlObj.searchParams.getAll('path');
        const seg = Array.isArray(qp) ? qp.filter(Boolean).join('/') : typeof qp === 'string' ? qp : '';
        if (seg) pathname = `/api/${seg.replace(/^\/+|\/+$/g, '')}`;
      }
      const method = (req.method || 'GET').toUpperCase();
      const requestDeadlineMs = Date.now() + 95000;
      const ip = getClientIp(req);

      // Public health check (zero secrets exposed)
      if (pathname === '/api/health' && method === 'GET') {
        const [supa, red] = await Promise.all([rootDb.health(), rootRedis.health()]);
        return sendJson(res, 200, {
          ok: supa.ok,
          service: 'ArixCLAT Personal Performance Intelligence V7',
          auth_mode: 'multi_user_email_password',
          supabase: supa.ok ? 'connected' : 'error',
          schema_initialized: supa.initialized,
          redis: red.ok ? 'connected' : 'fallback-in-memory',
          groq_slots: CONFIG.groq.keys.length,
          server_time: new Date().toISOString()
        });
      }

      // Multi-User Email + Password Sign Up (Instant, zero email verification required)
      if (pathname === '/api/auth/signup' && method === 'POST') {
        const authRl = await rootRedis.rateLimit(`${ip}:auth`, CONFIG.limits.authRateLimitPerMinute, 60);
        if (!authRl.allowed) {
          return sendJson(res, 429, { error: 'Too many authentication attempts. Please wait 60 seconds.' });
        }
        const body = await parseBody(req);
        const email = cleanText(body.email, 160).toLowerCase();
        const password = String(body.password || '');
        const aspirantName = cleanText(body.aspirant_name || body.name || 'CLAT 2028 Aspirant', 100) || 'CLAT 2028 Aspirant';

        if (!isValidEmail(email)) {
          return sendJson(res, 400, { error: 'Please enter a valid email address.' });
        }
        if (password.length < 6 || password.length > 128) {
          return sendJson(res, 400, { error: 'Password must be between 6 and 128 characters.' });
        }

        const existing = await rootDb.select('users', `email=eq.${encodeURIComponent(email)}&limit=1`);
        if (existing.length > 0) {
          return sendJson(res, 409, { error: 'An account with this email already exists. Please sign in.' });
        }

        const created = await rootDb.insert('users', {
          email,
          password_hash: hashPassword(password),
          aspirant_name: aspirantName
        });
        const user = Array.isArray(created) ? created[0] : created;
        const userCtx = createUserContext(user.id, user.email, aspirantName);
        await userCtx.getPrimaryProfile();
        await userCtx.getActiveBlueprint();

        const newToken = signUserToken(user.id, user.email);
        setSlidingSessionCookies(req, res, newToken);
        return sendJson(res, 201, {
          authorized: true,
          token: newToken,
          expires_in_days: 10,
          user: { id: user.id, email: user.email, aspirant_name: user.aspirant_name }
        });
      }

      // Multi-User Email + Password Sign In
      if (pathname === '/api/auth/login' && method === 'POST') {
        const authRl = await rootRedis.rateLimit(`${ip}:auth`, CONFIG.limits.authRateLimitPerMinute, 60);
        if (!authRl.allowed) {
          return sendJson(res, 429, { error: 'Too many login attempts. Please wait 60 seconds.' });
        }
        const body = await parseBody(req);
        const email = cleanText(body.email, 160).toLowerCase();
        const password = String(body.password || '');

        if (!isValidEmail(email) || !password) {
          return sendJson(res, 400, { error: 'Enter both your email and password.' });
        }

        const rows = await rootDb.select('users', `email=eq.${encodeURIComponent(email)}&limit=1`);
        const user = rows[0];
        if (!user || !verifyPassword(password, user.password_hash)) {
          return sendJson(res, 401, { error: 'Invalid email or password.' });
        }

        const newToken = signUserToken(user.id, user.email);
        setSlidingSessionCookies(req, res, newToken);
        return sendJson(res, 200, {
          authorized: true,
          token: newToken,
          expires_in_days: 10,
          user: { id: user.id, email: user.email, aspirant_name: user.aspirant_name }
        });
      }

      // Sign out & clear sliding 10-day session cookies immediately
      if (pathname === '/api/auth/logout' && method === 'POST') {
        clearSessionCookies(req, res);
        return sendJson(res, 200, { logged_out: true });
      }

      // Authenticate bearer/header/cookie session token for all protected routes
      const rawToken = extractAuthToken(req);
      const tokenData = verifyUserToken(rawToken);
      if (!tokenData) {
        return sendJson(res, 401, {
          error: 'Please sign in to access your ArixCLAT workspace.',
          auth_required: true
        });
      }

      const userRows = await rootDb.select('users', `id=eq.${encodeURIComponent(tokenData.userId)}&limit=1`);
      const currentUser = userRows[0];
      if (!currentUser) {
        return sendJson(res, 401, {
          error: 'Session expired. Please sign in again.',
          auth_required: true
        });
      }

      // Sliding 10-day inactivity renewal: every authenticated return extends session by another 10 days
      const refreshedToken = signUserToken(currentUser.id, currentUser.email);
      setSlidingSessionCookies(req, res, refreshedToken);

      if (pathname === '/api/auth/me' && method === 'GET') {
        return sendJson(res, 200, {
          authorized: true,
          token: refreshedToken,
          expires_in_days: 10,
          user: { id: currentUser.id, email: currentUser.email, aspirant_name: currentUser.aspirant_name }
        });
      }

      // Strictly isolate every DB query, Redis cache key, and lock to currentUser.id!
      const {
        db,
        redis,
        getPrimaryProfile,
        getActiveBlueprint,
        awardXpAndShards,
        recomputeDailyLog,
        logAudit,
        buildFullState
      } = createUserContext(currentUser.id, currentUser.email, currentUser.aspirant_name);

      const primaryProfile = await getPrimaryProfile();
      const auth = { authorized: true, userId: currentUser.id, email: currentUser.email, profile: primaryProfile };
      const tz = auth.profile?.timezone || 'Asia/Kolkata';

      // Rate limit writes & AI calls (with in-memory fallback when Redis is unavailable)
      if (method !== 'GET') {
        const limit = pathname.startsWith('/api/ai')
          ? CONFIG.limits.aiRateLimitPerMinute
          : CONFIG.limits.writeRateLimitPerMinute;
        const rl = await redis.rateLimit(`${ip}:${pathname.startsWith('/api/ai') ? 'ai' : 'write'}`, limit, 60);
        if (!rl.allowed) {
          return sendJson(res, 429, { error: 'Rate limit exceeded. Please wait a moment.' });
        }
      }

      // 1. BOOTSTRAP
      if (pathname === '/api/bootstrap' && method === 'GET') {
        const bypassCache = urlObj.searchParams.get('fresh') === '1';
        const state = await buildFullState(!bypassCache);
        return sendJson(res, 200, state);
      }

      // 1B. TIER-1 ADVANCED ANALYTICS INVESTIGATION, INTERVENTIONS & STUDY TIMER
      if (pathname === '/api/analytics/investigate' && method === 'POST') {
        const body = await parseBody(req);
        const [
          profile,
          blueprint,
          dailyLogsRes,
          sessionsRes,
          mocksRes,
          mockResultsRes,
          errorLogsRes,
          errorOccurrencesRes,
          unlockedRewards,
          questionLogsRes,
          revisionItemsRes,
          revisionReviewsRes,
          preparationTasksRes,
          currentAffairsRes,
          practiceFingerprintsRes,
          analyticsInterventions,
          studyTimerSessionsRes
        ] = await Promise.all([
          getPrimaryProfile(),
          getActiveBlueprint(),
          fetchAllRows('daily_logs', 'order=log_date.desc', 1000, 3000),
          fetchAllRows('study_sessions', 'order=created_at.desc', 1000, 5000),
          fetchAllRows('mocks', 'order=mock_date.desc,created_at.desc', 1000, 2000),
          fetchAllRows('mock_results', 'order=created_at.asc', 1000, 10000),
          fetchAllRows('error_logs', 'order=error_date.desc,created_at.desc', 1000, 5000),
          fetchAllRows('error_occurrences', 'order=occurred_on.desc,created_at.desc', 1000, 10000),
          db.select('rewards', 'order=unlocked_at.desc&limit=200').catch(() => []),
          fetchAllRows('question_logs', 'order=created_at.desc', 1000, 10000),
          fetchAllRows('revision_items', 'state=neq.withdrawn&order=due_date.asc', 1000, 3000),
          fetchAllRows('revision_reviews', 'order=created_at.desc', 1000, 10000),
          fetchAllRows('preparation_tasks', 'order=due_date.desc,created_at.desc', 1000, 3000),
          fetchAllRows('current_affairs_items', 'order=published_date.desc,created_at.desc', 500, 2000),
          fetchAllRows('practice_fingerprints', 'order=created_at.desc', 1000, 3000),
          db.select('analytics_interventions', 'order=created_at.desc&limit=200').catch(() => []),
          fetchAllRows('study_timer_sessions', 'order=started_at.desc', 1000, 3000)
        ]);
        const datasetCoverage = {
          truncated: Boolean(
            dailyLogsRes.truncated || sessionsRes.truncated || mocksRes.truncated ||
            mockResultsRes.truncated || errorLogsRes.truncated || questionLogsRes.truncated ||
            revisionReviewsRes.truncated
          ),
          question_logs_truncated: Boolean(questionLogsRes.truncated),
      daily_logs_loaded: dailyLogsRes.rows.length,
      question_logs_loaded: questionLogsRes.rows.length,
          mocks_loaded: mocksRes.rows.length,
          error_logs_loaded: errorLogsRes.rows.length,
          revision_reviews_loaded: revisionReviewsRes.rows.length,

          sessions_loaded: sessionsRes.rows.length,

          tables: {

            daily_logs: { loaded: dailyLogsRes.rows.length, truncated: Boolean(dailyLogsRes.truncated) },

            study_sessions: { loaded: sessionsRes.rows.length, truncated: Boolean(sessionsRes.truncated) },

            mocks: { loaded: mocksRes.rows.length, truncated: Boolean(mocksRes.truncated) },

            mock_results: { loaded: mockResultsRes.rows.length, truncated: Boolean(mockResultsRes.truncated) },

            error_logs: { loaded: errorLogsRes.rows.length, truncated: Boolean(errorLogsRes.truncated) },

            question_logs: { loaded: questionLogsRes.rows.length, truncated: Boolean(questionLogsRes.truncated) },

            revision_items: { loaded: revisionItemsRes.rows.length, truncated: Boolean(revisionItemsRes.truncated) },

            revision_reviews: { loaded: revisionReviewsRes.rows.length, truncated: Boolean(revisionReviewsRes.truncated) },

            preparation_tasks: { loaded: preparationTasksRes.rows.length, truncated: Boolean(preparationTasksRes.truncated) },

            error_occurrences: { loaded: errorOccurrencesRes.rows.length, truncated: Boolean(errorOccurrencesRes.truncated) },

            study_timer_sessions: { loaded: studyTimerSessionsRes.rows.length, truncated: Boolean(studyTimerSessionsRes.truncated) }

          }

        };
        const mockResultsByMock = new Map();
        for (const r of mockResultsRes.rows) {
          if (!mockResultsByMock.has(r.mock_id)) mockResultsByMock.set(r.mock_id, []);
          mockResultsByMock.get(r.mock_id).push(r);
        }
        const mocksWithSections = mocksRes.rows.map((m) => ({
          ...m,
          sections: mockResultsByMock.get(m.id) || []
        }));
        const tier1 = computeTier1Analytics({
          profile,
          blueprint,
          dailyLogs: dailyLogsRes.rows,
          sessions: sessionsRes.rows,
          mocks: mocksWithSections,
          mockResults: mockResultsRes.rows,
          errorLogs: errorLogsRes.rows,
          errorOccurrences: errorOccurrencesRes.rows,
          unlockedRewards,
          datasetCoverage,
          questionLogs: questionLogsRes.rows,
          revisionItems: revisionItemsRes.rows,
          revisionReviews: revisionReviewsRes.rows,
          preparationTasks: preparationTasksRes.rows,
          currentAffairs: currentAffairsRes.rows,
          practiceFingerprints: practiceFingerprintsRes.rows,
          timerSessions: studyTimerSessionsRes.rows,
          interventions: analyticsInterventions,
          todayIso: getLocalIsoDate(profile?.timezone || 'Asia/Kolkata'),
          filters: body?.filters || body || {}
        });
        return sendJson(res, 200, { tier1 });
      }

      if (pathname === '/api/analytics/interventions' && method === 'GET') {
        const rows = await db.select('analytics_interventions', 'order=created_at.desc&limit=100').catch(() => []);
        return sendJson(res, 200, { interventions: rows });
      }

      if (pathname === '/api/analytics/interventions' && method === 'POST') {
        const body = await parseBody(req);
        const title = cleanText(body.title, 160);
        if (!title) return sendJson(res, 400, { error: 'Intervention title is required.' });
        const inserted = await db.insert('analytics_interventions', {
          title,
          hypothesis: cleanText(body.hypothesis || '', 400),
          target_type: cleanText(body.target_type || 'skill', 40),
          target_key: cleanText(body.target_key || '', 80),
          action_plan: cleanText(body.action_plan || '', 500),
          baseline_metric: body.baseline_metric !== undefined && body.baseline_metric !== null && body.baseline_metric !== '' ? Number(body.baseline_metric) : null,
          baseline_sample_size: clampInt(body.baseline_sample_size ?? 0, 0, 100000),
          target_metric: body.target_metric !== undefined && body.target_metric !== null && body.target_metric !== '' ? Number(body.target_metric) : null,
          start_date: body.start_date || getLocalIsoDate(tz),
          review_date: body.review_date || null,
          status: 'active',
          outcome_notes: cleanText(body.outcome_notes || '', 500)
        });
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 201, { intervention: Array.isArray(inserted) ? inserted[0] : inserted });
      }

      const ivMatch = pathname.match(/^\/api\/analytics\/interventions\/([0-9a-fA-F-]+)$/);
      if (ivMatch && method === 'PATCH') {
        const body = await parseBody(req);
        const patch = { updated_at: new Date().toISOString() };
        if (['active', 'completed', 'inconclusive', 'abandoned'].includes(body.status)) patch.status = body.status;
        if (body.outcome_notes !== undefined) patch.outcome_notes = cleanText(body.outcome_notes, 500);
        if (body.current_metric !== undefined && body.current_metric !== null && body.current_metric !== '') patch.current_metric = Number(body.current_metric);
        if (body.current_sample_size !== undefined) patch.current_sample_size = clampInt(body.current_sample_size, 0, 100000);
        const updated = await db.update('analytics_interventions', `id=eq.${ivMatch[1]}`, patch);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { intervention: Array.isArray(updated) ? updated[0] : updated });
      }
      if (ivMatch && method === 'DELETE') {
        await db.remove('analytics_interventions', `id=eq.${ivMatch[1]}`);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { deleted: true });
      }

      if (pathname === '/api/analytics/timer-sessions' && method === 'POST') {
        const body = await parseBody(req);
        const durSec = clampInt(body.duration_seconds ?? 0, 1, 43200);
        const startedIso = body.started_at || new Date(Date.now() - durSec * 1000).toISOString();
        const endedIso = body.ended_at || new Date().toISOString();
        const hr = (new Date(startedIso).getUTCHours() + 5 + (new Date(startedIso).getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24;
        const bucket = hr >= 5 && hr <= 11 ? 'morning' : hr >= 12 && hr <= 16 ? 'afternoon' : hr >= 17 && hr <= 21 ? 'evening' : 'night';
        const inserted = await db.insert('study_timer_sessions', {
          session_date: body.session_date || getLocalIsoDate(tz),
          section: cleanText(body.section || 'general', 40),
          skill_key: body.skill_key ? cleanText(body.skill_key, 60) : null,
          activity_type: cleanText(body.activity_type || 'practice', 40),
          started_at: startedIso,
          ended_at: endedIso,
          duration_seconds: durSec,
          time_of_day_bucket: ['morning', 'afternoon', 'evening', 'night'].includes(body.time_of_day_bucket) ? body.time_of_day_bucket : bucket,
          notes: cleanText(body.notes || '', 300)
        });
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 201, { timer_session: Array.isArray(inserted) ? inserted[0] : inserted });
      }

      // 2. DAILY PULSE SESSIONS + UNIFIED SMART QUESTION & ERROR LOGGING (V8)
      if (pathname === '/api/sessions' && method === 'POST') {
        const body = await parseBody(req);
        const bp = await getActiveBlueprint();
        const allowedSecs = (bp.sections || []).map((s) => s.key);

        let validatedQuestions = [];
        if (Array.isArray(body.questions) && body.questions.length > 0) {
          const qCheck = validateQuestionItems(body.questions, tz, allowedSecs);
          if (!qCheck.valid) return sendJson(res, 400, { error: qCheck.errors.join(' ') });
          validatedQuestions = qCheck.items;
          body.section_counts = qCheck.sectionCounts;
          body.section_accuracy = qCheck.sectionAccuracy;
          body.count_unit = 'questions';
        }

        const check = validateSessionInput(body, tz, allowedSecs);
        if (!check.valid) return sendJson(res, 400, { error: check.errors.join(' ') });
        const d = check.data;

        const [recentSameDay, allDaily] = await Promise.all([
          db.select('study_sessions', `log_date=eq.${d.log_date}&order=created_at.desc&limit=15`),
          db.select('daily_logs', 'select=total_questions&limit=90')
        ]);
        const integrity = evaluateSessionIntegrity({
          incoming: d,
          recentSessionsSameDay: recentSameDay,
          allDailyLogs: allDaily,
          tz
        });
        if (!integrity.ok) {
          return sendJson(res, integrity.status, {
            warning: integrity.warning,
            code: integrity.code,
            error: integrity.message
          });
        }

        const { force_duplicate, confirm_duplicate, ...insertPayload } = d;
        const inserted = await db.insert('study_sessions', insertPayload);
        const sessionRow = Array.isArray(inserted) ? inserted[0] : inserted;
        const dailyRow = await recomputeDailyLog(d.log_date);
        if (integrity.duplicateOverrideUsed || confirm_duplicate || force_duplicate) {
          await logAudit(
            'study_session',
            sessionRow?.id,
            'confirm_duplicate',
            `User confirmed duplicate session override (${d.total_questions} Qs, ${d.session_label}) on ${d.log_date}`
          );
        }

        const xpRes = await awardXpAndShards({
          profile: auth.profile,
          activityType: integrity.activityType,
          baseXp: integrity.xpAward,
          baseShards: integrity.shardsAward,
          referenceId: sessionRow?.id,
          note:
            d.count_unit === 'sets_completed'
              ? `Logged ${d.metadata?.sets_completed || 0} sets (${d.session_label})`
              : `Logged ${d.total_questions} Qs (${d.session_label})`
        });

        let questionsLogged = 0;
        let errorsAutoLogged = 0;
        if (validatedQuestions.length > 0 && sessionRow?.id) {
          for (const q of validatedQuestions) {
            const qInserted = await db.insert('question_logs', {
              session_id: sessionRow.id,
              logged_date: d.log_date,
              section: q.section,
              source_name: q.source_name || d.session_label || 'Practice Set',
              question_number: q.question_number,
              outcome: q.outcome,
              time_seconds: q.time_seconds,
              primary_error_code: q.primary_error_code,
              secondary_error_code: q.secondary_error_code,
              root_cause: q.root_cause,
              ...(q.skill_key ? { skill_key: q.skill_key } : {}),
              ...(q.topic_key ? { topic_key: q.topic_key } : {}),
              ...(q.difficulty_level ? { difficulty_level: q.difficulty_level } : {}),
              ...(q.confidence_level ? { confidence_level: q.confidence_level } : {}),
              ...(q.passage_ref ? { passage_ref: q.passage_ref } : {}),
              ...(q.selected_option ? { selected_option: q.selected_option } : {}),
              ...(q.correct_option ? { correct_option: q.correct_option } : {}),
              ...(q.answer_key_status ? { answer_key_status: q.answer_key_status } : {}),
              notes: q.notes
            });
            const qRow = Array.isArray(qInserted) ? qInserted[0] : qInserted;
            questionsLogged++;

            if (q.outcome === 'wrong' && q.primary_error_code) {
              const errInserted = await db.insert('error_logs', {
                error_date: d.log_date,
                section: q.section,
                question_ref: `Q${q.question_number}`,
                outcome: 'Wrong',
                primary_error_code: q.primary_error_code,
                secondary_error_code: q.secondary_error_code || null,
                root_cause: q.root_cause || 'Not sure',
                occurrence_count: 1,
                status: 'New',
                notes: q.notes || `Q${q.question_number} · ${q.source_name || d.session_label}`,
                session_id: sessionRow.id,
                question_log_id: qRow?.id || null,
                question_number: q.question_number,
                source_name: q.source_name || d.session_label || 'Practice Set'
              });
              const errRow = Array.isArray(errInserted) ? errInserted[0] : errInserted;
              if (errRow?.id && qRow?.id) {
                await db.update('question_logs', `id=eq.${qRow.id}`, { error_log_id: errRow.id }).catch(() => {});
                await db.insert('error_occurrences', {
                  error_log_id: errRow.id,
                  occurred_on: d.log_date,
                  source_name: q.source_name || d.session_label || 'Practice Set',
                  note: q.notes || `Q${q.question_number}`
                }, { returning: false }).catch(() => {});
              }
              errorsAutoLogged++;
            }
          }
        }

        await logAudit(
          'study_session',
          sessionRow?.id,
          'create',
          `Logged ${d.total_questions} Qs / ${d.metadata?.sets_completed || 0} sets (${d.session_label}) on ${d.log_date}${errorsAutoLogged ? ` + ${errorsAutoLogged} linked mistake(s)` : ''}`
        );
        await redis.invalidateAnalyticsCache();

        return sendJson(res, 201, {
          session: sessionRow,
          daily_log: dailyRow,
          questions_logged: questionsLogged,
          errors_auto_logged: errorsAutoLogged,
          reward: xpRes
        });
      }

      const sessionMatch = pathname.match(/^\/api\/sessions\/([^/]+)$/);
      if (sessionMatch && method === 'PATCH') {
        const id = cleanText(sessionMatch[1], 64);
        const body = await parseBody(req);
        const bp = await getActiveBlueprint();
        const check = validateSessionInput(body, tz, (bp.sections || []).map((s) => s.key));
        if (!check.valid) return sendJson(res, 400, { error: check.errors.join(' ') });
        const { force_duplicate, ...updatePayload } = check.data;
        const prev = await db.select('study_sessions', `id=eq.${id}&limit=1`);
        if (!prev.length) return sendJson(res, 404, { error: 'Session not found.' });
        const updated = await db.update('study_sessions', `id=eq.${id}`, updatePayload);
        await recomputeDailyLog(prev[0].log_date);
        if (updatePayload.log_date !== prev[0].log_date) {
          await recomputeDailyLog(updatePayload.log_date);
        }
        await logAudit('study_session', id, 'update', `Edited session on ${updatePayload.log_date}`, {
          before: prev[0].section_counts,
          after: updatePayload.section_counts
        });
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { session: Array.isArray(updated) ? updated[0] : updated });
      }

      if (sessionMatch && method === 'DELETE') {
        const id = cleanText(sessionMatch[1], 64);
        const prev = await db.select('study_sessions', `id=eq.${id}&limit=1`);
        if (!prev.length) return sendJson(res, 404, { error: 'Session not found.' });
        await db.remove('study_sessions', `id=eq.${id}`);
        await recomputeDailyLog(prev[0].log_date);
        await logAudit('study_session', id, 'delete', `Deleted session from ${prev[0].log_date}`);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { deleted: true });
      }

      // 3. MOCK INTELLIGENCE
      if (pathname === '/api/mocks' && method === 'POST') {
        const body = await parseBody(req);
        const activeBp = await getActiveBlueprint();
        const check = validateMockInput(body, tz, { blueprint: activeBp });
        if (!check.valid) return sendJson(res, 400, { error: check.errors.join(' ') });
        const d = check.data;

        if (!d.force_duplicate) {
          const existing = await db.select(
            'mocks',
            `name=eq.${encodeURIComponent(d.name)}&provider=eq.${encodeURIComponent(d.provider)}&mock_date=eq.${d.mock_date}&limit=1`
          );
          if (existing.length) {
            return sendJson(res, 409, {
              warning: true,
              code: 'DUPLICATE_MOCK',
              error: `Mock "${d.name}" (${d.provider}) on ${d.mock_date} already exists. Confirm if you want to record a duplicate.`
            });
          }
        }

        const { sections, force_duplicate, ...mockPayload } = d;
        const inserted = await db.insert('mocks', mockPayload);
        const mockRow = Array.isArray(inserted) ? inserted[0] : inserted;

        const secPayloads = sections.map((s) => ({ ...s, mock_id: mockRow.id }));
        const insertedSections = await db.insert('mock_results', secPayloads);

        const xpBase =
          d.mock_type === 'full'
            ? XP_ECONOMY.full_mock
            : d.mock_type === 'mini'
              ? XP_ECONOMY.mini_mock
              : XP_ECONOMY.sectional_mock;
        const shardsBase = d.mock_type === 'full' ? 20 : 10;

        const xpRes = await awardXpAndShards({
          profile: auth.profile,
          activityType: `${d.mock_type}_mock`,
          baseXp: xpBase,
          baseShards: shardsBase,
          referenceId: mockRow.id,
          note: `Mock: ${d.name} (${d.net_score}/${d.max_marks})`,
          uniquePerReference: true
        });

        await logAudit('mock', mockRow.id, 'create', `Recorded ${d.mock_type} mock "${d.name}" (${d.net_score}/${d.max_marks})`);
        await redis.invalidateAnalyticsCache();

        return sendJson(res, 201, {
          mock: { ...mockRow, sections: insertedSections },
          reward: xpRes
        });
      }

      const mockAutopsyMatch = pathname.match(/^\/api\/mocks\/([^/]+)\/autopsy$/);
      if (mockAutopsyMatch && method === 'GET') {
        const id = cleanText(mockAutopsyMatch[1], 64);
        const [mockRows, sections, linkedErrors, allMocks] = await Promise.all([
          db.select('mocks', `id=eq.${id}&limit=1`),
          db.select('mock_results', `mock_id=eq.${id}&order=created_at.asc`),
          db.select('error_logs', `mock_id=eq.${id}&order=created_at.desc`),
          db.select('mocks', 'order=mock_date.desc&limit=200')
        ]);
        if (!mockRows.length) return sendJson(res, 404, { error: 'Mock not found.' });
        const autopsy = computeMockAutopsy(mockRows[0], sections, linkedErrors, allMocks);
        return sendJson(res, 200, {
          mock: { ...mockRows[0], sections },
          linked_errors: linkedErrors,
          autopsy
        });
      }

      const mockMatch = pathname.match(/^\/api\/mocks\/([^/]+)$/);
      if (mockMatch && method === 'PATCH') {
        const id = cleanText(mockMatch[1], 64);
        const body = await parseBody(req);
        const prev = await db.select('mocks', `id=eq.${id}&limit=1`);
        if (!prev.length) return sendJson(res, 404, { error: 'Mock not found.' });

        const patch = {};
        if (body.notes !== undefined) patch.notes = cleanText(body.notes, 800);
        if (body.difficulty !== undefined) patch.difficulty = clampInt(body.difficulty, 1, 5);
        // Anti-farming lock: once autopsy_completed is true, it stays true forever
        if (body.autopsy_completed !== undefined) {
          patch.autopsy_completed = prev[0].autopsy_completed ? true : Boolean(body.autopsy_completed);
        }
        patch.updated_at = new Date().toISOString();

        const wasAutopsyCompleted = Boolean(prev[0].autopsy_completed);
        const updated = await db.update('mocks', `id=eq.${id}`, patch);
        let reward = null;
        if (patch.autopsy_completed && !wasAutopsyCompleted) {
          reward = await awardXpAndShards({
            profile: auth.profile,
            activityType: 'mock_autopsy',
            baseXp: XP_ECONOMY.mock_autopsy,
            baseShards: 12,
            referenceId: id,
            note: `Completed autopsy for ${prev[0].name}`,
            uniquePerReference: true
          });
        }
        await logAudit('mock', id, 'update', `Updated mock "${prev[0].name}"`, patch);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { mock: Array.isArray(updated) ? updated[0] : updated, reward });
      }

      if (mockMatch && method === 'DELETE') {
        const id = cleanText(mockMatch[1], 64);
        const prev = await db.select('mocks', `id=eq.${id}&limit=1`);
        if (!prev.length) return sendJson(res, 404, { error: 'Mock not found.' });
        await Promise.all([
          db.remove('revision_items', `mock_id=eq.${encodeURIComponent(id)}`).catch(() => {}),
          db.remove('error_logs', `mock_id=eq.${encodeURIComponent(id)}`).catch(() => {}),
          db.remove('question_logs', `mock_id=eq.${encodeURIComponent(id)}`).catch(() => {}),
          db.remove('mock_import_jobs', `mock_id=eq.${encodeURIComponent(id)}`).catch(() => {}),
          db.remove('mock_results', `mock_id=eq.${encodeURIComponent(id)}`).catch(() => {})
        ]);
        await db.remove('mocks', `id=eq.${encodeURIComponent(id)}`);
        await logAudit('mock', id, 'delete', `Deleted mock "${prev[0].name}"`);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { deleted: true });
      }

      // 4. ERROR INTELLIGENCE & VAULT
      if (pathname === '/api/errors' && method === 'POST') {
        const body = await parseBody(req);
        const items = Array.isArray(body.items) ? body.items : [body];
        if (!items.length || items.length > 30) {
          return sendJson(res, 400, { error: 'Provide between 1 and 30 error entries.' });
        }
        const bp = await getActiveBlueprint();
        const allowedSecs = (bp.sections || []).map((s) => s.key);
        const validated = [];
        for (const item of items) {
          const v = validateErrorInput(item, tz, allowedSecs);
          if (!v.valid) return sendJson(res, 400, { error: v.errors.join(' ') });
          validated.push(v.data);
        }

        const existingErrors = await db.select('error_logs', 'select=id,primary_error_code,status,section');
        const createdRows = [];
        for (const errData of validated) {
          const priorSame = existingErrors.filter(
            (e) => e.primary_error_code === errData.primary_error_code && e.section === errData.section
          );
          if (priorSame.length > 0) {
            errData.is_repeated = true;
            for (const prev of priorSame) {
              if (prev.status === 'Resolved' || prev.status === 'Monitoring') {
                await db.update('error_logs', `id=eq.${prev.id}`, {
                  status: 'Reopened',
                  updated_at: new Date().toISOString()
                });
              }
            }
          }
          const inserted = await db.insert('error_logs', errData);
          const createdRow = Array.isArray(inserted) ? inserted[0] : inserted;
          createdRows.push(createdRow);
          if (createdRow?.id) {
            await db.insert(
              'error_occurrences',
              {
                error_log_id: createdRow.id,
                occurrence_date: createdRow.error_date || getLocalIsoDate(tz),
                source_name: createdRow.source_name || 'Daily Practice',
                mock_id: createdRow.mock_id || null,
                notes: createdRow.notes || `Initial log (${createdRow.primary_error_code})`
              },
              { returning: false }
            ).catch(() => {});
          }
        }

        const xpRes = await awardXpAndShards({
          profile: auth.profile,
          activityType: 'error_investigation',
          baseXp: XP_ECONOMY.error_investigation,
          baseShards: 4,
          referenceId: createdRows[0]?.id,
          note: `Classified ${createdRows.length} error(s)`
        });

        await logAudit('error_log', createdRows[0]?.id, 'create', `Logged ${createdRows.length} error entry(ies)`);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 201, { errors: createdRows, reward: xpRes });
      }

      const errMatch = pathname.match(/^\/api\/errors\/([^/]+)$/);
      if (errMatch && method === 'PATCH') {
        const id = cleanText(errMatch[1], 64);
        const body = await parseBody(req);
        const prev = await db.select('error_logs', `id=eq.${id}&limit=1`);
        if (!prev.length) return sendJson(res, 404, { error: 'Error entry not found.' });

        const nextStatus = ERROR_STATUS_FLOW.includes(body.status) ? body.status : prev[0].status;
        const nextRootCause = body.root_cause !== undefined ? cleanText(body.root_cause, 120) : prev[0].root_cause;
        const nextNotes = body.notes !== undefined ? cleanText(body.notes, 600) : prev[0].notes;
        const nextPrimaryCode = body.primary_error_code !== undefined
          ? (cleanText(body.primary_error_code, 32).toUpperCase() || prev[0].primary_error_code)
          : prev[0].primary_error_code;

        // True Mastery Verification Gate — NO override_evidence bypass!
        let laterSessions = [];
        let laterMockResults = [];
        let laterSameErrors = [];
        if (nextStatus === 'Resolved' && prev[0].status !== 'Resolved') {
          const [sessRows, laterMocks, sameErrRows] = await Promise.all([
            db.select('study_sessions', `log_date=gt.${prev[0].error_date}&limit=100`),
            db.select('mocks', `mock_date=gt.${prev[0].error_date}&select=id,mock_date&limit=50`),
            db.select(
              'error_logs',
              `primary_error_code=eq.${encodeURIComponent(nextPrimaryCode)}&section=eq.${encodeURIComponent(prev[0].section)}&error_date=gt.${prev[0].error_date}&limit=5`
            )
          ]);
          laterSessions = sessRows;
          laterSameErrors = sameErrRows.filter((e) => e.id !== prev[0].id);
          if (laterMocks.length > 0) {
            const mockIds = laterMocks.map((m) => m.id);
            const allMR = await db.select('mock_results', 'limit=500');
            laterMockResults = allMR.filter((mr) => mockIds.includes(mr.mock_id));
          }
        }

        const gate = evaluateErrorResolutionEvidence({
          errorRow: prev[0],
          nextStatus,
          nextRootCause,
          nextNotes,
          laterSessions,
          laterMockResults,
          laterSameErrors
        });
        if (!gate.allowed) {
          return sendJson(res, gate.status, {
            warning: true,
            code: gate.code,
            error: gate.message
          });
        }

        const patch = {
          status: nextStatus,
          root_cause: nextRootCause,
          notes: nextNotes,
          updated_at: new Date().toISOString()
        };
        if (body.primary_error_code !== undefined) {
          const cleanCode = cleanText(body.primary_error_code, 32).toUpperCase();
          if (cleanCode) patch.primary_error_code = cleanCode;
        }
        if (body.secondary_error_code !== undefined) {
          const cleanSec = cleanText(body.secondary_error_code, 32).toUpperCase();
          patch.secondary_error_code = cleanSec || null;
        }
        if (body.source_name !== undefined) {
          const cleanSrc = cleanText(body.source_name, 120);
          if (cleanSrc) patch.source_name = cleanSrc;
        }
        if (body.question_ref !== undefined) {
          patch.question_ref = cleanText(body.question_ref, 40);
        }
        const updated = await db.update('error_logs', `id=eq.${id}`, patch);
        await logAudit('error_log', id, 'update', `Error ${prev[0].primary_error_code} -> ${nextStatus}`, {
          ...patch,
          evidence: gate.evidence_summary || null
        });
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, {
          error_entry: Array.isArray(updated) ? updated[0] : updated,
          evidence_summary: gate.evidence_summary || null
        });
      }

      if (errMatch && method === 'DELETE') {
        const id = cleanText(errMatch[1], 64);
        await db.remove('error_logs', `id=eq.${id}`);
        await logAudit('error_log', id, 'delete', `Deleted error entry ${id}`);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { deleted: true });
      }

      // 5. WEEKLY QUEST & WEEKLY BOSS REWARD CLAIM (Complete Lifecycle wired to public.missions + app_state_store)
      if (pathname === '/api/missions/claim' && method === 'POST') {
        const body = await parseBody(req);
        const missionKey = cleanText(body.mission_key, 80);
        if (!missionKey) return sendJson(res, 400, { error: 'mission_key is required.' });

        const state = await buildFullState(false);
        const weekKey = state.gamification.week_key || getLocalWeekKey(tz);
        const claimKey = `${weekKey}:${missionKey}`;

        const quest = (state.gamification.weekly_quests || []).find((q) => q.quest_key === missionKey);
        const boss = (state.gamification.bosses || []).find((b) => b.boss_key === missionKey);
        const target = quest || boss;
        if (!target) return sendJson(res, 404, { error: `Unknown weekly quest or boss: ${missionKey}` });

        const isCompleted = quest ? quest.completed : boss.defeated;
        if (!isCompleted) {
          return sendJson(res, 409, { error: 'Complete the weekly requirement before claiming this reward.' });
        }
        if (target.claimed) {
          return sendJson(res, 200, { already_claimed: true, claim_key: claimKey });
        }

        const rewardShards = Number(target.reward_shards || 0);
        const rewardMastery = Number(target.reward_mastery || 0);
        const activityType = quest ? 'weekly_quest' : 'weekly_boss';

        const rewardRes = await awardXpAndShards({
          profile: auth.profile,
          activityType,
          baseXp: 0,
          baseShards: rewardShards,
          referenceId: claimKey,
          note: `Claimed ${quest ? quest.title : boss.name} (${weekKey})`,
          uniquePerReference: true,
          bypassDailyShardCap: true
        });

        if (rewardRes.duplicate_blocked) {
          return sendJson(res, 200, { already_claimed: true, claim_key: claimKey });
        }

        const nowIso = new Date().toISOString();
        await db.upsert(
          'app_state_store',
          {
            namespace: 'weekly_claims',
            state_key: claimKey,
            data: { mission_key: missionKey, type: activityType, reward_shards: rewardShards, reward_mastery: rewardMastery, claimed_at: nowIso },
            updated_at: nowIso
          },
          'namespace,state_key'
        );

        try {
          await db.upsert(
            'missions',
            {
              mission_key: missionKey,
              mission_type: activityType,
              title: quest ? quest.title : boss.name,
              domain: boss ? boss.domain : 'Weekly Quest',
              requirement: quest ? quest.description : boss.requirement,
              reward_shards: rewardShards,
              reward_mastery: rewardMastery,
              status: 'completed',
              completed_at: nowIso
            },
            'mission_key'
          );
        } catch {
          // Non-blocking
        }

        if (rewardMastery > 0) {
          try {
            const todayDate = getLocalIsoDate(tz);
            await db.insert(
              'mastery_records',
              {
                recorded_date: todayDate,
                mastery_points: rewardMastery,
                reference_id: claimKey,
                evidence_summary: `Claimed ${quest ? quest.title : boss.name} (${weekKey})`
              },
              { returning: false }
            );
            const profNow = (await db.select('profile', `id=eq.${auth.profile.id}&limit=1`))[0] || auth.profile;
            await db.update('profile', `id=eq.${profNow.id}`, {
              mastery_points: Number(profNow.mastery_points || 0) + rewardMastery,
              updated_at: nowIso
            });
          } catch {
            // Non-blocking if unique reference already exists
          }
        }
        await logAudit('mission', claimKey, 'claim', `Claimed ${quest ? quest.title : boss.name} (+${rewardShards} Shards, +${rewardMastery} Mastery)`);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, {
          claimed: true,
          claim_key: claimKey,
          title: quest ? quest.title : boss.name,
          reward: rewardRes
        });
      }

      // 6. AI PERFORMANCE ANALYST (Groq 3-Key Failover + Evidence Standard)
      if (pathname === '/api/ai/analyze' && method === 'POST') {
        const body = await parseBody(req);
        const mode = ['qa', 'weekly_briefing', 'monthly_debrief'].includes(body.mode) ? body.mode : 'qa';
        const question = cleanText(body.question, 500);
        if (mode === 'qa' && !question) {
          return sendJson(res, 400, { error: 'Enter a performance question for the AI Analyst.' });
        }

        const state = await buildFullState(true);
        const compactTelemetry = {
          as_of: getLocalIsoDate(tz),
          target_exam: state.profile.target_exam,
          target_score: state.profile.target_score,
          confidence: state.analytics.confidence,
          consistency: {
            active_days: state.analytics.consistency.total_active_days,
            weekly_pct: state.analytics.consistency.weekly_consistency_pct,
            monthly_pct: state.analytics.consistency.monthly_rhythm_pct,
            streak: state.analytics.consistency.rhythm_streak_days
          },
          dimensions: state.analytics.dimensions,
          detectors: state.analytics.detectors.map((d) => ({ title: d.title, status: d.status, summary: d.summary })),
          twin: state.analytics.twin,
          recent_mocks: state.mocks.slice(0, 8).map((m) => ({
            name: m.name,
            provider: m.provider,
            date: m.mock_date,
            type: m.mock_type,
            score: `${m.net_score}/${m.max_marks}`,
            accuracy: m.accuracy,
            attempt_rate: m.attempt_rate,
            difficulty: m.difficulty
          })),
          top_errors: Object.entries(
            state.error_logs.reduce((acc, e) => {
              acc[e.primary_error_code] = (acc[e.primary_error_code] || 0) + Number(e.occurrence_count || 1);
              return acc;
            }, {})
          )
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
        };

        const aiRes = await runAnalystQuery({ question, mode, telemetry: compactTelemetry, customApiKey: auth.profile?.metadata?.custom_groq_key || '', deadlineMs: requestDeadlineMs });

        let reward = null;
        if (mode === 'weekly_briefing') {
          const weekKey = getLocalWeekKey(tz);
          await db.insert('weekly_reports', {
            week_start: getLocalIsoDateDaysAgo(6, tz),
            summary_markdown: aiRes.content,
            metrics_snapshot: compactTelemetry.dimensions
          });
          reward = await awardXpAndShards({
            profile: auth.profile,
            activityType: 'weekly_review',
            baseXp: XP_ECONOMY.weekly_review,
            baseShards: 15,
            referenceId: weekKey,
            note: `Generated Weekly AI Briefing (${weekKey})`,
            uniquePerReference: true
          });
          await redis.invalidateAnalyticsCache();
        } else if (mode === 'monthly_debrief') {
          const monthKey = getLocalMonthKey(tz);
          await db.insert('monthly_reports', {
            report_month: monthKey,
            summary_markdown: aiRes.content,
            metrics_snapshot: compactTelemetry.dimensions
          });
          reward = await awardXpAndShards({
            profile: auth.profile,
            activityType: 'monthly_report',
            baseXp: XP_ECONOMY.monthly_report,
            baseShards: 30,
            referenceId: monthKey,
            note: `Generated Monthly AI Debrief (${monthKey})`,
            uniquePerReference: true
          });
          await redis.invalidateAnalyticsCache();
        }

        // Persist conversation to user-isolated AI Chat History (latest 40 items)
        const chatEntry = {
          id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          mode,
          question:
            mode === 'weekly_briefing'
              ? 'Weekly AI Performance Briefing'
              : mode === 'monthly_debrief'
                ? 'Monthly AI Performance Debrief'
                : question,
          analysis: aiRes.content,
          model: aiRes.model,
          confidence: aiRes.confidence,
          created_at: new Date().toISOString()
        };
        let savedHistory = [chatEntry];
        try {
          const existingRows = await db.select('app_state_store', 'namespace=eq.ai_analyst&state_key=eq.chat_history&limit=1');
          const prevItems = Array.isArray(existingRows?.[0]?.data?.items) ? existingRows[0].data.items : [];
          savedHistory = [chatEntry, ...prevItems].slice(0, 40);
          await db.upsert(
            'app_state_store',
            {
              namespace: 'ai_analyst',
              state_key: 'chat_history',
              data: { items: savedHistory },
              updated_at: new Date().toISOString()
            },
            'namespace,state_key'
          );
          await redis.invalidateAnalyticsCache();
        } catch {
          // Non-blocking history persistence
        }

        return sendJson(res, 200, {
          analysis: aiRes.content,
          model: aiRes.model,
          confidence: aiRes.confidence,
          reward,
          chat_entry: chatEntry,
          ai_history: savedHistory
        });
      }

      // 6b. AI CHAT HISTORY (GET / DELETE single or all)
      if (pathname === '/api/ai/history' && method === 'GET') {
        const rows = await db.select('app_state_store', 'namespace=eq.ai_analyst&state_key=eq.chat_history&limit=1').catch(() => []);
        const items = Array.isArray(rows?.[0]?.data?.items) ? rows[0].data.items : [];
        return sendJson(res, 200, { items });
      }

      if ((pathname === '/api/ai/history' || pathname.startsWith('/api/ai/history/')) && method === 'DELETE') {
        const entryId = pathname.startsWith('/api/ai/history/') ? decodeURIComponent(pathname.slice('/api/ai/history/'.length)) : '';
        const rows = await db.select('app_state_store', 'namespace=eq.ai_analyst&state_key=eq.chat_history&limit=1').catch(() => []);
        const prevItems = Array.isArray(rows?.[0]?.data?.items) ? rows[0].data.items : [];
        const nextItems = entryId ? prevItems.filter((item) => String(item.id) !== entryId) : [];
        await db.upsert(
          'app_state_store',
          {
            namespace: 'ai_analyst',
            state_key: 'chat_history',
            data: { items: nextItems },
            updated_at: new Date().toISOString()
          },
          'namespace,state_key'
        );
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { deleted: entryId || 'all', items: nextItems });
      }

      // 7. GOALS
      if (pathname === '/api/goals' && method === 'POST') {
        const body = await parseBody(req);
        const title = cleanText(body.title, 140);
        if (!title) return sendJson(res, 400, { error: 'Goal title is required.' });
        const inserted = await db.insert('goals', {
          title,
          metric_type: cleanText(body.metric_type, 40) || 'net_score',
          target_value: clampFloat(body.target_value, 1, 100000),
          current_value: clampFloat(body.current_value ?? 0, 0, 100000),
          target_date: body.target_date || null,
          status: 'active'
        });
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 201, { goal: Array.isArray(inserted) ? inserted[0] : inserted });
      }

      const goalMatch = pathname.match(/^\/api\/goals\/([^/]+)$/);
      if (goalMatch && method === 'PATCH') {
        const id = cleanText(goalMatch[1], 64);
        const body = await parseBody(req);
        const patch = {};
        if (body.status) patch.status = cleanText(body.status, 30);
        if (body.current_value !== undefined) patch.current_value = clampFloat(body.current_value, 0, 100000);
        const updated = await db.update('goals', `id=eq.${id}`, patch);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { goal: Array.isArray(updated) ? updated[0] : updated });
      }
      if (goalMatch && method === 'DELETE') {
        const id = cleanText(goalMatch[1], 64);
        await db.remove('goals', `id=eq.${id}`);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { deleted: true });
      }

      // 8. REWARD VAULT CLAIM (Concurrency-locked, uses Arix Shards strictly)
      if (pathname === '/api/rewards/claim' && method === 'POST') {
        const body = await parseBody(req);
        const code = cleanText(body.reward_code, 64);
        const item = REWARD_VAULT_CATALOG.find((r) => r.code === code);
        if (!item) return sendJson(res, 404, { error: 'Reward item not found.' });

        const rewardLockToken = await redis.acquireLock(`reward_claim:${code}`, 15);
        if (!rewardLockToken) return sendJson(res, 409, { error: 'Claim already in progress. Please wait.' });
        try {
          let rpcHandled = false;
          try {
            const rpcRes = await db.rpc('arix_claim_reward', {
              p_user_id: auth.userId,
              p_reward_code: item.code,
              p_name: item.name,
              p_reward_type: item.type,
              p_rarity: item.rarity,
              p_cost_shards: item.cost_shards
            });
            if (rpcRes && typeof rpcRes === 'object') {
              rpcHandled = true;
              if (rpcRes.ok === false) {
                if (rpcRes.status === 409) {
                  const existing = await db.select('rewards', `reward_code=eq.${encodeURIComponent(code)}&limit=1`);
                  return sendJson(res, 200, { already_unlocked: true, reward: existing[0] || { reward_code: code } });
                }
                return sendJson(res, rpcRes.status || 400, { error: rpcRes.error || 'Could not claim reward.' });
              }
              await logAudit('reward', item.code, 'claim', `Unlocked ${item.name} for ${item.cost_shards} Arix Shards`);
              await redis.invalidateAnalyticsCache();
              const unlockedRow = (await db.select('rewards', `reward_code=eq.${encodeURIComponent(code)}&limit=1`))[0] || {
                reward_code: item.code,
                name: item.name,
                reward_type: item.type,
                rarity: item.rarity,
                equipped: false
              };
              return sendJson(res, 201, { reward: unlockedRow, remaining_shards: rpcRes.remaining_shards });
            }
          } catch {
            // Fallback to direct safe claim if RPC unavailable
          }

          if (!rpcHandled) {
            const existing = await db.select('rewards', `reward_code=eq.${encodeURIComponent(code)}&limit=1`);
            if (existing.length) return sendJson(res, 200, { already_unlocked: true, reward: existing[0] });

            const freshProf = (await db.select('profile', `id=eq.${auth.profile.id}&limit=1`))[0] || auth.profile;
            const currentShards = Number(freshProf.arix_shards || 0);
            if (currentShards < item.cost_shards) {
              return sendJson(res, 400, {
                error: `Need ${item.cost_shards} Arix Shards (you have ${currentShards}).`
              });
            }

            const inserted = await db.insert('rewards', {
              reward_code: item.code,
              name: item.name,
              reward_type: item.type,
              rarity: item.rarity,
              equipped: false
            });
            try {
              await db.update('profile', `id=eq.${freshProf.id}`, {
                arix_shards: currentShards - item.cost_shards,
                updated_at: new Date().toISOString()
              });
            } catch (deductErr) {
              await db.remove('rewards', `reward_code=eq.${encodeURIComponent(item.code)}`).catch(() => {});
              throw deductErr;
            }
            await logAudit('reward', item.code, 'claim', `Unlocked ${item.name} for ${item.cost_shards} Arix Shards`);
            await redis.invalidateAnalyticsCache();
            return sendJson(res, 201, { reward: Array.isArray(inserted) ? inserted[0] : inserted });
          }
        } finally {
          await redis.releaseLock(`reward_claim:${code}`, rewardLockToken);
        }
      }

      // 9. PROFILE & SECURITY PIN
      if (pathname === '/api/profile' && method === 'PATCH') {
        const body = await parseBody(req);
        const patch = { updated_at: new Date().toISOString() };
        if (body.aspirant_name !== undefined) patch.aspirant_name = cleanText(body.aspirant_name, 100);
        if (body.target_nlu !== undefined) patch.target_nlu = cleanText(body.target_nlu, 140);
        if (body.target_score !== undefined) patch.target_score = clampFloat(body.target_score, 10, 300);
        if (body.rest_days_per_week !== undefined) patch.rest_days_per_week = clampInt(body.rest_days_per_week, 0, 4);
        if (body.timezone !== undefined) patch.timezone = cleanText(body.timezone, 64) || 'Asia/Kolkata';
        if (body.preferred_entry_mode && ['express', 'standard', 'detailed'].includes(body.preferred_entry_mode)) {
          patch.preferred_entry_mode = body.preferred_entry_mode;
        }
        if (body.active_theme !== undefined) patch.active_theme = cleanText(body.active_theme, 64);
        if (body.active_avatar !== undefined) patch.active_avatar = cleanText(body.active_avatar, 64);
        if (body.active_title !== undefined) patch.active_title = cleanText(body.active_title, 64);
        if (body.reduced_motion !== undefined) patch.reduced_motion = Boolean(body.reduced_motion);
        if (body.low_power_mode !== undefined) patch.low_power_mode = Boolean(body.low_power_mode);
        if (body.simple_dashboard !== undefined) patch.simple_dashboard = Boolean(body.simple_dashboard);
        if (body.campaign_paused !== undefined) patch.campaign_paused = Boolean(body.campaign_paused);
        if (body.prestige_style && ['classic', 'prestige', 'mythic'].includes(body.prestige_style)) {
          patch.prestige_style = body.prestige_style;
        }
        if (body.next_offline_task !== undefined) patch.next_offline_task = cleanText(body.next_offline_task, 180);
        if (Array.isArray(body.showcase_codes)) {
          patch.showcase_codes = body.showcase_codes.slice(0, 6).map((c) => cleanText(c, 40));
        }

        const nextMeta = { ...(auth.profile.metadata || {}) };
        let metaChanged = false;

        // Groq API key — strictly reserved for AI Analyst only
        if (body.custom_groq_key !== undefined) {
          const cleanKey = cleanText(body.custom_groq_key, 128);
          nextMeta.custom_groq_key = cleanKey || null;
          metaChanged = true;
        }
        // OpenRouter API keys — up to MAX 7 free keys with smart rotation + merge/remove support
        if (body.remove_openrouter_slot !== undefined) {
          const slotIdx = Number(body.remove_openrouter_slot) - 1;
          const existingKeys = sanitizeOpenRouterKeys(nextMeta.openrouter_keys || []);
          if (Number.isInteger(slotIdx) && slotIdx >= 0 && slotIdx < existingKeys.length) {
            existingKeys.splice(slotIdx, 1);
            nextMeta.openrouter_keys = existingKeys;
            metaChanged = true;
          }
        }
        if (body.openrouter_keys !== undefined) {
          if (!Array.isArray(body.openrouter_keys)) {
            return sendJson(res, 400, { error: 'openrouter_keys must be an array of API key strings.' });
          }
          const splitIncoming = [];
          for (const rawItem of body.openrouter_keys) {
            for (const part of String(rawItem || '').split(/[\s,;]+/)) {
              const t = part.trim();
              if (t) splitIncoming.push(t);
            }
          }
          if (splitIncoming.length > MAX_OPENROUTER_KEYS) {
            return sendJson(res, 400, { error: `Maximum ${MAX_OPENROUTER_KEYS} OpenRouter API keys allowed.` });
          }
          if (body.openrouter_keys_mode === 'merge' && splitIncoming.length > 0) {
            const existingKeys = sanitizeOpenRouterKeys(nextMeta.openrouter_keys || []);
            const combined = [...existingKeys, ...splitIncoming];
            const merged = sanitizeOpenRouterKeys(combined);
            nextMeta.openrouter_keys = merged;
          } else {
            nextMeta.openrouter_keys = sanitizeOpenRouterKeys(splitIncoming);
          }
          metaChanged = true;
        }
        if (body.daily_study_minutes !== undefined) {
          nextMeta.daily_study_minutes = clampInt(body.daily_study_minutes, 15, 240);
          metaChanged = true;
        }
        if (Array.isArray(body.rest_days)) {
          const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
          nextMeta.rest_days = body.rest_days.filter((d) => validDays.includes(d)).slice(0, 3);
          metaChanged = true;
        }
        if (body.visual_mode && ['immersive', 'standard', 'reduced_motion'].includes(body.visual_mode)) {
          nextMeta.visual_mode = body.visual_mode;
          metaChanged = true;
          patch.reduced_motion = body.visual_mode === 'reduced_motion';
          patch.low_power_mode = body.visual_mode === 'standard';
        }
        if (metaChanged) patch.metadata = nextMeta;

        const updated = await db.update('profile', `id=eq.${auth.profile.id}`, patch);
        await redis.invalidateAnalyticsCache();
        const safe = { ...(Array.isArray(updated) ? updated[0] : updated) };
        delete safe.pin_hash;
        const safeMeta = safe.metadata && typeof safe.metadata === 'object' ? { ...safe.metadata } : {};
        safe.has_custom_groq_key = Boolean(safeMeta.custom_groq_key);
        safe.openrouter_keys_status = maskOpenRouterKeys(safeMeta.openrouter_keys || []);
        safe.openrouter_key_count = safe.openrouter_keys_status.length;
        safe.openrouter_model = OPENROUTER_MODEL;
        delete safeMeta.custom_groq_key;
        delete safeMeta.openrouter_keys;
        safe.metadata = safeMeta;
        safe.visual_mode =
          safe.metadata?.visual_mode ||
          (safe.reduced_motion ? 'reduced_motion' : safe.low_power_mode ? 'standard' : 'immersive');
        return sendJson(res, 200, { profile: safe });
      }

      if (pathname === '/api/auth/set-pin' && method === 'POST') {
        const body = await parseBody(req);
        const newPin = cleanText(body.pin, 32);
        if (newPin && (newPin.length < 4 || newPin.length > 20)) {
          return sendJson(res, 400, { error: 'Vault PIN must be 4 to 20 characters (or empty to disable).' });
        }
        const pinHash = newPin ? hashPin(newPin) : null;
        await db.update('profile', `id=eq.${auth.profile.id}`, {
          pin_hash: pinHash,
          updated_at: new Date().toISOString()
        });
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, {
          pin_protected: Boolean(pinHash),
          token: pinHash ? signSessionToken(pinHash) : null
        });
      }

      // 10. BLUEPRINT CUSTOMIZER
      if (pathname === '/api/blueprint' && method === 'PUT') {
        const body = await parseBody(req);
        const bp = await getActiveBlueprint();
        const sections = Array.isArray(body.sections) ? body.sections : bp.sections;
        const cleanedSections = sections.map((s) => ({
          key: cleanText(s.key, 32).toLowerCase(),
          label: cleanText(s.label, 80),
          questions: clampInt(s.questions, 0, 200),
          enabled: s.enabled !== false
        }));
        const totalQ = cleanedSections.filter((s) => s.enabled).reduce((a, s) => a + s.questions, 0);

        const updated = await db.update('exam_blueprints', `id=eq.${bp.id}`, {
          name: cleanText(body.name || bp.name, 120),
          total_questions: totalQ,
          duration_minutes: clampInt(body.duration_minutes ?? bp.duration_minutes, 15, 300),
          positive_mark: clampFloat(body.positive_mark ?? bp.positive_mark, 0.25, 10),
          negative_mark: clampFloat(body.negative_mark ?? bp.negative_mark, 0, 5),
          sections: cleanedSections,
          updated_at: new Date().toISOString()
        });
        await logAudit('exam_blueprint', bp.id, 'update', `Updated exam blueprint (${totalQ} total questions)`);
        await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, { blueprint: Array.isArray(updated) ? updated[0] : updated });
      }

      // 11. COMPLETE 100% SCHEMA-STRICT LOSSLESS FULL-ACCOUNT EXPORT & EXACT-STATE RESTORE
      if (pathname === '/api/export' && method === 'GET') {
        const [
          profile,
          blueprint,
          dailyLogs,
          sessions,
          sectionPerformance,
          mocks,
          mockResults,
          errorLogs,
          goals,
          missions,
          unlockedRewards,
          weeklyReports,
          monthlyReports,
          auditRecords
        ] = await Promise.all([
          getPrimaryProfile(),
          getActiveBlueprint(),
          db.select('daily_logs', 'order=log_date.desc&limit=10000').catch(() => []),
          db.select('study_sessions', 'order=created_at.desc&limit=10000').catch(() => []),
          db.select('section_performance', 'order=period_date.desc&limit=10000').catch(() => []),
          db.select('mocks', 'order=mock_date.desc&limit=5000').catch(() => []),
          db.select('mock_results', 'order=created_at.asc&limit=20000').catch(() => []),
          db.select('error_logs', 'order=error_date.desc&limit=10000').catch(() => []),
          db.select('goals', 'order=created_at.desc&limit=1000').catch(() => []),
          db.select('missions', 'order=created_at.desc&limit=500').catch(() => []),
          db.select('rewards', 'order=unlocked_at.desc&limit=500').catch(() => []),
          db.select('weekly_reports', 'order=created_at.desc&limit=200').catch(() => []),
          db.select('monthly_reports', 'order=created_at.desc&limit=100').catch(() => []),
          db.select('audit_records', 'order=created_at.desc&limit=500').catch(() => [])
        ]);

        const safeProf = { ...profile };
        delete safeProf.pin_hash;
        if (safeProf.metadata && typeof safeProf.metadata === 'object') {
          const cleanMeta = { ...safeProf.metadata };
          delete cleanMeta.custom_groq_key;
          delete cleanMeta.openrouter_keys;
          safeProf.metadata = cleanMeta;
        }
        const mrByMock = {};
        for (const r of mockResults) {
          if (!mrByMock[r.mock_id]) mrByMock[r.mock_id] = [];
          mrByMock[r.mock_id].push(r);
        }
        const mocksFull = mocks.map((m) => ({ ...m, sections: mrByMock[m.id] || [] }));

        const [
          xpTx,
          masteryRecs,
          allAppState,
          errorOccs,
          qLogs,
          skillMastery,
          revItems,
          revReviews,
          prepPlans,
          prepTasks,
          importJobs,
          learnEvents,
          studyMats,
          caItems,
          practiceFingerprints,
          perfMetrics,
          aiPrepRuns,
          analyticsInterventions,
          studyTimerSessions
        ] = await Promise.all([
          db.select('xp_transactions', 'order=created_at.asc&limit=5000').catch(() => []),
          db.select('mastery_records', 'order=created_at.asc&limit=2000').catch(() => []),
          db.select('app_state_store', 'limit=2000').catch(() => []),
          db.select('error_occurrences', 'order=created_at.asc&limit=5000').catch(() => []),
          db.select('question_logs', 'order=created_at.asc&limit=5000').catch(() => []),
          db.select('user_skill_mastery', 'order=updated_at.desc&limit=500').catch(() => []),
          db.select('revision_items', 'order=created_at.asc&limit=2000').catch(() => []),
          db.select('revision_reviews', 'order=created_at.asc&limit=5000').catch(() => []),
          db.select('preparation_plans', 'order=plan_date.desc&limit=500').catch(() => []),
          db.select('preparation_tasks', 'order=created_at.asc&limit=2000').catch(() => []),
          db.select('mock_import_jobs', 'order=created_at.desc&limit=500').catch(() => []),
          db.select('learning_events', 'order=event_time.desc&limit=5000').catch(() => []),
          db.select('study_materials', 'order=created_at.desc&limit=500').catch(() => []),
          db.select('current_affairs_items', 'order=event_date.desc&limit=500').catch(() => []),
          db.select('practice_fingerprints', 'order=created_at.desc&limit=2000').catch(() => []),
          db.select('performance_metrics', 'order=snapshot_date.desc&limit=2000').catch(() => []),
          db.select('ai_prep_runs', 'order=created_at.desc&limit=500').catch(() => []),
          db.select('analytics_interventions', 'order=created_at.desc&limit=500').catch(() => []),
          db.select('study_timer_sessions', 'order=started_at.desc&limit=2000').catch(() => [])
        ]);

        const appStateItems = (Array.isArray(allAppState) ? allAppState : []).filter(
          (row) => row && row.namespace && row.namespace !== 'restore_receipts'
        );
        const weeklyClaims = appStateItems.filter((row) => row.namespace === 'weekly_claims');

        const exportData = {
          backup_version: '9.0',
          backup_id: `bk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          profile: safeProf,
          blueprint,
          daily_logs: dailyLogs,
          sessions,
          section_performance: sectionPerformance,
          mocks: mocksFull,
          mock_results: mockResults,
          error_logs: errorLogs,
          goals,
          missions,
          unlocked_rewards: unlockedRewards,
          weekly_reports: weeklyReports,
          monthly_reports: monthlyReports,
          audit_records: auditRecords,
          xp_transactions: xpTx,
          mastery_records: masteryRecs,
          weekly_claims: weeklyClaims,
          app_state_items: appStateItems,
          error_occurrences: errorOccs,
          question_logs: qLogs,
          user_skill_mastery: skillMastery,
          revision_items: revItems,
          revision_reviews: revReviews,
          preparation_plans: prepPlans,
          preparation_tasks: prepTasks,
          mock_import_jobs: importJobs,
          learning_events: learnEvents,
          study_materials: studyMats,
          current_affairs_items: caItems,
          practice_fingerprints: practiceFingerprints,
          performance_metrics: perfMetrics,
          ai_prep_runs: aiPrepRuns,
          analytics_interventions: analyticsInterventions,
          study_timer_sessions: studyTimerSessions
        };

        return sendJson(res, 200, {
          exported_at: new Date().toISOString(),
          version: 'arixclat-9.0',
          summary: {
            sessions: sessions.length,
            mocks: mocksFull.length,
            errors: errorLogs.length,
            question_logs: qLogs.length,
            revision_items: revItems.length,
            study_materials: studyMats.length,
            current_affairs: caItems.length,
            plans: prepPlans.length,
            tasks: prepTasks.length,
            skill_mastery: skillMastery.length,
            practice_fingerprints: practiceFingerprints.length,
            app_state_items: appStateItems.length
          },
          data: exportData
        });
      }

      if (pathname === '/api/import' && method === 'POST') {
        const body = await parseBody(req);
        const data = body.data && typeof body.data === 'object' ? body.data : body;
        const backupId = cleanText(data.backup_id || body.backup_id, 80);
        const replaceAll = Boolean(body.replace_all);
        const effectiveDeadlineMs = Number.isFinite(Number(body._test_deadline_ms))
          ? Date.now() + Number(body._test_deadline_ms)
          : requestDeadlineMs;

        // Exact schema-verified column whitelist matching supabase_schema.sql 1-to-1
        const SCHEMA_COLUMNS = {
          daily_logs: ['log_date', 'section_counts', 'total_questions', 'duration_minutes', 'session_count', 'self_reported', 'metadata', 'created_at', 'updated_at'],
          section_performance: ['period_date', 'section_key', 'attempted', 'correct', 'wrong', 'accuracy', 'duration_minutes', 'created_at'],
          performance_metrics: ['snapshot_date', 'metrics', 'confidence_level', 'created_at'],
          question_logs: ['session_id', 'mock_id', 'error_log_id', 'logged_date', 'section', 'source_name', 'question_number', 'outcome', 'time_seconds', 'primary_error_code', 'secondary_error_code', 'root_cause', 'notes', 'selected_option', 'correct_option', 'answer_key_status', 'source_question_ref', 'passage_ref', 'passage_text', 'question_text', 'options_json', 'topic_key', 'skill_key', 'difficulty_level', 'confidence_level', 'answer_key_source', 'response_source', 'import_job_id', 'diagnosis_status', 'diagnosis_json', 'diagnosis_version', 'idempotency_key', 'response_order', 'first_selected_option', 'passage_word_count', 'passage_read_seconds', 'created_at', 'updated_at'],
          user_skill_mastery: ['section', 'skill_key', 'skill_label', 'estimate_pct', 'evidence_count', 'distinct_dates', 'correct_count', 'wrong_count', 'skipped_count', 'evidence_tier', 'confidence_interval', 'trend', 'last_tested_date', 'updated_at'],
          revision_items: ['item_type', 'section', 'skill_key', 'topic_key', 'prompt', 'expected_answer', 'explanation', 'source_ref', 'source_entity_type', 'source_entity_id', 'mock_id', 'question_log_id', 'due_date', 'interval_days', 'ease_factor', 'repetitions', 'lapses', 'state', 'confidence', 'version', 'created_at', 'updated_at'],
          revision_reviews: ['revision_item_id', 'review_date', 'recall_grade', 'time_seconds', 'was_correct', 'prev_interval_days', 'next_interval_days', 'created_at'],
          preparation_plans: ['plan_date', 'available_minutes', 'plan_version', 'status', 'is_rest_day', 'explanation', 'metadata', 'created_at', 'updated_at'],
          preparation_tasks: ['plan_id', 'task_type', 'section', 'target_skill', 'title', 'reason', 'priority_score', 'expected_minutes', 'due_date', 'status', 'evidence_refs', 'created_at', 'updated_at'],
          mock_import_jobs: ['mock_id', 'import_type', 'source_name', 'parse_status', 'extraction_confidence', 'total_rows', 'verified_rows', 'pending_rows', 'parsed_rows', 'error_details', 'idempotency_token', 'created_at', 'updated_at'],
          learning_events: ['event_type', 'source_entity_type', 'source_entity_id', 'provenance', 'idempotency_key', 'payload', 'event_time'],
          study_materials: ['title', 'material_type', 'section', 'source_filename', 'processing_status', 'page_count', 'content_text', 'chunks_json', 'tags', 'created_at', 'updated_at'],
          current_affairs_items: ['theme', 'headline', 'event_date', 'published_date', 'what_happened', 'why_it_matters', 'background', 'important_facts', 'connected_topics', 'source_links', 'recall_questions', 'is_updated', 'first_exposed_at', 'recall_attempts', 'recall_correct', 'revision_due_date', 'created_at', 'updated_at'],
          practice_fingerprints: ['section', 'skill_key', 'theme_topic', 'title', 'passage_hash', 'word_count', 'created_date', 'created_at'],
          ai_prep_runs: ['role_name', 'prompt_version', 'model_name', 'key_slot', 'output_status', 'healed', 'fallback_used', 'validation_notes', 'latency_ms', 'created_at'],
          analytics_interventions: ['title', 'hypothesis', 'target_type', 'target_key', 'action_plan', 'baseline_metric', 'baseline_sample_size', 'target_metric', 'current_metric', 'current_sample_size', 'start_date', 'review_date', 'status', 'outcome_notes', 'created_at', 'updated_at'],
          study_timer_sessions: ['session_date', 'section', 'skill_key', 'activity_type', 'started_at', 'ended_at', 'duration_seconds', 'time_of_day_bucket', 'notes', 'created_at']
        };

        const pickCols = (table, row) => {
          const allowed = SCHEMA_COLUMNS[table];
          if (!allowed || !row || typeof row !== 'object') return {};
          const out = {};
          for (const col of allowed) {
            if (row[col] !== undefined) out[col] = row[col];
          }
          return out;
        };

        let prevReceipt = null;
        if (backupId) {
          const existingReceipt = await db
            .select('app_state_store', `namespace=eq.restore_receipts&state_key=eq.${encodeURIComponent(backupId)}&limit=1`)
            .catch(() => []);
          if (existingReceipt.length > 0) {
            const receiptData = existingReceipt[0].data || {};
            if (receiptData.status === 'completed' && !body.force_reimport && !replaceAll) {
              return sendJson(res, 200, {
                already_restored: true,
                status: 'completed',
                backup_id: backupId,
                ...(receiptData.counts || receiptData)
              });
            }
            if (receiptData.status === 'partial' && !body.force_reimport) {
              prevReceipt = receiptData;
            }
          }
        }

        const bp = await getActiveBlueprint();
        const allowedSecs = (bp.sections || []).map((s) => s.key);
        const todayDate = getLocalIsoDate(tz);
        const completedSteps = new Set(Array.isArray(prevReceipt?.completedSteps) ? prevReceipt.completedSteps : []);
        const cursor = {
          sessions: Number(prevReceipt?.cursor?.sessions || 0),
          mocks: Number(prevReceipt?.cursor?.mocks || 0),
          errors: Number(prevReceipt?.cursor?.errors || 0),
          error_occurrences: Number(prevReceipt?.cursor?.error_occurrences || 0)
        };
        const sessionIdMap = new Map(Object.entries(prevReceipt?.sessionIdMap || {}));
        const mockIdMap = new Map(Object.entries(prevReceipt?.mockIdMap || {}));
        const errorIdMap = new Map(Object.entries(prevReceipt?.errorIdMap || {}));
        const revItemIdMap = new Map(Object.entries(prevReceipt?.revItemIdMap || {}));
        const planIdMap = new Map(Object.entries(prevReceipt?.planIdMap || {}));
        const importJobIdMap = new Map(Object.entries(prevReceipt?.importJobIdMap || {}));
        const restoreWarnings = [];

        const counts = {
          backup_version: data.backup_version || '9.0',
          status: 'completed',
          replace_all: replaceAll,
          resumed_from_partial: Boolean(prevReceipt),
          profile_restored: Boolean(prevReceipt?.counts?.profile_restored),
          blueprint_restored: Boolean(prevReceipt?.counts?.blueprint_restored),
          imported_sessions: Number(prevReceipt?.counts?.imported_sessions || 0),
          imported_mocks: Number(prevReceipt?.counts?.imported_mocks || 0),
          imported_errors: Number(prevReceipt?.counts?.imported_errors || 0),
          imported_error_occurrences: Number(prevReceipt?.counts?.imported_error_occurrences || 0),
          imported_goals: Number(prevReceipt?.counts?.imported_goals || 0),
          imported_rewards: Number(prevReceipt?.counts?.imported_rewards || 0),
          imported_missions: Number(prevReceipt?.counts?.imported_missions || 0),
          imported_xp_transactions: Number(prevReceipt?.counts?.imported_xp_transactions || 0),
          imported_mastery_records: Number(prevReceipt?.counts?.imported_mastery_records || 0),
          imported_weekly_claims: Number(prevReceipt?.counts?.imported_weekly_claims || 0),
          imported_reports: Number(prevReceipt?.counts?.imported_reports || 0),
          imported_audit_records: Number(prevReceipt?.counts?.imported_audit_records || 0),
          imported_question_logs: Number(prevReceipt?.counts?.imported_question_logs || 0),
          imported_skill_mastery: Number(prevReceipt?.counts?.imported_skill_mastery || 0),
          imported_revision_items: Number(prevReceipt?.counts?.imported_revision_items || 0),
          imported_revision_reviews: Number(prevReceipt?.counts?.imported_revision_reviews || 0),
          imported_plans: Number(prevReceipt?.counts?.imported_plans || 0),
          imported_tasks: Number(prevReceipt?.counts?.imported_tasks || 0),
          imported_study_materials: Number(prevReceipt?.counts?.imported_study_materials || 0),
          imported_current_affairs: Number(prevReceipt?.counts?.imported_current_affairs || 0),
          imported_learning_events: Number(prevReceipt?.counts?.imported_learning_events || 0),
          imported_practice_fingerprints: Number(prevReceipt?.counts?.imported_practice_fingerprints || 0),
          imported_app_state: Number(prevReceipt?.counts?.imported_app_state || 0),
          imported_daily_logs: Number(prevReceipt?.counts?.imported_daily_logs || 0),
          imported_section_performance: Number(prevReceipt?.counts?.imported_section_performance || 0),
          partial_deadline_reached: false
        };

        const checkDeadline = (bufferMs = 900) => {
          if (Date.now() > effectiveDeadlineMs - bufferMs) {
            counts.partial_deadline_reached = true;
            counts.status = 'partial';
            return true;
          }
          return false;
        };

        // 0. Exact-State Wipe (ONLY when replace_all: true and on initial pass)
        if (replaceAll && !completedSteps.has('wipe_before_restore')) {
          const tablesToWipeInOrder = [
            'revision_reviews',
            'revision_items',
            'preparation_tasks',
            'preparation_plans',
            'error_occurrences',
            'error_logs',
            'mock_results',
            'question_logs',
            'mock_import_jobs',
            'mocks',
            'study_sessions',
            'daily_logs',
            'section_performance',
            'performance_metrics',
            'goals',
            'missions',
            'rewards',
            'xp_transactions',
            'mastery_records',
            'weekly_reports',
            'monthly_reports',
            'audit_records',
            'user_skill_mastery',
            'learning_events',
            'study_materials',
            'current_affairs_items',
            'practice_fingerprints',
            'ai_prep_runs',
            'analytics_interventions',
            'study_timer_sessions'
          ];
          for (const tbl of tablesToWipeInOrder) {
            await db.remove(tbl, '').catch(() => {});
          }
          await db.remove('app_state_store', 'namespace=neq.restore_receipts').catch(() => {});
          completedSteps.add('wipe_before_restore');
        }

        // 1. Full Profile Restoration (every profile column + preserves saved API keys)
        if (!completedSteps.has('profile') && data.profile && typeof data.profile === 'object') {
          const p = data.profile;
          const existingMeta = auth.profile.metadata && typeof auth.profile.metadata === 'object' ? auth.profile.metadata : {};
          const incomingMeta = p.metadata && typeof p.metadata === 'object' ? { ...p.metadata } : {};
          if (!incomingMeta.custom_groq_key && existingMeta.custom_groq_key) incomingMeta.custom_groq_key = existingMeta.custom_groq_key;
          if (!incomingMeta.openrouter_keys && existingMeta.openrouter_keys) incomingMeta.openrouter_keys = existingMeta.openrouter_keys;
          const mergedMeta = { ...existingMeta, ...incomingMeta };
          await db.update('profile', `id=eq.${auth.profile.id}`, {
            aspirant_name: cleanText(p.aspirant_name || auth.profile.aspirant_name, 100),
            target_exam: cleanText(p.target_exam || auth.profile.target_exam || 'CLAT UG 2028', 80),
            target_nlu: cleanText(p.target_nlu || auth.profile.target_nlu, 140),
            target_score: clampFloat(p.target_score ?? auth.profile.target_score, 10, 300),
            timezone: cleanText(p.timezone || auth.profile.timezone || 'Asia/Kolkata', 64),
            rest_days_per_week: clampInt(p.rest_days_per_week ?? auth.profile.rest_days_per_week, 0, 4),
            preferred_entry_mode: ['express', 'standard', 'detailed'].includes(p.preferred_entry_mode)
              ? p.preferred_entry_mode
              : auth.profile.preferred_entry_mode || 'express',
            xp: clampInt(p.xp ?? auth.profile.xp ?? 0, 0, 10000000),
            level: clampInt(p.level ?? auth.profile.level ?? 1, 1, 100),
            arix_shards: clampInt(p.arix_shards ?? auth.profile.arix_shards ?? 25, 0, 10000000),
            mastery_points: clampInt(p.mastery_points ?? auth.profile.mastery_points ?? 0, 0, 10000000),
            active_theme: cleanText(p.active_theme || auth.profile.active_theme || 'THEME_CYBER_NAVY', 64),
            active_avatar: cleanText(p.active_avatar || auth.profile.active_avatar || 'AVATAR_INITIATE', 64),
            active_title: cleanText(p.active_title || auth.profile.active_title || 'Initiate', 80),
            reduced_motion: Boolean(p.reduced_motion ?? auth.profile.reduced_motion ?? false),
            low_power_mode: Boolean(p.low_power_mode ?? auth.profile.low_power_mode ?? false),
            simple_dashboard: Boolean(p.simple_dashboard ?? auth.profile.simple_dashboard ?? false),
            campaign_paused: Boolean(p.campaign_paused ?? auth.profile.campaign_paused ?? false),
            prestige_style: cleanText(p.prestige_style || auth.profile.prestige_style || 'prestige', 40),
            next_offline_task: cleanText(p.next_offline_task ?? auth.profile.next_offline_task ?? '', 240),
            showcase_codes: Array.isArray(p.showcase_codes) ? p.showcase_codes.slice(0, 12) : (auth.profile.showcase_codes || []),
            metadata: mergedMeta,
            updated_at: new Date().toISOString()
          });
          counts.profile_restored = true;
          completedSteps.add('profile');
        }

        // 2. Blueprint Restoration
        let activeBpForRestore = bp;
        if (!completedSteps.has('blueprint') && data.blueprint && Array.isArray(data.blueprint.sections) && data.blueprint.sections.length) {
          const cleaned = data.blueprint.sections.map((s) => ({
            key: cleanText(s.key, 32).toLowerCase(),
            label: cleanText(s.label, 80),
            questions: clampInt(s.questions, 0, 200),
            enabled: s.enabled !== false
          }));
          const tot = cleaned.filter((s) => s.enabled).reduce((a, s) => a + s.questions, 0);
          const updatedBp = await db.update('exam_blueprints', `id=eq.${bp.id}`, {
            name: cleanText(data.blueprint.name || bp.name, 120),
            total_questions: tot,
            positive_mark: clampFloat(data.blueprint.positive_mark ?? 1, 0.25, 10),
            negative_mark: clampFloat(data.blueprint.negative_mark ?? 0.25, 0, 5),
            sections: cleaned,
            updated_at: new Date().toISOString()
          });
          activeBpForRestore = Array.isArray(updatedBp) ? updatedBp[0] || bp : bp;
          counts.blueprint_restored = true;
          completedSteps.add('blueprint');
        }

        // 3. Resumable Sessions Restoration (with FK-safe sessionIdMap)
        const touchedDates = new Set();
        if (!completedSteps.has('sessions') && Array.isArray(data.sessions) && data.sessions.length) {
          const validSessions = [];
          for (const s of data.sessions.slice(0, 5000)) {
            const check = validateSessionInput({ ...s, confirm_duplicate: true }, tz, allowedSecs);
            if (check.valid) {
              const { force_duplicate, confirm_duplicate, ...payload } = check.data;
              validSessions.push({ oldId: s.id ? String(s.id) : null, payload });
            }
          }
          let finishedSessions = true;
          for (let i = cursor.sessions; i < validSessions.length; i += 100) {
            if (checkDeadline(1200)) { finishedSessions = false; break; }
            const chunk = validSessions.slice(i, i + 100);
            const inserted = await db.insert('study_sessions', chunk.map((c) => c.payload));
            const rows = Array.isArray(inserted) ? inserted : [];
            for (let k = 0; k < chunk.length; k++) {
              if (chunk[k].oldId && rows[k]?.id) sessionIdMap.set(chunk[k].oldId, String(rows[k].id));
              touchedDates.add(chunk[k].payload.log_date);
            }
            counts.imported_sessions += chunk.length;
            cursor.sessions = i + chunk.length;
          }
          for (const dt of touchedDates) {
            if (checkDeadline(1000)) { finishedSessions = false; break; }
            await recomputeDailyLog(dt);
          }
          if (finishedSessions) completedSteps.add('sessions');
        } else if (!Array.isArray(data.sessions) || !data.sessions.length) {
          completedSteps.add('sessions');
        }

        // 3b. Restore explicit daily_logs & section_performance (schema-whitelisted)
        if (!counts.partial_deadline_reached && !completedSteps.has('daily_and_section_rollups')) {
          if (Array.isArray(data.daily_logs) && data.daily_logs.length) {
            for (const dl of data.daily_logs.slice(0, 2000)) {
              if (!dl?.log_date) continue;
              try {
                await db.upsert('daily_logs', pickCols('daily_logs', dl), 'log_date');
                counts.imported_daily_logs++;
              } catch (err) { restoreWarnings.push(`daily_logs:${err.message}`); }
            }
          }
          if (Array.isArray(data.section_performance) && data.section_performance.length) {
            for (const sp of data.section_performance.slice(0, 2000)) {
              if (!sp?.period_date || !sp?.section_key) continue;
              try {
                await db.upsert('section_performance', pickCols('section_performance', sp), 'period_date,section_key');
                counts.imported_section_performance++;
              } catch (err) { restoreWarnings.push(`section_performance:${err.message}`); }
            }
          }
          completedSteps.add('daily_and_section_rollups');
        }

        // 4. Resumable Mocks + Mock Results Restoration with FK-Safe mockIdMap
        const mockResultsByOldId = new Map();
        for (const mr of Array.isArray(data.mock_results) ? data.mock_results : []) {
          if (!mr.mock_id) continue;
          if (!mockResultsByOldId.has(mr.mock_id)) mockResultsByOldId.set(mr.mock_id, []);
          mockResultsByOldId.get(mr.mock_id).push(mr);
        }

        if (!counts.partial_deadline_reached && !completedSteps.has('mocks') && Array.isArray(data.mocks) && data.mocks.length) {
          const mockList = data.mocks.slice(0, 500);
          let finishedMocks = true;
          for (let i = cursor.mocks; i < mockList.length; i++) {
            if (checkDeadline(1000)) { finishedMocks = false; break; }
            const m = mockList[i];
            const attachedSections = Array.isArray(m.sections) && m.sections.length
              ? m.sections
              : mockResultsByOldId.get(m.id) || [];
            const check = validateMockInput(
              { ...m, sections: attachedSections },
              tz,
              { blueprint: activeBpForRestore, allowPreCompletedAutopsy: true }
            );
            if (check.valid) {
              const { sections, force_duplicate, confirm_duplicate, ...mockPayload } = check.data;
              const inserted = await db.insert('mocks', mockPayload);
              const mockRow = Array.isArray(inserted) ? inserted[0] : inserted;
              if (m.id && mockRow?.id) mockIdMap.set(String(m.id), String(mockRow.id));
              if (sections.length && mockRow?.id) {
                await db.insert(
                  'mock_results',
                  sections.map((sec) => ({ ...sec, mock_id: mockRow.id })),
                  { returning: false }
                );
              }
              counts.imported_mocks++;
            }
            cursor.mocks = i + 1;
          }
          if (finishedMocks) completedSteps.add('mocks');
        } else if (!Array.isArray(data.mocks) || !data.mocks.length) {
          completedSteps.add('mocks');
        }

        // 5. Resumable Error Logs + Schema-Exact Error Occurrences Restoration
        if (!counts.partial_deadline_reached && !completedSteps.has('errors') && Array.isArray(data.error_logs) && data.error_logs.length) {
          const errList = data.error_logs.slice(0, 2000);
          let finishedErrors = true;
          for (let i = cursor.errors; i < errList.length; i++) {
            if (checkDeadline(900)) { finishedErrors = false; break; }
            const e = errList[i];
            const remappedMockId = e.mock_id ? mockIdMap.get(String(e.mock_id)) || null : null;
            const trueOcc = clampInt(e.occurrence_count ?? e.count ?? 1, 1, 10000);
            const check = validateErrorInput(
              { ...e, mock_id: remappedMockId, occurrence_count: Math.min(10, trueOcc), count: Math.min(10, trueOcc) },
              tz,
              allowedSecs,
              { allowStatus: true }
            );
            if (check.valid) {
              const errPayload = { ...check.data, occurrence_count: trueOcc };
              if (e.session_id) errPayload.session_id = sessionIdMap.get(String(e.session_id)) || null;
              if (Number.isFinite(Number(e.question_number))) errPayload.question_number = clampInt(e.question_number, 1, 500);
              const inserted = await db.insert('error_logs', errPayload);
              const errRow = Array.isArray(inserted) ? inserted[0] : inserted;
              if (e.id && errRow?.id) errorIdMap.set(String(e.id), String(errRow.id));
              counts.imported_errors++;
            }
            cursor.errors = i + 1;
          }
          if (finishedErrors) completedSteps.add('errors');
        } else if (!Array.isArray(data.error_logs) || !data.error_logs.length) {
          completedSteps.add('errors');
        }

        // Exact error_occurrences schema: error_log_id, occurred_on, source_name, note
        if (!counts.partial_deadline_reached && !completedSteps.has('error_occurrences') && Array.isArray(data.error_occurrences) && data.error_occurrences.length) {
          const occList = data.error_occurrences.slice(0, 5000);
          const validOccs = [];
          for (const occ of occList.slice(cursor.error_occurrences)) {
            const newErrId = occ.error_log_id ? errorIdMap.get(String(occ.error_log_id)) : null;
            if (!newErrId) continue;
            validOccs.push({
              error_log_id: newErrId,
              occurred_on: occ.occurred_on || todayDate,
              source_name: cleanText(occ.source_name || occ.source_type || 'Practice', 120),
              note: cleanText(occ.note || '', 400)
            });
          }
          if (validOccs.length) {
            await db.insert('error_occurrences', validOccs, { returning: false });
            counts.imported_error_occurrences += validOccs.length;
          }
          cursor.error_occurrences = occList.length;
          completedSteps.add('error_occurrences');
        } else if (!Array.isArray(data.error_occurrences) || !data.error_occurrences.length) {
          completedSteps.add('error_occurrences');
        }

        // 6. Goals, Rewards, Missions, Weekly Claims, App State (AI Chat Histories), XP, Mastery, Reports & Audit Records
        if (!counts.partial_deadline_reached && !completedSteps.has('metadata_tables')) {
          if (Array.isArray(data.goals) && data.goals.length) {
            const validGoals = data.goals
              .slice(0, 100)
              .map((g) => ({
                title: cleanText(g.title, 140),
                metric_type: cleanText(g.metric_type, 40) || 'net_score',
                target_value: clampFloat(g.target_value ?? 100, 1, 100000),
                current_value: clampFloat(g.current_value ?? 0, 0, 100000),
                target_date: g.target_date || null,
                status: ['active', 'completed', 'paused'].includes(g.status) ? g.status : 'active'
              }))
              .filter((g) => g.title);
            if (validGoals.length) {
              await db.insert('goals', validGoals, { returning: false });
              counts.imported_goals = validGoals.length;
            }
          }

          for (const r of (Array.isArray(data.unlocked_rewards) ? data.unlocked_rewards : []).slice(0, 100)) {
            const code = cleanText(r.reward_code, 64);
            if (!code) continue;
            await db.upsert(
              'rewards',
              {
                reward_code: code,
                name: cleanText(r.name || code, 100),
                reward_type: cleanText(r.reward_type || 'Trophy', 60),
                rarity: ['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'].includes(r.rarity) ? r.rarity : 'Common',
                equipped: Boolean(r.equipped)
              },
              'reward_code'
            );
            counts.imported_rewards++;
          }

          for (const ms of (Array.isArray(data.missions) ? data.missions : []).slice(0, 100)) {
            const mk = cleanText(ms.mission_key, 80);
            if (!mk) continue;
            try {
              await db.upsert(
                'missions',
                {
                  mission_key: mk,
                  mission_type: cleanText(ms.mission_type || 'weekly_quest', 40),
                  title: cleanText(ms.title || mk, 120),
                  domain: cleanText(ms.domain || 'Weekly Quest', 60),
                  requirement: cleanText(ms.requirement || '', 240),
                  reward_shards: clampInt(ms.reward_shards ?? 0, 0, 10000),
                  reward_mastery: clampInt(ms.reward_mastery ?? 0, 0, 10000),
                  status: cleanText(ms.status || 'completed', 30),
                  completed_at: ms.completed_at || null
                },
                'mission_key'
              );
              counts.imported_missions++;
            } catch (err) { restoreWarnings.push(`missions:${err.message}`); }
          }

          for (const wc of (Array.isArray(data.weekly_claims) ? data.weekly_claims : []).slice(0, 300)) {
            if (!wc?.state_key) continue;
            try {
              await db.upsert(
                'app_state_store',
                {
                  namespace: 'weekly_claims',
                  state_key: cleanText(wc.state_key, 120),
                  data: wc.data || {},
                  updated_at: wc.updated_at || new Date().toISOString()
                },
                'namespace,state_key'
              );
              counts.imported_weekly_claims++;
            } catch (err) { restoreWarnings.push(`weekly_claims:${err.message}`); }
          }

          // Restore ALL app_state_items (AI Analyst chat history, AI Tutor chat history, sync_receipts, etc.)
          for (const item of (Array.isArray(data.app_state_items) ? data.app_state_items : []).slice(0, 2000)) {
            if (!item?.namespace || !item?.state_key || item.namespace === 'restore_receipts') continue;
            try {
              await db.upsert(
                'app_state_store',
                {
                  namespace: cleanText(item.namespace, 80),
                  state_key: cleanText(item.state_key, 140),
                  data: item.data !== undefined ? item.data : {},
                  updated_at: item.updated_at || new Date().toISOString()
                },
                'namespace,state_key'
              );
              counts.imported_app_state++;
            } catch (err) { restoreWarnings.push(`app_state_store:${err.message}`); }
          }

          if (Array.isArray(data.xp_transactions) && data.xp_transactions.length) {
            const xpBatch = data.xp_transactions.slice(0, 2000).map((tx) => ({
              tx_date: tx.tx_date || todayDate,
              activity_type: cleanText(tx.activity_type || 'restored', 60),
              xp_amount: clampInt(tx.xp_amount ?? tx.xp_delta ?? 0, -10000, 10000),
              shards_amount: clampInt(tx.shards_amount ?? tx.shards_delta ?? 0, -10000, 10000),
              reference_id: cleanText(tx.reference_id || '', 120) || null,
              note: cleanText(tx.note || 'Restored from backup', 240)
            }));
            if (xpBatch.length) {
              try {
                await db.insert('xp_transactions', xpBatch, { returning: false });
                counts.imported_xp_transactions = xpBatch.length;
              } catch (err) { restoreWarnings.push(`xp_transactions:${err.message}`); }
            }
          }

          if (Array.isArray(data.mastery_records) && data.mastery_records.length) {
            const mBatch = data.mastery_records.slice(0, 1000).map((mr) => ({
              recorded_date: mr.recorded_date || todayDate,
              mastery_points: clampInt(mr.mastery_points ?? mr.points ?? 0, 0, 10000),
              evidence_summary: cleanText(mr.evidence_summary || mr.evidence || mr.category || 'Restored from backup', 240),
              reference_id: cleanText(mr.reference_id || '', 120) || null
            }));
            if (mBatch.length) {
              try {
                await db.insert('mastery_records', mBatch, { returning: false });
                counts.imported_mastery_records = mBatch.length;
              } catch (err) { restoreWarnings.push(`mastery_records:${err.message}`); }
            }
          }

          // Exact weekly_reports schema: week_start, summary_markdown, metrics_snapshot
          for (const wr of (Array.isArray(data.weekly_reports) ? data.weekly_reports : []).slice(0, 100)) {
            if (!wr?.week_start) continue;
            try {
              await db.insert('weekly_reports', {
                week_start: wr.week_start,
                summary_markdown: cleanText(wr.summary_markdown || wr.ai_briefing || '', 16000),
                metrics_snapshot: wr.metrics_snapshot || wr.summary || {}
              }, { returning: false });
              counts.imported_reports++;
            } catch (err) { restoreWarnings.push(`weekly_reports:${err.message}`); }
          }

          // Exact monthly_reports schema: report_month, summary_markdown, metrics_snapshot
          for (const mr of (Array.isArray(data.monthly_reports) ? data.monthly_reports : []).slice(0, 60)) {
            const rMonth = cleanText(mr?.report_month || mr?.month_key || '', 20);
            if (!rMonth) continue;
            try {
              await db.insert('monthly_reports', {
                report_month: rMonth,
                summary_markdown: cleanText(mr.summary_markdown || mr.ai_debrief || '', 16000),
                metrics_snapshot: mr.metrics_snapshot || mr.summary || {}
              }, { returning: false });
              counts.imported_reports++;
            } catch (err) { restoreWarnings.push(`monthly_reports:${err.message}`); }
          }

          if (Array.isArray(data.audit_records) && data.audit_records.length) {
            const aBatch = data.audit_records.slice(0, 500).map((ar) => ({
              entity_type: cleanText(ar.entity_type || 'system', 40),
              entity_id: cleanText(ar.entity_id || 'restored', 80),
              action: cleanText(ar.action || 'restored', 40),
              summary: cleanText(ar.summary || ar.details || '', 300),
              diff: ar.diff || {}
            }));
            if (aBatch.length) {
              try {
                await db.insert('audit_records', aBatch, { returning: false });
                counts.imported_audit_records = aBatch.length;
              } catch (err) { restoreWarnings.push(`audit_records:${err.message}`); }
            }
          }

          if (Array.isArray(data.performance_metrics) && data.performance_metrics.length) {
            const pmBatch = data.performance_metrics.slice(0, 2000).map((pm) => pickCols('performance_metrics', pm)).filter((r) => r.snapshot_date);
            if (pmBatch.length) {
              try {
                await db.insert('performance_metrics', pmBatch, { returning: false });
              } catch (err) { restoreWarnings.push(`performance_metrics:${err.message}`); }
            }
          }

          completedSteps.add('metadata_tables');
        }

        // 7. V9 Complete Schema-Strict Restoration
        if (!counts.partial_deadline_reached && !completedSteps.has('v9_tables')) {
          // 7a. Mock Import Jobs (before question_logs so import_job_id can be remapped)
          if (Array.isArray(data.mock_import_jobs) && data.mock_import_jobs.length) {
            for (const j of data.mock_import_jobs.slice(0, 500)) {
              const row = pickCols('mock_import_jobs', j);
              if (row.mock_id) row.mock_id = mockIdMap.get(String(row.mock_id)) || null;
              try {
                const inserted = await db.insert('mock_import_jobs', row);
                const jRow = Array.isArray(inserted) ? inserted[0] : inserted;
                if (j.id && jRow?.id) importJobIdMap.set(String(j.id), String(jRow.id));
              } catch (err) { restoreWarnings.push(`mock_import_jobs:${err.message}`); }
            }
          }

          // 7b. Question Logs (FK-safe session_id, mock_id, error_log_id, import_job_id)
          if (Array.isArray(data.question_logs) && data.question_logs.length) {
            const qBatch = data.question_logs.slice(0, 5000).map((q) => {
              const row = pickCols('question_logs', q);
              if (row.session_id) row.session_id = sessionIdMap.get(String(row.session_id)) || null;
              if (row.mock_id) row.mock_id = mockIdMap.get(String(row.mock_id)) || null;
              if (row.error_log_id) row.error_log_id = errorIdMap.get(String(row.error_log_id)) || null;
              if (row.import_job_id) row.import_job_id = importJobIdMap.get(String(row.import_job_id)) || null;
              return row;
            });
            for (let i = 0; i < qBatch.length; i += 200) {
              try {
                await db.insert('question_logs', qBatch.slice(i, i + 200), { returning: false });
                counts.imported_question_logs += Math.min(200, qBatch.length - i);
              } catch (err) { restoreWarnings.push(`question_logs:${err.message}`); }
            }
          }

          // 7c. User Skill Mastery
          if (Array.isArray(data.user_skill_mastery) && data.user_skill_mastery.length) {
            for (const sm of data.user_skill_mastery.slice(0, 500)) {
              if (!sm?.skill_key) continue;
              try {
                await db.upsert('user_skill_mastery', pickCols('user_skill_mastery', sm), 'skill_key');
                counts.imported_skill_mastery++;
              } catch (err) { restoreWarnings.push(`user_skill_mastery:${err.message}`); }
            }
          }

          // 7d. Revision Items + Reviews (FK-safe revItemIdMap & mock_id)
          if (Array.isArray(data.revision_items) && data.revision_items.length) {
            for (const ri of data.revision_items.slice(0, 2000)) {
              const row = pickCols('revision_items', ri);
              if (row.mock_id) row.mock_id = mockIdMap.get(String(row.mock_id)) || null;
              if (row.question_log_id) row.question_log_id = null;
              try {
                const inserted = await db.insert('revision_items', row);
                const riRow = Array.isArray(inserted) ? inserted[0] : inserted;
                if (ri.id && riRow?.id) revItemIdMap.set(String(ri.id), String(riRow.id));
                if (riRow) counts.imported_revision_items++;
              } catch (err) { restoreWarnings.push(`revision_items:${err.message}`); }
            }
          }
          if (Array.isArray(data.revision_reviews) && data.revision_reviews.length) {
            const rrBatch = [];
            for (const rr of data.revision_reviews.slice(0, 5000)) {
              const newItemId = rr.revision_item_id ? revItemIdMap.get(String(rr.revision_item_id)) : null;
              if (!newItemId) continue;
              rrBatch.push({ ...pickCols('revision_reviews', rr), revision_item_id: newItemId });
            }
            for (let i = 0; i < rrBatch.length; i += 200) {
              try {
                await db.insert('revision_reviews', rrBatch.slice(i, i + 200), { returning: false });
                counts.imported_revision_reviews += Math.min(200, rrBatch.length - i);
              } catch (err) { restoreWarnings.push(`revision_reviews:${err.message}`); }
            }
          }

          // 7e. Preparation Plans + Tasks (FK-safe planIdMap)
          if (Array.isArray(data.preparation_plans) && data.preparation_plans.length) {
            for (const pl of data.preparation_plans.slice(0, 500)) {
              if (!pl?.plan_date) continue;
              try {
                const inserted = await db.upsert('preparation_plans', pickCols('preparation_plans', pl), 'plan_date');
                const plRow = Array.isArray(inserted) ? inserted[0] : inserted;
                if (pl.id && plRow?.id) planIdMap.set(String(pl.id), String(plRow.id));
                if (plRow) counts.imported_plans++;
              } catch (err) { restoreWarnings.push(`preparation_plans:${err.message}`); }
            }
          }
          if (Array.isArray(data.preparation_tasks) && data.preparation_tasks.length) {
            const ptBatch = data.preparation_tasks.slice(0, 2000).map((t) => {
              const row = pickCols('preparation_tasks', t);
              if (row.plan_id) row.plan_id = planIdMap.get(String(row.plan_id)) || null;
              return row;
            });
            for (let i = 0; i < ptBatch.length; i += 200) {
              try {
                await db.insert('preparation_tasks', ptBatch.slice(i, i + 200), { returning: false });
                counts.imported_tasks += Math.min(200, ptBatch.length - i);
              } catch (err) { restoreWarnings.push(`preparation_tasks:${err.message}`); }
            }
          }

          // 7f. Study Materials, Current Affairs, Practice Fingerprints, Learning Events, AI Prep Runs
          if (Array.isArray(data.study_materials) && data.study_materials.length) {
            const smBatch = data.study_materials.slice(0, 500).map((m) => pickCols('study_materials', m));
            try {
              await db.insert('study_materials', smBatch, { returning: false });
              counts.imported_study_materials = smBatch.length;
            } catch (err) { restoreWarnings.push(`study_materials:${err.message}`); }
          }
          if (Array.isArray(data.current_affairs_items) && data.current_affairs_items.length) {
            const caBatch = data.current_affairs_items.slice(0, 500).map((c) => pickCols('current_affairs_items', c));
            try {
              await db.insert('current_affairs_items', caBatch, { returning: false });
              counts.imported_current_affairs = caBatch.length;
            } catch (err) { restoreWarnings.push(`current_affairs_items:${err.message}`); }
          }
          if (Array.isArray(data.practice_fingerprints) && data.practice_fingerprints.length) {
            for (const f of data.practice_fingerprints.slice(0, 2000)) {
              const row = pickCols('practice_fingerprints', f);
              if (!row.passage_hash) continue;
              try {
                await db.upsert('practice_fingerprints', row, 'passage_hash');
                counts.imported_practice_fingerprints++;
              } catch (err) { restoreWarnings.push(`practice_fingerprints:${err.message}`); }
            }
          }
          if (Array.isArray(data.learning_events) && data.learning_events.length) {
            const leBatch = data.learning_events.slice(0, 5000).map((ev) => pickCols('learning_events', ev));
            for (let i = 0; i < leBatch.length; i += 200) {
              try {
                await db.insert('learning_events', leBatch.slice(i, i + 200), { returning: false });
                counts.imported_learning_events += Math.min(200, leBatch.length - i);
              } catch (err) { restoreWarnings.push(`learning_events:${err.message}`); }
            }
          }
          if (Array.isArray(data.ai_prep_runs) && data.ai_prep_runs.length) {
            const arBatch = data.ai_prep_runs.slice(0, 500).map((r) => pickCols('ai_prep_runs', r));
            try {
              await db.insert('ai_prep_runs', arBatch, { returning: false });
            } catch (err) { restoreWarnings.push(`ai_prep_runs:${err.message}`); }
          }

          completedSteps.add('v9_tables');
        }

        if (!completedSteps.has('v10_analytics_tables') && !checkDeadline(700)) {
          for (const iv of (Array.isArray(data.analytics_interventions) ? data.analytics_interventions : []).slice(0, 500)) {
            if (!iv?.title) continue;
            try {
              await db.insert('analytics_interventions', pickCols('analytics_interventions', iv), { returning: false });
            } catch (err) { restoreWarnings.push(`analytics_interventions:${err.message}`); }
          }
          for (const ts of (Array.isArray(data.study_timer_sessions) ? data.study_timer_sessions : []).slice(0, 2000)) {
            if (!ts?.started_at) continue;
            try {
              await db.insert('study_timer_sessions', pickCols('study_timer_sessions', ts), { returning: false });
            } catch (err) { restoreWarnings.push(`study_timer_sessions:${err.message}`); }
          }
          completedSteps.add('v10_analytics_tables');
        }

        if (backupId) {
          await db.upsert(
            'app_state_store',
            {
              namespace: 'restore_receipts',
              state_key: backupId,
              data: {
                status: counts.status,
                cursor,
                completedSteps: [...completedSteps],
                sessionIdMap: Object.fromEntries(sessionIdMap.entries()),
                mockIdMap: Object.fromEntries(mockIdMap.entries()),
                errorIdMap: Object.fromEntries(errorIdMap.entries()),
                revItemIdMap: Object.fromEntries(revItemIdMap.entries()),
                planIdMap: Object.fromEntries(planIdMap.entries()),
                importJobIdMap: Object.fromEntries(importJobIdMap.entries()),
                counts
              },
              updated_at: new Date().toISOString()
            },
            'namespace,state_key'
          ).catch(() => {});
        }

        await logAudit(
          'import',
          backupId || 'full_backup',
          counts.status === 'partial' ? 'import_partial' : 'import',
          `Restore (${counts.status}${replaceAll ? ', exact-replace' : ''}): ${counts.imported_sessions} sessions, ${counts.imported_mocks} mocks, ${counts.imported_errors} errors, ${counts.imported_error_occurrences} occurrences, ${counts.imported_question_logs} Q-logs, ${counts.imported_revision_items} cards, ${counts.imported_study_materials} materials, ${counts.imported_app_state} chats/state`
        );
        await redis.invalidateAnalyticsCache();
        return sendJson(res, counts.status === 'partial' ? 202 : 200, {
          ...counts,
          restore_warnings: restoreWarnings.slice(0, 20),
          backup_id: backupId || null,
          resumable: counts.status === 'partial'
        });
      }

      // Bug 4 Fix: Idempotent, Integrity-Checked Offline Sync with persistent client_id receipts
      if (pathname === '/api/sync' && method === 'POST') {
        const body = await parseBody(req);
        const queue = Array.isArray(body.queue) ? body.queue : [];
        const bp = await getActiveBlueprint();
        const allowedSecs = (bp.sections || []).map((s) => s.key);
        const batch = queue.slice(0, 50);

        const syncedIds = [];
        const deduplicatedIds = [];
        const failedItems = [];
        const touchedDates = new Set();

        const [existingReceipts, allDailyLogs] = await Promise.all([
          db.select('app_state_store', 'namespace=eq.sync_receipts&limit=2000').catch(() => []),
          db.select('daily_logs', 'order=log_date.desc&limit=120').catch(() => [])
        ]);
        const committedSet = new Set(existingReceipts.map((r) => r.state_key));

        for (let i = 0; i < batch.length; i++) {
          const item = batch[i];
          const clientId = cleanText(item?.client_id || `idx_${i}`, 96);
          if (committedSet.has(clientId)) {
            syncedIds.push(clientId);
            deduplicatedIds.push(clientId);
            continue;
          }
          try {
            if (item?.type === 'session') {
              const v = validateSessionInput({ ...item.payload, force_duplicate: true }, tz, allowedSecs);
              if (!v.valid) {
                failedItems.push({ client_id: clientId, error: v.errors.join(' ') });
                continue;
              }
              const { force_duplicate, confirm_duplicate, ...p } = v.data;
              const existingDaySessions = await db.select('study_sessions', `log_date=eq.${p.log_date}`);
              const integrity = evaluateSessionIntegrity({
                incoming: { ...p, force_duplicate: Boolean(force_duplicate) },
                recentSessionsSameDay: existingDaySessions,
                allDailyLogs,
                tz
              });
              if (!integrity.ok) {
                failedItems.push({ client_id: clientId, error: integrity.message || integrity.code || 'Session integrity check failed.' });
                continue;
              }
              await db.insert('study_sessions', p);
              touchedDates.add(p.log_date);
              await db.upsert(
                'app_state_store',
                { namespace: 'sync_receipts', state_key: clientId, data: { type: 'session', log_date: p.log_date }, updated_at: new Date().toISOString() },
                'namespace,state_key'
              ).catch(() => {});
              committedSet.add(clientId);
              syncedIds.push(clientId);
            } else if (item?.type === 'error') {
              const v = validateErrorInput(item.payload, tz, allowedSecs);
              if (!v.valid) {
                failedItems.push({ client_id: clientId, error: v.errors.join(' ') });
                continue;
              }
              await db.insert('error_logs', v.data);
              await db.upsert(
                'app_state_store',
                { namespace: 'sync_receipts', state_key: clientId, data: { type: 'error', code: v.data.primary_error_code }, updated_at: new Date().toISOString() },
                'namespace,state_key'
              ).catch(() => {});
              committedSet.add(clientId);
              syncedIds.push(clientId);
            } else {
              failedItems.push({ client_id: clientId, error: `Unsupported offline item type: ${item?.type}` });
            }
          } catch (err) {
            failedItems.push({ client_id: clientId, error: String(err?.message || 'Insert failed') });
          }
        }

        for (const dt of touchedDates) await recomputeDailyLog(dt);
        if (syncedIds.length > 0) await redis.invalidateAnalyticsCache();
        return sendJson(res, 200, {
          synced: syncedIds.length,
          synced_ids: syncedIds,
          deduplicated_ids: deduplicatedIds,
          failed_items: failedItems,
          remaining_unprocessed: Math.max(0, queue.length - batch.length)
        });
      }

      // V11 Preparation Operating System Routes
      if (pathname.startsWith('/api/v11/')) {
        const v11Handled = await handleV11Routes({
          req,
          res,
          pathname,
          method,
          db,
          redis,
          tz,
          parseBody,
          sendJson,
          logAudit
        });
        if (v11Handled !== false) return v11Handled;
      }

      // V9 Complete Adaptive AI Preparation System Routes
      const v9Handled = await handleV9Routes({
        req,
        res,
        pathname,
        method,
        db,
        redis,
        auth,
        tz,
        parseBody,
        sendJson,
        logAudit,
        getActiveBlueprint,
        awardXpAndShards,
        recomputeDailyLog,
        requestDeadlineMs
      });
      if (v9Handled !== null) return v9Handled;

      return sendJson(res, 404, { error: `Unknown endpoint: ${method} ${pathname}` });
    } catch (err) {
      const safeMsg = String(err?.message || 'Internal server error')
        .replace(/gsk_[A-Za-z0-9_-]+/g, '[REDACTED]').replace(/sk-or-[A-Za-z0-9_-]+/g, '[REDACTED]')
        .replace(/sb_secret_[A-Za-z0-9_-]+/g, '[REDACTED]')
        .replace(/gQAA[A-Za-z0-9_-]+/g, '[REDACTED]');
      return sendJson(res, err?.status && err.status >= 400 && err.status < 600 ? err.status : 500, {
        error: safeMsg
      });
    }
  };
}

export default createHandler();
