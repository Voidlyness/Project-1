// Pure calculations: no DOM, no storage. Dates are local "YYYY-MM-DD" strings.

export const toDateStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const toUTC = (s) => Date.parse(`${s}T00:00:00Z`);
export const isDate = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s)) &&
  new Date(toUTC(s)).toISOString().startsWith(s);
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
export const addDays = (s, n) => new Date(toUTC(s) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (s) => new Date(toUTC(s)).getUTCDay(); // 0 = Sunday
export const weekStart = (s) => addDays(s, -((weekday(s) + 6) % 7)); // Monday

// Accepts "88.4" and "88,4". Returns null for anything else.
export function parseNumber(text) {
  const t = String(text).trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

export const bmi = (kg, cm) => kg / (cm / 100) ** 2;
export function bmiCategory(v) {
  if (v < 18.5) return 'Underweight';
  if (v < 25) return 'Healthy range';
  if (v < 30) return 'Overweight';
  return 'Obese';
}
export const healthyRange = (cm) => ({
  min: 18.5 * (cm / 100) ** 2,
  max: 25 * (cm / 100) ** 2,
});

// Each weigh-in with the mean of all weigh-ins in the 7 days ending on it.
export function weightSeries(weights) {
  const dates = Object.keys(weights).sort();
  return dates.map((date) => {
    const near = dates.filter((d) => d <= date && daysBetween(d, date) < 7);
    return { date, kg: weights[date], avg: near.reduce((t, d) => t + weights[d], 0) / near.length };
  });
}

// Days in the Monday-to-Sunday week of `today` on which sweets were eaten.
export function treatDays(days, today) {
  const from = weekStart(today);
  return Object.entries(days).filter(([d, v]) => d >= from && d <= today && v.ate > 0).length;
}

// For each situation: days logged, and days on which sweets were eaten.
export function patterns(days) {
  const all = Object.values(days);
  const row = (label, test) => {
    const hit = all.filter(test);
    return { label, total: hit.length, ate: hit.filter((d) => d.ate > 0).length };
  };
  return [
    row('Work, someone brought sweets', (d) => d.work && d.offered),
    row('Work, nobody did', (d) => d.work && !d.offered),
    row('Day off, someone brought sweets', (d) => !d.work && d.offered),
    row('Day off, nobody did', (d) => !d.work && !d.offered),
  ];
}

const inRange = (n, lo, hi) => typeof n === 'number' && n >= lo && n <= hi;
export const validWeight = (n) => inRange(n, 30, 300);
export const validHeight = (n) => inRange(n, 120, 230);

// Returns a clean copy of saved or imported data, or null if it is not ours.
export function cleanData(raw) {
  const p = raw?.profile;
  if (raw?.version !== 1 || !p || !validHeight(p.heightCm) || !validWeight(p.startKg) || !isDate(p.startDate)) return null;
  if (!raw.weights || !raw.days || !Array.isArray(p.workDays)) return null;
  const weights = {};
  for (const [d, kg] of Object.entries(raw.weights)) if (isDate(d) && validWeight(kg)) weights[d] = kg;
  const days = {};
  for (const [d, v] of Object.entries(raw.days)) {
    if (isDate(d) && v && typeof v.work === 'boolean' && typeof v.offered === 'boolean' && [0, 1, 2].includes(v.ate))
      days[d] = { work: v.work, offered: v.offered, ate: v.ate };
  }
  return {
    version: 1,
    profile: {
      heightCm: p.heightCm,
      startKg: p.startKg,
      startDate: p.startDate,
      goalKg: validWeight(p.goalKg) ? p.goalKg : null,
      budget: Number.isInteger(p.budget) && inRange(p.budget, 0, 7) ? p.budget : 3,
      workDays: p.workDays.filter((n) => Number.isInteger(n) && inRange(n, 0, 6)),
      reason: typeof p.reason === 'string' ? p.reason.slice(0, 200) : '',
    },
    weights,
    days,
  };
}
