import * as L from './logic.js';

const KEY = 'journey';
const TIMER_KEY = 'journey-timer';
const TIMER_MS = 10 * 60 * 1000;
const NUMBER_HELP = 'Enter a weight between 30 and 300 kg.';
const $ = (id) => document.getElementById(id);
const kg = (n) => n.toFixed(1);
const niceDate = (s, opts = { day: 'numeric', month: 'short' }) =>
  new Date(`${s}T12:00:00`).toLocaleDateString(undefined, opts);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function svg(tag, attrs = {}, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

// ---------- storage ----------
let data = null;
let storageBroken = false;
try {
  const saved = localStorage.getItem(KEY);
  if (saved) {
    data = L.cleanData(JSON.parse(saved));
    storageBroken = !data;
  }
} catch {
  storageBroken = true;
}
// Never overwrite data we failed to read: keep a copy first.
if (storageBroken) {
  try { localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, localStorage.getItem(KEY)); } catch { /* storage is off */ }
}
function save(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    alert("Couldn't save. Storage is full or turned off in this browser.");
    return false;
  }
  data = next;
  return true;
}

// ---------- weight ----------
function renderProgress(series) {
  const p = data.profile;
  const now = series.length ? series.at(-1).avg : p.startKg;
  $('now-kg').textContent = kg(now);
  const diff = Number(kg(now - p.startKg));
  $('change').textContent = diff === 0
    ? `Started at ${kg(p.startKg)} kg on ${niceDate(p.startDate)}`
    : `${kg(Math.abs(diff))} kg ${diff < 0 ? 'down' : 'up'} from ${kg(p.startKg)} kg on ${niceDate(p.startDate)}`;
  const left = p.goalKg ? now - p.goalKg : null;
  $('goal').textContent = left === null ? '' : left > 0.05 ? `${kg(left)} kg to your goal of ${kg(p.goalKg)} kg` : `You reached your goal of ${kg(p.goalKg)} kg`;

  const v = L.bmi(now, p.heightCm);
  $('bmi').textContent = v.toFixed(1);
  $('bmi-cat').textContent = L.bmiCategory(v);
  const range = L.healthyRange(p.heightCm);
  $('bmi-range').textContent = `Healthy range for ${p.heightCm} cm: ${kg(range.min)} to ${kg(range.max)} kg`;
  const lo = 15, hi = 40;
  const pct = (x) => ((Math.min(hi, Math.max(lo, x)) - lo) / (hi - lo)) * 100;
  const part = (from, to, label, cls = '') => {
    const d = el('div', { className: cls, textContent: label });
    d.style.width = `${pct(to) - pct(from)}%`;
    return d;
  };
  const mark = el('b');
  mark.style.left = `${pct(v)}%`;
  $('bmi-bar').replaceChildren(part(15, 18.5, 'Under'), part(18.5, 25, '18.5 to 25', 'ok'), part(25, 30, '25 to 30'), part(30, 40, '30 and up'), mark);
}

function renderChart(series) {
  const box = $('chart');
  if (series.length < 2) {
    box.replaceChildren(el('p', { className: 'muted', textContent: 'Your graph starts at the second weigh-in.' }));
    return;
  }
  const W = Math.max(260, box.clientWidth), H = 220, left = 34, right = 44, top = 12, bottom = 24;
  const goal = data.profile.goalKg;
  const vals = series.flatMap((s) => [s.kg, s.avg]);
  // The goal line only joins the plot when it wouldn't flatten the data.
  const showGoal = goal && goal > Math.min(...vals) - 6 && goal < Math.max(...vals) + 6;
  if (showGoal) vals.push(goal);
  const span = Math.max(...vals) - Math.min(...vals);
  const step = [1, 2, 5, 10, 20, 50].find((s) => span / s <= 5) ?? 100;
  let lo = Math.floor(Math.min(...vals) / step) * step;
  let hi = Math.ceil(Math.max(...vals) / step) * step;
  if (hi === lo) { lo -= step; hi += step; }
  const first = series[0].date, total = L.daysBetween(first, series.at(-1).date);
  const x = (d) => left + (L.daysBetween(first, d) / total) * (W - left - right);
  const y = (v) => top + ((hi - v) / (hi - lo)) * (H - top - bottom);

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': 'Weight over time. Every value is in the table below.' });
  for (let v = lo; v <= hi; v += step) {
    root.append(svg('line', { x1: left, x2: W - right, y1: y(v), y2: y(v), stroke: 'var(--grid)' }));
    root.append(svg('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, v));
  }
  root.append(svg('text', { x: left, y: H - 4 }, niceDate(first)));
  root.append(svg('text', { x: W - right, y: H - 4, 'text-anchor': 'end' }, niceDate(series.at(-1).date)));
  if (showGoal) {
    root.append(svg('line', { x1: left, x2: W - right, y1: y(goal), y2: y(goal), stroke: 'var(--ink2)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    root.append(svg('text', { x: left + 4, y: y(goal) - 5 }, `Goal ${kg(goal)}`));
  }
  for (const s of series) root.append(svg('circle', { cx: x(s.date), cy: y(s.kg), r: series.length > 60 ? 2.5 : 4, fill: 'var(--dot)' }));
  root.append(svg('polyline', { points: series.map((s) => `${x(s.date)},${y(s.avg)}`).join(' '), fill: 'none', stroke: 'var(--series)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const end = series.at(-1);
  root.append(svg('circle', { cx: x(end.date), cy: y(end.avg), r: 5, fill: 'var(--series)', stroke: 'var(--surface)', 'stroke-width': 2 }));
  root.append(svg('text', { x: x(end.date) + 9, y: y(end.avg) + 4, class: 'end' }, kg(end.avg)));

  const cross = svg('line', { y1: top, y2: H - bottom, stroke: 'var(--ink2)', visibility: 'hidden' });
  root.append(cross);
  const tip = el('div', { className: 'tip', hidden: true });
  const point = (e) => {
    const px = e.clientX - root.getBoundingClientRect().left;
    const s = series.reduce((a, b) => (Math.abs(x(b.date) - px) < Math.abs(x(a.date) - px) ? b : a));
    cross.setAttribute('x1', x(s.date));
    cross.setAttribute('x2', x(s.date));
    cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(el('strong', { textContent: `${kg(s.kg)} kg` }), ` on ${niceDate(s.date)}`, el('br'), el('strong', { textContent: `${kg(s.avg)} kg` }), ' 7-day average');
    tip.hidden = false;
    tip.style.left = `${Math.min(Math.max(0, x(s.date) - tip.offsetWidth / 2), W - tip.offsetWidth)}px`;
  };
  const leave = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  root.addEventListener('pointermove', point);
  root.addEventListener('pointerdown', point);
  root.addEventListener('pointerleave', leave);
  box.replaceChildren(root, tip);
}

function renderWeights(series) {
  $('weights').replaceChildren(...[...series].reverse().map((s) => {
    const del = el('button', { className: 'quiet', textContent: 'Delete' });
    del.setAttribute('aria-label', `Delete weigh-in from ${s.date}`);
    del.onclick = () => {
      if (!confirm(`Delete ${kg(s.kg)} kg on ${niceDate(s.date)}?`)) return;
      const weights = { ...data.weights };
      delete weights[s.date];
      if (save({ ...data, weights })) render();
    };
    return el('tr', {}, el('td', { textContent: niceDate(s.date, { dateStyle: 'medium' }) }), el('td', { textContent: kg(s.kg) }), el('td', { textContent: kg(s.avg) }), el('td', {}, del));
  }));
}

$('weight-form').onsubmit = (e) => {
  e.preventDefault();
  const n = L.parseNumber($('weight-kg').value);
  const date = $('weight-date').value;
  if (!L.validWeight(n)) { $('weight-msg').textContent = NUMBER_HELP; return; }
  if (date > L.toDateStr()) { $('weight-msg').textContent = "That date hasn't happened yet."; return; }
  if (!save({ ...data, weights: { ...data.weights, [date]: n } })) return;
  $('weight-kg').value = '';
  $('weight-msg').textContent = `Saved ${kg(n)} kg for ${niceDate(date)}. The big number is your 7-day average.`;
  render();
};

// ---------- daily log ----------
const radio = (name, value) => {
  for (const r of document.getElementsByName(name)) r.checked = r.value === String(value);
};
function loadDay() {
  const date = $('day-date').value;
  if (!date) return;
  const d = data.days[date];
  const work = d ? d.work : data.profile.workDays.includes(L.weekday(date));
  radio('work', Number(work));
  radio('offered', d ? Number(d.offered) : '');
  radio('ate', d ? d.ate : '');
  $('day-save').textContent = d ? 'Update day' : 'Save day';
  $('day-delete').hidden = !d;
}
$('day-date').onchange = () => { $('day-msg').textContent = ''; loadDay(); };
$('day-form').onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const date = $('day-date').value;
  if (date > L.toDateStr()) { $('day-msg').textContent = "That date hasn't happened yet."; return; }
  const day = { work: f.get('work') === '1', offered: f.get('offered') === '1', ate: Number(f.get('ate')) };
  if (!save({ ...data, days: { ...data.days, [date]: day } })) return;
  $('day-msg').textContent = day.offered && !day.ate ? `Saved ${niceDate(date)}. Sweets were there and you passed.` : `Saved ${niceDate(date)}.`;
  loadDay();
  render();
};
$('day-delete').onclick = () => {
  const date = $('day-date').value;
  if (!confirm(`Delete the log for ${niceDate(date)}?`)) return;
  const days = { ...data.days };
  delete days[date];
  if (!save({ ...data, days })) return;
  $('day-msg').textContent = `Deleted ${niceDate(date)}.`;
  loadDay();
  render();
};

function renderLog() {
  const used = L.treatDays(data.days, L.toDateStr());
  const max = data.profile.budget;
  $('budget').textContent = `Sweets on ${used} ${used === 1 ? 'day' : 'days'} this week. Your limit is ${max}${used > max ? ", so you're over it" : ''}.`;
  const rows = L.patterns(data.days);
  if (!rows.some((r) => r.total)) {
    $('patterns').replaceChildren(el('p', { className: 'muted', textContent: 'Log a few days and this compares work days, days off, and whether someone brought sweets.' }));
    return;
  }
  $('patterns').replaceChildren(...rows.map((r) => {
    const fill = el('div');
    fill.style.width = r.total ? `${(r.ate / r.total) * 100}%` : '0';
    return el('div', { className: 'row' },
      el('p', {}, el('span', { textContent: r.label }), el('span', { textContent: r.total ? `ate on ${r.ate} of ${r.total}` : 'no days yet' })),
      el('div', { className: 'track' }, fill));
  }));
}

// ---------- tempted timer ----------
let ticker;
let timerEnd = 0;
try { timerEnd = Number(localStorage.getItem(TIMER_KEY)) || 0; } catch { /* storage is off */ }
function setTimer(end) {
  timerEnd = end;
  try { end ? localStorage.setItem(TIMER_KEY, end) : localStorage.removeItem(TIMER_KEY); } catch { /* still runs while open */ }
  renderTimer();
}
function renderTimer() {
  clearTimeout(ticker);
  $('tempted').hidden = Boolean(timerEnd);
  $('timer').hidden = !timerEnd;
  if (!timerEnd) return;
  const secs = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
  $('clock').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('timer-text').textContent = secs
    ? data.profile.reason || 'Walk away from it and drink some water. Decide when this hits zero.'
    : 'Still want it? Then have it on purpose and log it. If not, you just beat it.';
  $('timer-stop').textContent = secs ? 'Stop' : 'Log today';
  if (secs) ticker = setTimeout(renderTimer, 500);
}
$('tempted').onclick = () => setTimer(Date.now() + TIMER_MS);
$('timer-stop').onclick = () => {
  const done = Date.now() >= timerEnd;
  setTimer(0);
  if (!done) return;
  $('day-date').value = L.toDateStr();
  loadDay();
  $('log').scrollIntoView({ behavior: 'smooth' });
};

// ---------- setup and backup ----------
const DAY_NAMES = [['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0]];
function showSetup() {
  const p = data?.profile ?? { startKg: '', startDate: L.toDateStr(), heightCm: '', goalKg: null, budget: 3, workDays: [1, 2, 3, 4, 5], reason: '' };
  $('setup-title').textContent = data ? 'Settings' : 'Set up';
  $('s-start').value = p.startKg;
  $('s-date').value = p.startDate;
  $('s-height').value = p.heightCm;
  $('s-goal').value = p.goalKg ?? '';
  $('s-budget').value = p.budget;
  $('s-reason').value = p.reason;
  $('s-workdays').replaceChildren(...DAY_NAMES.map(([name, n]) =>
    el('label', {}, el('input', { type: 'checkbox', value: n, checked: p.workDays.includes(n) }), el('span', { textContent: name }))));
  $('setup-cancel').hidden = !data;
  $('export').hidden = !data;
  $('setup-msg').textContent = storageBroken ? "Your saved data couldn't be read. A copy was kept on this device. Restore a backup if you have one." : '';
  $('backup-msg').textContent = '';
  $('home').hidden = true;
  $('setup').hidden = false;
  scrollTo(0, 0);
}
$('open-settings').onclick = showSetup;
$('setup-cancel').onclick = () => showHome();
$('setup-form').onsubmit = (e) => {
  e.preventDefault();
  const fail = (m) => { $('setup-msg').textContent = m; };
  const startKg = L.parseNumber($('s-start').value);
  const heightCm = L.parseNumber($('s-height').value);
  const goalText = $('s-goal').value.trim();
  const goalKg = goalText ? L.parseNumber(goalText) : null;
  const startDate = $('s-date').value;
  if (!L.validWeight(startKg)) return fail(NUMBER_HELP);
  if (!L.validHeight(heightCm)) return fail('Enter your height in cm, between 120 and 230.');
  if (startDate > L.toDateStr()) return fail("The start date hasn't happened yet.");
  const min = L.healthyRange(heightCm).min;
  if (goalText && !L.validWeight(goalKg)) return fail(NUMBER_HELP);
  if (goalKg && goalKg < min) return fail(`That goal is underweight for your height. Pick ${kg(Math.ceil(min * 10) / 10)} kg or more.`);
  const profile = {
    startKg, startDate, heightCm, goalKg,
    budget: Number($('s-budget').value),
    workDays: [...$('s-workdays').querySelectorAll('input:checked')].map((i) => Number(i.value)),
    reason: $('s-reason').value.trim(),
  };
  // The starting weight is also the first weigh-in.
  const weights = { ...data?.weights };
  const old = data?.profile;
  if (!old || old.startDate !== startDate || old.startKg !== startKg) {
    if (old && weights[old.startDate] === old.startKg) delete weights[old.startDate];
    weights[startDate] = startKg;
  }
  if (save({ version: 1, profile, weights, days: data?.days ?? {} })) {
    storageBroken = false;
    navigator.storage?.persist?.();
    showHome();
  }
};
$('export').onclick = async () => {
  const file = new File([JSON.stringify(data, null, 2)], `weight-journey-${L.toDateStr()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  const a = el('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$('import').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let next = null;
  try { next = L.cleanData(JSON.parse(await file.text())); } catch { /* handled below */ }
  if (!next) { $('backup-msg').textContent = "That file isn't a backup from this app."; return; }
  if (data && !confirm('Replace everything on this device with the backup?')) return;
  if (save(next)) { storageBroken = false; showHome(); }
};

// ---------- page ----------
function render() {
  const series = L.weightSeries(data.weights);
  renderProgress(series);
  renderChart(series);
  renderWeights(series);
  renderLog();
  renderTimer();
}
let shownDay;
function showHome() {
  shownDay = L.toDateStr();
  $('setup').hidden = true;
  $('home').hidden = false;
  for (const id of ['weight-date', 'day-date']) { $(id).max = shownDay; $(id).value = shownDay; }
  for (const id of ['weight-msg', 'day-msg']) $(id).textContent = '';
  loadDay();
  render();
  scrollTo(0, 0);
}
// A home-screen app can stay open overnight: move the forms to the new day.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('home').hidden && L.toDateStr() !== shownDay) showHome();
});
addEventListener('resize', () => { if (data && !$('home').hidden) renderChart(L.weightSeries(data.weights)); });

data ? showHome() : showSetup();
navigator.serviceWorker?.register('sw.js').catch(() => {});
