// Pure calculations: no DOM, no storage. Dates are local "YYYY-MM-DD" strings.

export const toDateStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const toUTC = (s) => Date.parse(`${s}T00:00:00Z`);
export const isDate = (s) =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s)) &&
  new Date(toUTC(s)).toISOString().startsWith(s);
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
export const addDays = (s, n) => new Date(toUTC(s) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (s) => new Date(toUTC(s)).getUTCDay(); // 0 = Sunday
export const weekStart = (s) => addDays(s, -((weekday(s) + 6) % 7)); // Monday
export const monthStart = (s) => `${s.slice(0, 7)}-01`;
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

// ---------- reading what was typed ----------
// Accepts "88.4" and "88,4". Returns null for anything else.
export function parseNumber(text) {
  const t = String(text).trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
// Accepts "8432", "8,432", "8.432" and "8 432".
export function parseSteps(text) {
  const t = String(text).trim();
  return /^(\d+|\d{1,3}([.,\s]\d{3})+)$/.test(t) ? Number(t.replace(/\D/g, '')) : null;
}
const inRange = (n, lo, hi) => typeof n === 'number' && n >= lo && n <= hi;
export const validWeight = (n) => inRange(n, 30, 300);
export const validHeight = (n) => inRange(n, 120, 230);
export const validSteps = (n) => Number.isInteger(n) && inRange(n, 0, 150000);
export const validKcal = (n) => Number.isInteger(n) && inRange(n, 0, 10000);

// ---------- weight ----------
export const bmi = (kg, cm) => kg / (cm / 100) ** 2;
export function bmiCategory(v) {
  if (v < 18.5) return 'Underweight';
  if (v < 25) return 'Healthy range';
  if (v < 30) return 'Overweight';
  return 'Obese';
}
export const healthyRange = (cm) => ({ min: 18.5 * (cm / 100) ** 2, max: 25 * (cm / 100) ** 2 });

// Each weigh-in with the mean of all weigh-ins in the 7 days ending on it.
export function weightSeries(weights) {
  const dates = Object.keys(weights).sort();
  let from = 0;
  return dates.map((date, i) => {
    while (daysBetween(dates[from], date) >= 7) from += 1;
    return { date, kg: weights[date], avg: mean(dates.slice(from, i + 1).map((d) => weights[d])) };
  });
}
// Share of the way from the start to a goal, 0 to 1.
export const progress = (start, now, goal) =>
  start <= goal ? (now <= goal ? 1 : 0) : Math.min(1, Math.max(0, (start - now) / (start - goal)));

// Mean weight per week or month, newest first, with the change from the period before.
export function weightTrend(weights, unit) {
  const groups = new Map();
  for (const date of Object.keys(weights).sort()) {
    const key = bucketOf(date, unit);
    groups.set(key, [...(groups.get(key) ?? []), weights[date]]);
  }
  let last = null;
  return [...groups].map(([key, list]) => {
    const avg = mean(list);
    const row = { key, avg, change: last === null ? null : avg - last };
    last = avg;
    return row;
  }).reverse();
}

// ---------- buckets for charts ----------
export const bucketOf = (date, unit) =>
  unit === 'day' ? date : unit === 'week' ? weekStart(date) : monthStart(date);
export function buckets(from, to, unit) {
  const out = [];
  for (let k = bucketOf(from, unit); k <= to;) {
    out.push(k);
    k = unit === 'day' ? addDays(k, 1) : unit === 'week' ? addDays(k, 7) : monthStart(addDays(k, 31));
  }
  return out;
}
export const unitFor = (from, to) => {
  const n = daysBetween(from, to);
  return n <= 31 ? 'day' : n <= 200 ? 'week' : 'month';
};

// ---------- days ----------
// What is known about every logged day. Photos in the treat journal count as
// "sweets were around", so nothing has to be entered twice.
export function knownDays(data) {
  const treats = {};
  for (const t of data.treats) (treats[t.date] ??= []).push(t);
  const out = {};
  for (const date of new Set([...Object.keys(data.days), ...Object.keys(treats)])) {
    const d = data.days[date] ?? {};
    const list = treats[date] ?? [];
    const answered = list.some((t) => t.had !== null);
    const fromTreats = list.some((t) => t.had) ? 1 : answered ? 0 : null;
    const ate = d.ate === undefined && fromTreats === null ? null : Math.max(d.ate ?? 0, fromTreats ?? 0);
    out[date] = {
      work: d.work ?? data.profile.workDays.includes(weekday(date)),
      offered: list.length ? true : d.offered ?? null,
      ate,
      steps: d.steps ?? null,
    };
  }
  return out;
}

export function averageSteps(known, from, to) {
  const list = Object.entries(known).filter(([d, v]) => d >= from && d <= to && v.steps !== null).map(([, v]) => v.steps);
  return { avg: list.length ? Math.round(mean(list)) : null, days: list.length };
}
export const stepBuckets = (known, from, to, unit) =>
  buckets(from, to, unit).map((key) => {
    const list = Object.entries(known).filter(([d, v]) => d >= from && d <= to && v.steps !== null && bucketOf(d, unit) === key).map(([, v]) => v.steps);
    return { key, value: list.length ? Math.round(mean(list)) : null };
  });

// Work days with sweets around, split into passed and had some.
export const habitBuckets = (known, from, to, unit) =>
  buckets(from, to, unit).map((key) => {
    const list = Object.entries(known).filter(([d, v]) =>
      d >= from && d <= to && bucketOf(d, unit) === key && v.work && v.offered && v.ate !== null);
    const had = list.filter(([, v]) => v.ate > 0).length;
    return { key, passed: list.length - had, had };
  });

export function patterns(known, from, to) {
  const all = Object.entries(known).filter(([d, v]) => d >= from && d <= to && v.offered !== null && v.ate !== null).map(([, v]) => v);
  const row = (label, test) => {
    const hit = all.filter(test);
    return { label, total: hit.length, ate: hit.filter((d) => d.ate > 0).length };
  };
  return [
    row('Work, sweets around', (d) => d.work && d.offered),
    row('Work, no sweets around', (d) => d.work && !d.offered),
    row('Day off, sweets around', (d) => !d.work && d.offered),
    row('Day off, no sweets around', (d) => !d.work && !d.offered),
  ];
}

// ---------- treats ----------
// Rough calories for one typical serving.
export const FOODS = [
  ['Apple pie', '1 slice', 300], ['Biscuits', '2 plain', 140], ['Brownie', '1 square', 240],
  ['Cake', '1 slice', 320], ['Cheesecake', '1 slice', 400], ['Chocolate bar', '1 bar, 45 g', 240],
  ['Chocolate cake', '1 slice', 370], ['Chocolate croissant', '1, 90 g', 389], ['Chocolates', '3 pieces', 150], ['Cookie', '1 large', 190],
  ['Crisps', '1 small bag, 30 g', 160], ['Croissant', '1 medium', 240], ['Cupcake', '1', 300],
  ['Pastel de nata', '1', 235], ['Doughnut', '1', 250], ['Gummy sweets', '1 handful, 40 g', 135],
  ['Ice cream', '2 scoops', 270], ['Muffin', '1 large', 430], ['Nuts', '1 handful, 30 g', 180],
].map(([name, serving, kcal]) => ({ name, serving, kcal }));

// Your own latest figure for the same name wins over the built-in one.
export function estimateFor(name, treats) {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  const own = treats.filter((t) => t.kcal !== null && t.name.toLowerCase() === n).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (own) return { kcal: own.kcal, serving: own.serving, source: 'Your last figure for this.' };
  const food = FOODS.find((f) => f.name.toLowerCase() === n);
  return food ? { kcal: food.kcal, serving: food.serving, source: 'Rough figure for a typical serving.' } : null;
}

// ---------- saved data ----------
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

// Returns a clean copy of saved or imported data, or null if it is not ours.
// Version 1 is the earlier "Weight journey" app.
export function cleanData(raw) {
  const p = raw?.profile;
  if (![1, 2].includes(raw?.version) || !p || !validHeight(p.heightCm) || !validWeight(p.startKg) || !isDate(p.startDate)) return null;
  if (!raw.weights || !raw.days || !Array.isArray(p.workDays)) return null;
  const weights = {};
  for (const [d, kg] of Object.entries(raw.weights)) if (isDate(d) && validWeight(kg)) weights[d] = kg;
  const days = {};
  for (const [d, v] of Object.entries(raw.days)) {
    if (!isDate(d) || !v) continue;
    const day = {};
    if (typeof v.work === 'boolean') day.work = v.work;
    if (typeof v.offered === 'boolean') day.offered = v.offered;
    if ([0, 1, 2].includes(v.ate)) day.ate = v.ate;
    if (validSteps(v.steps)) day.steps = v.steps;
    if (text(v.note, 2000)) day.note = text(v.note, 2000);
    if (Object.keys(day).length) days[d] = day;
  }
  const seen = new Set();
  const treats = (Array.isArray(raw.treats) ? raw.treats : []).filter((t) => {
    const ok = t && typeof t.id === 'string' && /^[\w-]{1,64}$/.test(t.id) && isDate(t.date) && !seen.has(t.id);
    if (ok) seen.add(t.id);
    return ok;
  }).map((t) => ({
    id: t.id, date: t.date, added: Number.isFinite(t.added) ? t.added : 0,
    name: text(t.name, 100), serving: text(t.serving, 70), kcal: validKcal(t.kcal) ? t.kcal : null,
    had: typeof t.had === 'boolean' ? t.had : null, note: text(t.note, 500), photo: t.photo === true,
  }));
  const goal = (g) => (validWeight(g) ? g : null);
  return {
    version: 2,
    profile: {
      heightCm: p.heightCm, startKg: p.startKg, startDate: p.startDate,
      goal1: goal(p.goal1 ?? p.goalKg), goal2: goal(p.goal2),
      workDays: p.workDays.filter((n) => Number.isInteger(n) && inRange(n, 0, 6)),
      reason: text(p.reason, 200), theme: p.theme === 'light' ? 'light' : 'dark',
    },
    weights, days, treats,
  };
}

// ---------- importing from the first Reset app ----------
// It had two files: a journal (version 1 with an entries list) and treats with
// photos inside. Both are merged into `data`; imported days win.
// Returns { data, photos: [[id, base64]], added, skipped }, or null.
export function mergeOldReset(raw, data) {
  if (raw?.version !== 1 || !Array.isArray(raw.entries)) return null;
  let added = 0;
  const photos = [];
  const next = { ...data, weights: { ...data.weights }, days: { ...data.days }, treats: [...data.treats] };
  const isTreats = raw.kind === 'reset-treat-journal';
  if (!isTreats && raw.goal === undefined) return null;
  raw.entries.forEach((e, i) => {
    if (!e || !isDate(e.date)) return;
    if (isTreats) {
      const id = /^[\w-]{1,64}$/.test(e.id) ? e.id : `old-${e.created}-${i}`.replace(/[^\w-]/g, '');
      const photo = typeof e.photo === 'string' ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(e.photo)?.[1] : null;
      if (photo) photos.push([id, photo]);
      next.treats = next.treats.filter((t) => t.id !== id);
      next.treats.push({
        id, date: e.date, added: e.created, name: e.name, serving: e.serving, kcal: e.kcal, note: e.notes,
        had: e.choice === 'ate' ? true : e.choice === 'passed' ? false : null, photo: Boolean(photo),
      });
    } else {
      const day = { ...next.days[e.date] };
      if (validWeight(e.weight)) next.weights[e.date] = e.weight;
      if (validSteps(e.steps)) day.steps = e.steps;
      if (e.habit) day.work = e.habit !== 'off';
      if (e.habit === 'unplanned') day.ate = Math.max(1, day.ate ?? 0);
      // "As planned" doesn't say whether sweets were eaten, so it is kept as a note.
      const lines = [day.note, e.habit === 'planned' ? 'Sweets: as planned' : '', e.notes].filter((x) => typeof x === 'string' && x);
      if (lines.length) day.note = [...new Set(lines.join('\n').split('\n'))].join('\n');
      next.days[e.date] = day;
    }
    added += 1;
  });
  return { data: cleanData(next), photos, added, skipped: raw.entries.length - added };
}

// ---------- history ----------
export function describeDay(d) {
  if (!d) return '';
  const sweets = d.ate ? 'had some sweets' : d.ate === 0 ? (d.offered ? 'passed on sweets' : 'no sweets') : d.offered ? 'sweets around' : '';
  return [d.work ? 'Work day' : 'Day off', sweets].filter(Boolean).join(', ');
}
export function toCSV(data) {
  const known = knownDays(data);
  const rows = [...new Set([...Object.keys(data.weights), ...Object.keys(known)])].sort().map((d) =>
    [d, data.weights[d] ?? '', known[d]?.steps ?? '', describeDay(known[d]), data.days[d]?.note ?? '']);
  // A leading quote stops spreadsheets running a note as a formula.
  const cell = (v) => `"${(typeof v === 'string' && /^[=+@\-\t\r]/.test(v) ? `'${v}` : String(v)).replaceAll('"', '""')}"`;
  return [['Date', 'Weight (kg)', 'Steps', 'Day', 'Note'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
