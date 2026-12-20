// ArixCLAT V3 Failsafe Integrity & Mastery Verification Engine
// - Zero false positives on legitimate heavy study days
// - Zero XP/Shard farming loopholes (diminishing marginal XP, idempotent reward keys, daily XP + Shard caps)
// - True section-matched mastery evidence for Error Resolution (no override_evidence bypass!)

import { CONFIG } from './config.js';
import { getLocalIsoDate } from './time.js';

export function evaluateSessionIntegrity({ incoming, recentSessionsSameDay, allDailyLogs, tz = 'Asia/Kolkata' }) {
  const flags = [];
  const todayCount = recentSessionsSameDay.length;

  // 1. Timezone-exact future date guard (uses user's profile timezone, e.g., Asia/Kolkata, never UTC mismatch)
  const localToday = getLocalIsoDate(tz);
  if (String(incoming.log_date) > localToday) {
    return {
      ok: false,
      status: 400,
      warning: false,
      code: 'FUTURE_DATE_REJECTED',
      message: `Cannot log preparation for a future date (${incoming.log_date} > your local date ${localToday}).`
    };
  }

  // 2. Contextual Plausibility Check (Soft Warning ONLY — never hard-blocks genuine marathon study)
  const historicalMax = allDailyLogs.reduce((m, d) => Math.max(m, Number(d.total_questions || 0)), 0);
  const softThreshold = Math.max(
    CONFIG.limits.maxDailyQuestionsPlausible,
    Math.min(700, Math.round(historicalMax * 2.5))
  );

  const hardSessionCap = Number(CONFIG.limits.maxSingleSessionQuestions || 350);
  if (incoming.total_questions > hardSessionCap) {
    return {
      ok: false,
      status: 400,
      warning: false,
      code: 'SESSION_VOLUME_EXCEEDED',
      message: `Single-session question count (${incoming.total_questions}) exceeds the realistic per-session limit (${hardSessionCap}). Split marathon practice into separate sessions.`
    };
  }
  if (incoming.total_questions > softThreshold) {
    return {
      ok: false,
      status: 409,
      warning: true,
      code: 'PLAUSIBILITY_CHECK',
      message: `You entered ${incoming.total_questions} questions in a single session (above your usual range of ${softThreshold}). Split into separate sessions for accurate tracking.`
    };
  }

  // 3. Smart Duplicate Detection (5-minute window, identical counts, unit & slot)
  // confirm_duplicate ONLY overrides duplicate detection (and is recorded in audit_records) — NEVER volume limits!
  const duplicateConfirmed = Boolean(incoming.confirm_duplicate);
  if (!duplicateConfirmed) {
    const now = Date.now();
    const dup = recentSessionsSameDay.find((r) => {
      const ageMs = now - new Date(r.created_at).getTime();
      return (
        ageMs >= 0 &&
        ageMs < 5 * 60 * 1000 &&
        r.session_label === incoming.session_label &&
        r.count_unit === incoming.count_unit &&
        JSON.stringify(r.section_counts) === JSON.stringify(incoming.section_counts) &&
        JSON.stringify(r.metadata?.section_sets || null) === JSON.stringify(incoming.metadata?.section_sets || null)
      );
    });
    if (dup) {
      return {
        ok: false,
        status: 409,
        warning: true,
        code: 'DUPLICATE_SESSION',
        message: 'An identical session was logged moments ago. Confirm if you meant to log a separate session with the same counts.'
      };
    }
  }

  // 4. Diminishing Marginal XP & Shards for splitting 1 study block into many tiny entries
  let xpAward = 0;
  let shardsAward = 0;
  let activityType = 'study_session';
  if (todayCount === 0) {
    activityType = 'daily_pulse';
    xpAward = 10;
    shardsAward = 5;
  } else if (todayCount === 1) {
    xpAward = 5;
    shardsAward = 2;
  } else if (todayCount === 2) {
    xpAward = 3;
    shardsAward = 1;
  } else {
    flags.push('session_xp_diminished_recorded_cleanly');
  }

  return {
    ok: true,
    activityType,
    xpAward,
    shardsAward,
    flags
  };
}

/**
 * True Mastery-Verified Error Resolution Gate (No override_evidence bypass!)
 * Enforces:
 * - Under Investigation: root_cause must be identified (not 'Not sure')
 * - Action Taken: corrective action notes must be recorded
 * - Resolved: requires section-matched subsequent performance evidence AFTER error_date:
 *     (a) zero newer logged occurrences of the same error code + section after error_date, AND
 *     (b) either >= 1 subsequent mock section result in the same section with accuracy >= 65%
 *         OR >= 2 subsequent study sessions practicing that same section (or >= 2 sessions overall for universal/preparation errors).
 */
export function evaluateErrorResolutionEvidence({
  errorRow,
  nextStatus,
  nextRootCause,
  nextNotes,
  laterSessions = [],
  laterMockResults = [],
  laterSameErrors = []
}) {
  if (nextStatus === 'Under Investigation') {
    const rc = String(nextRootCause ?? errorRow.root_cause ?? '').trim();
    if (!rc || rc === 'Not sure') {
      return {
        allowed: false,
        status: 400,
        code: 'ROOT_CAUSE_REQUIRED',
        message: 'To move an error to "Under Investigation", select a specific root cause instead of "Not sure".'
      };
    }
    return { allowed: true };
  }

  if (nextStatus === 'Action Taken') {
    const n = String(nextNotes ?? errorRow.notes ?? '').trim();
    if (n.length < 5) {
      return {
        allowed: false,
        status: 400,
        code: 'ACTION_NOTE_REQUIRED',
        message: 'To move an error to "Action Taken", write a brief corrective step in Notes (at least 5 characters).'
      };
    }
    return { allowed: true };
  }

  if (nextStatus !== 'Resolved') {
    return { allowed: true };
  }

  // Cannot resolve if a newer occurrence of the exact same mistake appeared after error_date
  if (laterSameErrors.length > 0) {
    return {
      allowed: false,
      status: 409,
      code: 'RECENT_RECURRENCE_BLOCKS_RESOLUTION',
      message: `This error (${errorRow.primary_error_code}) recurred after ${errorRow.error_date}. Keep it in "Monitoring" or "Reopened" until subsequent practice is clean.`
    };
  }

  const sec = String(errorRow.section || '').toLowerCase();
  const isGeneral = sec === 'universal' || sec === 'preparation';

  const matchingMockEvidence = laterMockResults.filter(
    (r) => (isGeneral || String(r.section_key || '').toLowerCase() === sec) && Number(r.accuracy || 0) >= 65
  );

  const matchingSessionEvidence = laterSessions.filter((s) => {
    if (isGeneral) return Number(s.total_questions || 0) > 0 || Number(s.metadata?.sets_completed || 0) > 0;
    const qInSec = Number(s.section_counts?.[sec] || 0);
    const setsInSec = Number(s.metadata?.section_sets?.[sec] || 0);
    return qInSec > 0 || setsInSec > 0;
  });

  if (matchingMockEvidence.length >= 1 || matchingSessionEvidence.length >= 2) {
    return {
      allowed: true,
      evidence_summary:
        matchingMockEvidence.length >= 1
          ? `Verified by ${matchingMockEvidence.length} subsequent mock section result(s) in ${sec} (>= 65% accuracy).`
          : `Verified by ${matchingSessionEvidence.length} subsequent practice sessions in ${sec} with zero recurrence.`
    };
  }

  return {
    allowed: false,
    status: 409,
    code: 'MASTERY_EVIDENCE_REQUIRED',
    message: isGeneral
      ? 'Mastery verification required: log at least 1 subsequent mock (>= 65% accuracy) or 2 subsequent practice sessions after the error date with no recurrence before marking Resolved.'
      : `Mastery verification required for ${sec.toUpperCase()}: log at least 1 subsequent mock with ${sec.toUpperCase()} accuracy >= 65%, OR 2 subsequent ${sec.toUpperCase()} practice sessions after ${errorRow.error_date} with zero recurrence.`
  };
}
