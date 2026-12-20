// Timezone-Consistent Date & Week Utilities (Default: Asia/Kolkata)
// Ensures daily caps, streaks, weekly quests, and default log dates match the aspirant's local calendar day.

export function safeTimeZone(tz) {
  const candidate = typeof tz === 'string' && tz.trim() ? tz.trim() : 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'Asia/Kolkata';
  }
}

export function getLocalIsoDate(tz = 'Asia/Kolkata', date = new Date()) {
  const zone = safeTimeZone(tz);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value || '2027';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

export function getLocalIsoDateDaysAgo(daysAgo, tz = 'Asia/Kolkata', refDate = new Date()) {
  const todayStr = getLocalIsoDate(tz, refDate);
  const dt = new Date(`${todayStr}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - Number(daysAgo || 0));
  return dt.toISOString().slice(0, 10);
}

export function getLocalMonthKey(tz = 'Asia/Kolkata', date = new Date()) {
  return getLocalIsoDate(tz, date).slice(0, 7);
}

export function getLocalWeekKey(tz = 'Asia/Kolkata', date = new Date()) {
  const iso = getLocalIsoDate(tz, date);
  const dt = new Date(`${iso}T12:00:00Z`);
  const day = dt.getUTCDay() || 7; // Mon=1 .. Sun=7
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
