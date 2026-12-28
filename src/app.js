import * as L from './logic.js';
import * as S from './store.js';
import { $, el, kg, num, niceDate } from './dom.js';
import { weightChart, barChart, empty } from './charts.js';

const VIEWS = ['today', 'treats', 'progress', 'history', 'settings'];
const WEIGHT_HELP = 'Enter a weight between 30 and 300 kg.';
let { data, broken } = S.load();
let today = L.toDateStr();
let day = today; // the day shown on the Today screen
let range = 30;
let shown = 30; // treats listed in the journal

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 2200);
}
function save(next) {
  if (!S.store(next)) {
    alert("Couldn't save. This browser's storage is full or turned off.");
    return false;
  }
  data = next;
  return true;
}
const press = (box, test) => {
  for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', test(b.dataset));
};
const goals = () => [data.profile.goal1, data.profile.goal2].filter(Boolean);
const treatsOn = (date) => data.treats.filter((t) => t.date === date);

// ---------- today ----------
function setDay(date) {
  if (!L.isDate(date) || date > today) return;
  day = date;
  $('in-error').textContent = '';
  renderToday();
}
function renderToday() {
  const d = data.days[day] ?? {};
  $('day-name').textContent = day === today ? 'Today' : niceDate(day, { weekday: 'short', day: 'numeric', month: 'short' });
  $('day-date').value = day;
  $('day-date').max = today;
  $('day-next').disabled = day === today;
  renderHero();

  const last = Object.keys(data.weights).filter((x) => x < day).sort().at(-1);
  $('in-weight').value = data.weights[day] ?? '';
  $('in-weight').placeholder = last ? kg(data.weights[last]) : '';
  $('in-steps').value = d.steps ?? '';
  $('in-note').value = d.note ?? '';
  const answers = { ...d, work: d.work ?? data.profile.workDays.includes(L.weekday(day)) };
  for (const box of document.querySelectorAll('[data-field]')) press(box, (x) => String(answers[box.dataset.field]) === x.value);
  document.querySelector('[data-field=work]').previousElementSibling.textContent = day === today ? 'Today is a' : 'This was a';

  const list = treatsOn(day);
  $('ask-sweets').hidden = list.length > 0;
  const had = list.filter((t) => t.had).length, passed = list.filter((t) => t.had === false).length;
  $('sweets-from-journal').textContent = list.length
    ? `${list.length} ${list.length === 1 ? 'treat' : 'treats'} in your journal: passed on ${passed}, had ${had}.` : '';
  renderTimer();
}
function renderHero() {
  const p = data.profile;
  const now = L.weightSeries(data.weights).at(-1)?.avg ?? p.startKg;
  $('now-kg').textContent = kg(now);
  const diff = Number(kg(now - p.startKg));
  $('change').textContent = diff === 0 ? `Started ${niceDate(p.startDate)}`
    : `${kg(Math.abs(diff))} kg ${diff < 0 ? 'down' : 'up'} since ${niceDate(p.startDate)}`;
  const list = goals();
  // The ring follows the first goal you haven't reached, then the next one.
  const goal = list.find((g) => Number(kg(now - g)) > 0) ?? list.at(-1);
  $('ring').hidden = !goal;
  $('hero-stats').hidden = !goal;
  $('next-goal').textContent = goal ? '' : 'Add your goals in Settings.';
  if (!goal) return;
  const share = Math.floor(L.progress(p.startKg, now, goal) * 100);
  $('ring-pct').textContent = `${share}%`;
  $('ring').setAttribute('aria-label', `${share}% of the way to ${kg(goal)} kg`);
  $('ring-fill').setAttribute('stroke-dasharray', `${share} 100`);
  $('ring-fill').setAttribute('visibility', share ? 'visible' : 'hidden');
  const left = Math.max(0, now - goal);
  $('hero-stats').replaceChildren(...[['Start', kg(p.startKg)], ['Goal', kg(goal)], ['To go', kg(left)]].map(([k, v]) =>
    el('div', {}, el('dt', { textContent: k }), el('dd', {}, v, el('small', { textContent: ' kg' })))));
  const later = list.find((g) => g < goal);
  if (later) $('next-goal').textContent = `Then ${kg(later)} kg, ${kg(now - later)} kg to go.`;
  else if (!left) $('next-goal').textContent = `You reached ${kg(goal)} kg.`;
}
// Sets one answer for a day. undefined clears it.
function setAnswer(date, field, value) {
  const next = { ...data.days[date] };
  if (value === undefined) delete next[field]; else next[field] = value;
  const days = { ...data.days };
  if (Object.keys(next).length) days[date] = next; else delete days[date];
  return save({ ...data, days });
}
for (const box of document.querySelectorAll('[data-field]')) {
  box.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const value = JSON.parse(b.dataset.value);
    const field = box.dataset.field;
    if (setAnswer(day, field, data.days[day]?.[field] === value ? undefined : value)) toast('Saved');
    renderToday();
  };
}
$('in-weight').onchange = () => {
  const typed = $('in-weight').value.trim();
  const n = L.parseNumber(typed);
  if (typed && !L.validWeight(n)) { $('in-error').textContent = WEIGHT_HELP; return; }
  $('in-error').textContent = '';
  const weights = { ...data.weights };
  if (typed) weights[day] = n; else delete weights[day];
  if (save({ ...data, weights })) toast(typed ? 'Saved' : 'Weigh-in removed');
  renderHero();
};
for (const [id, by] of [['minus', -0.1], ['plus', 0.1]]) {
  $(id).onclick = () => {
    const from = L.parseNumber($('in-weight').value) ?? L.parseNumber($('in-weight').placeholder) ?? data.profile.startKg;
    $('in-weight').value = kg(from + by);
    $('in-weight').onchange();
  };
}
$('in-steps').onchange = () => {
  const typed = $('in-steps').value.trim();
  const n = L.parseSteps(typed);
  if (typed && !L.validSteps(n)) { $('in-error').textContent = 'Enter steps as a whole number, up to 150,000.'; return; }
  $('in-error').textContent = '';
  if (setAnswer(day, 'steps', typed ? n : undefined)) toast(typed ? 'Saved' : 'Steps removed');
};
$('in-note').onchange = () => {
  if (setAnswer(day, 'note', $('in-note').value.trim() || undefined)) toast('Saved');
};
for (const id of ['in-weight', 'in-steps']) $(id).onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
$('day-prev').onclick = () => setDay(L.addDays(day, -1));
$('day-next').onclick = () => setDay(L.addDays(day, 1));
$('day-date').onchange = (e) => setDay(e.target.value);
$('day-date').onclick = (e) => { try { e.target.showPicker(); } catch { /* opens by itself */ } };

// ---------- tempted timer ----------
const TIMER_KEY = 'reset-timer';
let ticker, timerEnd = 0;
try { timerEnd = Number(localStorage.getItem(TIMER_KEY)) || 0; } catch { /* storage is off */ }
function setTimer(end) {
  timerEnd = end;
  try { if (end) localStorage.setItem(TIMER_KEY, end); else localStorage.removeItem(TIMER_KEY); } catch { /* still runs while open */ }
  renderTimer();
}
function renderTimer() {
  clearTimeout(ticker);
  $('tempted').hidden = Boolean(timerEnd);
  $('timer').hidden = !timerEnd;
  if (!timerEnd) return;
  const secs = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
  $('clock').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('timer-text').textContent = secs ? data.profile.reason || 'Step away and drink some water. Decide when this hits zero.'
    : 'Time is up. Have it or leave it, your call.';
  $('timer-stop').textContent = secs ? 'Stop' : 'Done';
  if (secs) ticker = setTimeout(renderTimer, 500);
}
$('tempted').onclick = () => setTimer(Date.now() + 10 * 60 * 1000);
$('timer-stop').onclick = () => setTimer(0);

// ---------- treats ----------
const urls = new Map(); // photo id -> object URL
async function showPhoto(img, id) {
  try {
    if (!urls.has(id)) {
      const blob = await S.getPhoto(id);
      if (!blob) throw new Error('missing');
      if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob));
    }
    img.src = urls.get(id);
  } catch {
    img.alt = 'Photo not found';
  }
}
function forgetPhoto(id) {
  URL.revokeObjectURL(urls.get(id));
  urls.delete(id);
}
const verdict = (t) => (t.had === null ? '' : t.had ? 'Had some' : 'Passed');
let filter = 'all';
$('filter').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) { filter = b.dataset.filter; shown = 30; renderTreats(); }
};
function renderTreats() {
  press($('filter'), (x) => x.filter === filter);
  $('filter').hidden = !data.treats.length;
  const list = data.treats.filter((t) => filter === 'all' || t.had === (filter === 'had')).sort((a, b) => (a.date === b.date ? b.added - a.added : a.date < b.date ? 1 : -1));
  const nodes = [];
  let last = '';
  for (const t of list.slice(0, shown)) {
    if (t.date !== last) nodes.push(el('h2', { textContent: t.date === today ? 'Today' : niceDate(t.date, { weekday: 'short', day: 'numeric', month: 'short', year: t.date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' }) }));
    last = t.date;
    const card = el('button', { className: t.photo ? 'treat' : 'treat plain' });
    if (t.photo) {
      const img = el('img', { alt: '' });
      showPhoto(img, t.id);
      card.append(img);
    }
    card.append(el('div', {}, el('strong', { textContent: t.name || 'Treat' }),
      el('span', { className: 'muted', textContent: [verdict(t), t.kcal === null ? '' : `about ${num(t.kcal)} kcal`, t.serving].filter(Boolean).join(', ') }),
      ...(t.note ? [el('span', { className: 'muted small', textContent: t.note })] : [])));
    card.onclick = () => openTreat(t);
    nodes.push(card);
  }
  if (!nodes.length) nodes.push(el('p', { className: 'muted', textContent: data.treats.length ? 'No treats match this filter.' : 'Snap what people bring in. Your photos show up here, newest first.' }));
  $('journal').replaceChildren(...nodes);
  $('older').hidden = list.length <= shown;
}
$('older').onclick = () => { shown += 30; renderTreats(); };

let editing = null; // { treat, blob, previewUrl, had, kcalTyped }
function openTreat(treat, blob = null) {
  editing = {
    treat, blob, previewUrl: blob && URL.createObjectURL(blob), had: treat?.had ?? null, kcalTyped: treat?.kcal != null,
    id: treat?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  };
  const img = $('t-photo');
  img.hidden = !blob && !treat?.photo;
  img.removeAttribute('src');
  if (blob) img.src = editing.previewUrl; else if (treat?.photo) showPhoto(img, treat.id);
  $('t-name').value = treat?.name ?? '';
  $('t-kcal').value = treat?.kcal ?? '';
  $('t-serving').value = treat?.serving ?? '';
  $('t-ask').hidden = img.hidden;
  $('t-date').value = treat?.date ?? (location.hash === '#treats' ? today : day);
  $('t-date').max = today;
  $('t-note').value = treat?.note ?? '';
  $('t-source').textContent = '';
  $('t-error').textContent = '';
  $('t-delete').hidden = !treat;
  press($('t-had'), (x) => x.had === String(editing.had));
  const names = new Set([...data.treats.map((t) => t.name).filter(Boolean), ...L.FOODS.map((f) => f.name)]);
  $('foods').replaceChildren(...[...names].map((value) => el('option', { value })));
  $('treat').showModal();
}
$('treat').onclose = () => {
  if (editing?.previewUrl) URL.revokeObjectURL(editing.previewUrl);
  editing = null;
};
$('t-had').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const value = b.dataset.had === 'true';
  editing.had = editing.had === value ? null : value;
  press($('t-had'), (x) => x.had === String(editing.had));
};
$('t-name').oninput = () => {
  if (editing.kcalTyped) return;
  const guess = L.estimateFor($('t-name').value, data.treats);
  $('t-kcal').value = guess?.kcal ?? '';
  $('t-serving').value = guess?.serving ?? '';
  $('t-source').textContent = guess ? `${guess.source} Change it if it looks off.` : '';
};
$('t-kcal').oninput = () => {
  editing.kcalTyped = $('t-kcal').value.trim() !== '';
  $('t-source').textContent = '';
};
$('t-serving').oninput = () => { editing.kcalTyped = true; };
const AI_PROMPT = 'Identify the food in this photo, suggest a plausible serving size, and give a rough calorie range per serving with your assumptions. If the photo does not show enough, say so. Do not estimate any calorie deficit or weight loss.';
$('t-ask').onclick = async () => {
  // Nothing leaves the phone unless you pick an app in the share sheet.
  try {
    const blob = editing.blob ?? await S.getPhoto(editing.id);
    const share = { files: [new File([blob], 'treat.jpg', { type: 'image/jpeg' })], text: AI_PROMPT };
    if (navigator.canShare?.(share)) { await navigator.share(share); return; }
  } catch (err) {
    if (err.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(AI_PROMPT);
    $('t-source').textContent = 'Question copied. Paste it in your AI app with the photo, then type its estimate here.';
  } catch {
    $('t-source').textContent = AI_PROMPT;
  }
};
$('t-photo').onclick = () => { $('viewer-img').src = $('t-photo').src; $('viewer').showModal(); };
$('viewer').onclick = () => $('viewer').close();
$('t-cancel').onclick = () => $('treat').close();
let saving = false;
$('treat-form').onsubmit = async (e) => {
  e.preventDefault();
  if (saving) return;
  const { treat, blob, had, id } = editing;
  const kcalText = $('t-kcal').value.trim();
  const kcal = kcalText ? L.parseSteps(kcalText) : null;
  const date = $('t-date').value;
  if (kcalText && !L.validKcal(kcal)) { $('t-error').textContent = 'Enter calories as a whole number, up to 10,000.'; return; }
  if (date > today) { $('t-error').textContent = "That date hasn't happened yet."; return; }
  const next = { id, date, added: treat?.added ?? Date.now(), name: $('t-name').value.trim(), serving: $('t-serving').value.trim(), kcal, had, note: $('t-note').value.trim(), photo: Boolean(blob) || Boolean(treat?.photo) };
  saving = true;
  try {
    if (blob) await S.putPhotos([[id, blob]]);
  } catch {
    $('t-error').textContent = "Couldn't save the photo. This browser's storage may be full.";
    return;
  } finally {
    saving = false;
  }
  if (!save({ ...data, treats: [...data.treats.filter((t) => t.id !== id), next] })) {
    if (blob) S.deletePhotos([id]).catch(() => {});
    return;
  }
  navigator.storage?.persist?.();
  $('treat').close();
  toast('Saved');
  render();
};
$('t-delete').onclick = () => {
  const { treat } = editing;
  if (!confirm('Delete this treat and its photo?')) return;
  if (!save({ ...data, treats: data.treats.filter((t) => t.id !== treat.id) })) return;
  if (treat.photo) { S.deletePhotos([treat.id]).catch(() => {}); forgetPhoto(treat.id); }
  $('treat').close();
  toast('Deleted');
  render();
};
for (const b of document.querySelectorAll('[data-add]')) {
  b.onclick = () => (b.dataset.add === 'none' ? openTreat(null) : $(`file-${b.dataset.add}`).click());
}
for (const id of ['file-camera', 'file-gallery']) {
  $(id).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    let blob;
    try { blob = await S.shrink(file); } catch { alert("Couldn't read that picture. Try a JPEG or PNG."); return; } finally { e.target.value = ''; }
    openTreat(null, blob);
  };
}

// ---------- progress ----------
const UNIT = { day: 'Day', week: 'Week from', month: 'Month from' };
function renderProgress() {
  press($('range'), (x) => Number(x.days) === range);
  const p = data.profile;
  const known = L.knownDays(data);
  const oldest = [...Object.keys(data.weights), ...Object.keys(known)].sort()[0] ?? today;
  const from = range ? L.addDays(today, 1 - range) : oldest;

  const all = L.weightSeries(data.weights);
  const series = all.filter((s) => s.date >= from);
  weightChart($('weight-chart'), series, goals());
  $('weights').replaceChildren(...[...series].reverse().map((s) =>
    el('tr', {}, el('td', { textContent: niceDate(s.date) }), el('td', { textContent: kg(s.kg) }), el('td', { textContent: kg(s.avg) }))));

  $('trend').replaceChildren(...['week', 'month'].map((unit) => {
    const rows = L.weightTrend(data.weights, unit).slice(0, 5).map((r) => {
      const c = r.change === null ? null : Number(kg(r.change));
      const label = unit === 'week' ? niceDate(r.key) : niceDate(r.key, { month: 'short' });
      return el('tr', {}, el('td', { textContent: label }), el('td', { textContent: kg(r.avg) }),
        el('td', { textContent: c === null ? '' : c === 0 ? 'same' : `${c > 0 ? '+' : '−'}${kg(Math.abs(c))}` }));
    });
    return el('table', {}, el('thead', {}, el('tr', {}, el('th', { colSpan: 3, textContent: UNIT[unit].split(' ')[0] }))), el('tbody', {}, ...rows));
  }));

  const steps = L.averageSteps(known, from, today);
  $('steps-more').hidden = steps.avg === null;
  if (steps.avg === null) {
    $('steps-avg').textContent = '';
    empty($('steps-chart'), 'Add your steps on the Today screen to see them here.');
  } else {
    $('steps-avg').replaceChildren(num(steps.avg), el('small', { textContent: ` a day, over ${steps.days} logged ${steps.days === 1 ? 'day' : 'days'}` }));
    const unit = L.unitFor(from, today);
    const rows = L.stepBuckets(known, from, today, unit);
    const what = unit === 'day' ? '' : `a day, ${unit} from `;
    barChart($('steps-chart'), rows.map((r) => ({
      key: r.key, parts: [{ value: r.value ?? 0, color: 'var(--passed)' }],
      tip: [[r.value === null ? 'Not logged' : num(r.value), `${r.value === null ? '' : what}${niceDate(r.key)}`]],
    })), 'Average daily steps', [500, 1000, 2000, 5000, 10000, 20000, 50000]);
    $('steps-unit').textContent = UNIT[unit];
    $('steps-table').replaceChildren(...rows.filter((r) => r.value !== null).reverse().map((r) =>
      el('tr', {}, el('td', { textContent: niceDate(r.key) }), el('td', { textContent: num(r.value) }))));
  }

  const unit = L.unitFor(from, today) === 'month' ? 'month' : 'week';
  const habits = L.habitBuckets(known, from, today, unit);
  const any = habits.some((h) => h.passed + h.had);
  $('habit-more').hidden = !any;
  if (!any) empty($('habit-chart'), 'Work days when sweets were around will show up here.');
  else {
    barChart($('habit-chart'), habits.map((h) => ({
      key: h.key, parts: [{ value: h.passed, color: 'var(--passed)' }, { value: h.had, color: 'var(--had)' }],
      tip: [[h.passed, 'passed'], [h.had, 'had some'], ['', `${unit} from ${niceDate(h.key)}`]],
    })), 'Work days with sweets around, passed and had some', [1, 2, 5, 10]);
    $('habit-unit').textContent = UNIT[unit];
    $('habit-table').replaceChildren(...habits.filter((h) => h.passed + h.had).reverse().map((h) =>
      el('tr', {}, el('td', { textContent: niceDate(h.key) }), el('td', { textContent: h.passed }), el('td', { textContent: h.had }))));
  }

  const rows = L.patterns(known, from, today);
  if (!rows.some((r) => r.total)) empty($('patterns'), 'Log a few days to compare work days, days off, and whether sweets were around.');
  else $('patterns').replaceChildren(...rows.map((r) => {
    const fill = el('div');
    fill.style.width = r.total ? `${(r.ate / r.total) * 100}%` : '0';
    return el('div', { className: 'situation' }, el('p', {}, el('span', { textContent: r.label }), el('span', { textContent: r.total ? `${r.ate} of ${r.total} days` : 'no days yet' })), el('div', {}, fill));
  }));

  const v = L.bmi(all.at(-1)?.avg ?? p.startKg, p.heightCm);
  const ok = L.healthyRange(p.heightCm);
  $('bmi').textContent = v.toFixed(1);
  $('bmi-cat').textContent = L.bmiCategory(v);
  $('bmi-range').textContent = `Healthy range for your height: ${kg(ok.min)} to ${kg(ok.max)} kg`;
}
$('range').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) { range = Number(b.dataset.days); renderProgress(); }
};

// ---------- history ----------
let daysShown = 30;
const openDay = (date) => { day = date; location.hash = '#today'; };
function renderHistory() {
  const known = L.knownDays(data);
  const start = L.addDays(L.weekStart(today), -21);
  $('calendar').replaceChildren(...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => el('span', { textContent: x })),
    ...Array.from({ length: 28 }, (_, i) => {
      const date = L.addDays(start, i), d = known[date], w = data.weights[date];
      const b = el('button', { disabled: date > today, className: d?.ate ? 'had' : d?.ate === 0 ? 'passed' : '' },
        el('span', { textContent: Number(date.slice(8)) }), el('small', { textContent: w ? kg(w) : '' }));
      if (date === today) b.setAttribute('aria-current', 'date');
      b.setAttribute('aria-label', [niceDate(date), w && `${kg(w)} kg`, L.describeDay(d)].filter(Boolean).join(', '));
      b.onclick = () => openDay(date);
      return b;
    }));
  const dates = [...new Set([...Object.keys(data.weights), ...Object.keys(known)])].sort().reverse();
  $('days').replaceChildren(...dates.slice(0, daysShown).map((date) => {
    const d = known[date], w = data.weights[date], note = data.days[date]?.note;
    const edit = el('button', { textContent: 'Edit' }), del = el('button', { textContent: 'Delete' });
    edit.setAttribute('aria-label', `Edit ${niceDate(date)}`);
    del.setAttribute('aria-label', `Delete ${niceDate(date)}`);
    del.hidden = !w && !data.days[date]; // only treats that day: those are deleted in Treats
    edit.onclick = () => openDay(date);
    del.onclick = () => {
      if (!confirm(`Delete the entry for ${niceDate(date)}? Treats from that day stay in your journal.`)) return;
      const weights = { ...data.weights }, days = { ...data.days };
      delete weights[date];
      delete days[date];
      if (save({ ...data, weights, days })) { toast('Deleted'); renderHistory(); }
    };
    return el('article', {},
      el('p', {}, el('strong', { textContent: niceDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) }), el('strong', { textContent: w ? `${kg(w)} kg` : '' })),
      el('p', { className: 'muted', textContent: [d?.steps == null ? '' : `${num(d.steps)} steps`, L.describeDay(d)].filter(Boolean).join('. ') }),
      ...(note ? [el('p', { className: 'muted note', textContent: note })] : []), el('div', {}, edit, del));
  }));
  if (!dates.length) empty($('days'), 'Your check-ins will show up here.');
  $('more-days').hidden = dates.length <= daysShown;
}
$('more-days').onclick = () => { daysShown += 60; renderHistory(); };

// ---------- settings ----------
const DAY_NAMES = [['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0]];
function renderSettings() {
  const p = data?.profile ?? { startKg: '', startDate: today, heightCm: '', goal1: null, goal2: null, workDays: [1, 2, 3, 4, 5], reason: '' };
  $('settings-title').textContent = data ? 'Settings' : 'Welcome to Reset';
  $('s-start').value = p.startKg;
  $('s-date').value = p.startDate;
  $('s-date').max = today;
  $('s-height').value = p.heightCm;
  $('s-goal1').value = p.goal1 ?? '';
  $('s-goal2').value = p.goal2 ?? '';
  $('s-reason').value = p.reason;
  $('s-workdays').replaceChildren(...DAY_NAMES.map(([name, n]) =>
    el('label', {}, el('input', { type: 'checkbox', value: n, checked: p.workDays.includes(n) }), el('span', { textContent: name }))));
  $('s-error').textContent = broken ? "Your saved data couldn't be read. A copy was kept on this device. Restore a backup if you have one." : '';
  $('look').hidden = $('export').hidden = $('csv').hidden = !data;
  press($('theme'), (x) => x.themeSet === (p.theme ?? 'dark'));
}
$('profile').onsubmit = (e) => {
  e.preventDefault();
  const fail = (m) => { $('s-error').textContent = m; };
  const startKg = L.parseNumber($('s-start').value);
  const heightCm = L.parseNumber($('s-height').value);
  const startDate = $('s-date').value;
  if (!L.validWeight(startKg)) return fail(WEIGHT_HELP);
  if (!L.validHeight(heightCm)) return fail('Enter your height in cm, between 120 and 230.');
  if (startDate > today) return fail("The start date hasn't happened yet.");
  const min = Math.ceil(L.healthyRange(heightCm).min * 10) / 10;
  const [goal1, goal2] = ['s-goal1', 's-goal2'].map((id) => ($(id).value.trim() ? L.parseNumber($(id).value) : null));
  for (const [id, g] of [['s-goal1', goal1], ['s-goal2', goal2]]) {
    if (!$(id).value.trim()) continue;
    if (!L.validWeight(g)) return fail(WEIGHT_HELP);
    if (g < min) return fail(`${kg(g)} kg is underweight for your height. Pick ${kg(min)} kg or more.`);
  }
  if (goal1 && goal2 && goal2 >= goal1) return fail('Make the second goal lower than the first.');
  const old = data?.profile;
  const profile = {
    startKg, startDate, heightCm, goal1, goal2, theme: old?.theme ?? 'dark', reason: $('s-reason').value.trim(),
    workDays: [...$('s-workdays').querySelectorAll('input:checked')].map((i) => Number(i.value)),
  };
  // The starting weight is also a weigh-in, unless that day already has a corrected one.
  const weights = { ...data?.weights };
  if (!old || old.startDate !== startDate || old.startKg !== startKg) {
    if (old && weights[old.startDate] === old.startKg) delete weights[old.startDate];
    weights[startDate] = startKg;
  }
  if (!save({ version: 2, profile, weights, days: data?.days ?? {}, treats: data?.treats ?? [] })) return;
  broken = false;
  navigator.storage?.persist?.();
  toast('Saved');
  if (location.hash === '#today') route(); else location.hash = '#today';
};
$('theme').onclick = (e) => {
  const b = e.target.closest('button');
  if (b && save({ ...data, profile: { ...data.profile, theme: b.dataset.themeSet } })) { applyTheme(); renderSettings(); }
};
function applyTheme() {
  const theme = data?.profile.theme ?? 'dark';
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]').content = theme === 'light' ? '#f4f7f3' : '#101a16';
}
function download(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
$('csv').onclick = () => download(new Blob(['\ufeff', L.toCSV(data)], { type: 'text/csv' }), `reset-days-${today}.csv`);
$('export').onclick = async () => {
  $('backup-msg').textContent = 'Preparing your backup.';
  try {
    const { parts, missing } = await S.makeBackup(data);
    download(new Blob(parts, { type: 'application/json' }), `reset-backup-${today}.json`);
    $('backup-msg').textContent = missing ? `Backup saved, but ${missing} ${missing === 1 ? "photo wasn't" : "photos weren't"} found on this device.` : 'Backup saved to your downloads.';
  } catch {
    $('backup-msg').textContent = "Couldn't make the backup. Try again.";
  }
};
$('import').onclick = () => $('file-backup').click();
$('file-backup').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const found = S.readBackup(await file.text(), data);
  e.target.value = '';
  if (!found) { $('backup-msg').textContent = "That file isn't a Reset backup."; return; }
  if (found.needsSetup) { $('backup-msg').textContent = 'Fill in your details above and save first, then restore this file.'; return; }
  const ask = found.merge ? `Add ${found.added} ${found.added === 1 ? 'entry' : 'entries'} to this app? Where a day is in both, the file wins.` : 'Replace everything on this device with the backup?';
  if (data && !confirm(ask)) return;
  try {
    if (found.photos.length) await S.putPhotos(found.photos);
  } catch {
    $('backup-msg').textContent = "Couldn't restore the photos, so nothing was changed. Storage may be full.";
    return;
  }
  if (!save(found.data)) return;
  for (const id of [...urls.keys()]) forgetPhoto(id);
  const keep = new Set(found.photos.map(([id]) => id));
  if (!found.merge) S.photoIds().then((ids) => S.deletePhotos(ids.filter((id) => !keep.has(id)))).catch(() => {});
  broken = false;
  day = today;
  applyTheme();
  toast(found.merge ? `Added ${found.added}${found.skipped ? `, skipped ${found.skipped}` : ''}` : 'Backup restored');
  if (location.hash === '#today') route(); else location.hash = '#today';
};

// ---------- moving around ----------
const RENDER = { today: renderToday, treats: renderTreats, progress: renderProgress, history: renderHistory, settings: renderSettings };
const current = () => (data ? VIEWS.find((v) => location.hash === `#${v}`) ?? 'today' : 'settings');
const render = () => RENDER[current()]();
function route() {
  const view = current();
  if (view !== 'today') day = today;
  for (const v of VIEWS) $(v).hidden = v !== view;
  $('nav').hidden = $('gear').hidden = !data;
  for (const a of $('nav').children) {
    if (a.hash === `#${view}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  render();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
let width = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === width) return; // the keyboard only changes the height
  width = innerWidth;
  if (current() === 'progress') renderProgress();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // Leaving mid-typing still saves what was typed.
    if (document.activeElement?.closest?.('#today')) document.activeElement.blur();
  } else if (L.toDateStr() !== today) {
    // A home-screen app can stay open overnight: move on to the new day.
    if (day === today) day = L.toDateStr();
    today = L.toDateStr();
    if (data && !$('treat').open && current() !== 'settings') render();
  }
});
S.onOtherTab(() => {
  const next = S.load().data;
  if (next) { data = next; applyTheme(); if (!$('treat').open && current() !== 'settings') render(); }
});

applyTheme();
route();
navigator.serviceWorker?.register('sw.js').catch(() => {});
