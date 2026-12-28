import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';

const profile = { heightCm: 180, startKg: 100, startDate: '2026-01-01', workDays: [1, 2, 3, 4, 5] };
const treat = (id, date, had, extra = {}) => ({ id, date, added: 1, name: '', kcal: null, had, note: '', photo: false, ...extra });

test('BMI and healthy range', () => {
  assert.equal(L.bmi(80, 200).toFixed(1), '20.0');
  assert.equal(L.bmiCategory(24.99), 'Healthy range');
  assert.equal(L.bmiCategory(25), 'Overweight');
  assert.equal(L.healthyRange(200).max, 100);
});
test('weights and steps are read as people type them', () => {
  assert.equal(L.parseNumber(' 98,4 '), 98.4);
  for (const bad of ['', 'abc', '9 8', '-5', '1.2.3']) assert.equal(L.parseNumber(bad), null);
  for (const ok of ['8432', '8,432', '8.432', '8 432']) assert.equal(L.parseSteps(ok), 8432);
  for (const bad of ['', '84.32', '-1', '8k']) assert.equal(L.parseSteps(bad), null);
});
test('dates: weeks start on Monday, months step across a year', () => {
  assert.equal(L.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(L.isDate('2026-02-30'), false);
  assert.deepEqual(L.buckets('2026-12-15', '2027-02-01', 'month'), ['2026-12-01', '2027-01-01', '2027-02-01']);
  assert.deepEqual(L.buckets('2026-12-30', '2027-01-05', 'week'), ['2026-12-28', '2027-01-04']);
});
test('rolling average covers only the last 7 days', () => {
  const s = L.weightSeries({ '2026-01-08': 96, '2026-01-01': 100, '2026-01-07': 98 });
  assert.deepEqual(s.map((x) => x.avg), [100, 99, 97]);
});
test('progress stays between 0 and 1', () => {
  assert.equal(L.progress(100, 95, 90), 0.5);
  assert.equal(L.progress(100, 101, 90), 0);
  assert.equal(L.progress(100, 80, 90), 1);
});
test('trend compares each period with the one before', () => {
  const t = L.weightTrend({ '2026-01-05': 100, '2026-01-06': 98, '2026-01-12': 97 }, 'week');
  assert.deepEqual(t, [{ key: '2026-01-12', avg: 97, change: -2 }, { key: '2026-01-05', avg: 99, change: null }]);
});
test('treats fill in the day, and unanswered days stay unknown', () => {
  const k = L.knownDays({
    profile, days: { '2026-01-05': { steps: 5000 }, '2026-01-06': { ate: 2 }, '2026-01-10': { work: true, offered: false, ate: 0 } },
    treats: [treat('a', '2026-01-06', false), treat('b', '2026-01-07', true), treat('c', '2026-01-07', false), treat('d', '2026-01-08', null)],
  });
  assert.deepEqual(k['2026-01-05'], { work: true, offered: null, ate: null, steps: 5000 });
  assert.equal(k['2026-01-06'].ate, 2);
  assert.deepEqual([k['2026-01-07'].offered, k['2026-01-07'].ate], [true, 1]);
  assert.deepEqual([k['2026-01-08'].offered, k['2026-01-08'].ate], [true, null]);
  assert.equal(k['2026-01-10'].work, true);
  assert.deepEqual(L.habitBuckets(k, '2026-01-05', '2026-01-11', 'week'), [{ key: '2026-01-05', passed: 0, had: 2 }]);
  assert.deepEqual(L.averageSteps(k, '2026-01-01', '2026-01-31'), { avg: 5000, days: 1 });
  assert.deepEqual(L.patterns(k, '2026-01-01', '2026-01-31').map((r) => [r.ate, r.total]), [[2, 2], [0, 1], [0, 0], [0, 0]]);
});
test('your own calorie figure beats the built-in one', () => {
  assert.equal(L.estimateFor('brownie', []).kcal, 240);
  assert.equal(L.estimateFor('Brownie', [treat('a', '2026-01-01', true, { name: 'brownie', kcal: 310 })]).kcal, 310);
  assert.equal(L.estimateFor('mystery', []), null);
});
test('version 1 data carries over', () => {
  const d = L.cleanData({ version: 1, profile: { ...profile, goalKg: 90, budget: 3 }, weights: { '2026-01-01': 100 }, days: { '2026-01-01': { work: true, offered: true, ate: 1 } } });
  assert.equal(d.version, 2);
  assert.equal(d.profile.goal1, 90);
  assert.equal(d.profile.theme, 'dark');
  assert.deepEqual(d.days['2026-01-01'], { work: true, offered: true, ate: 1 });
  assert.deepEqual(d.treats, []);
});
test('foreign files are refused and bad rows dropped', () => {
  for (const bad of [null, {}, { version: 9 }]) assert.equal(L.cleanData(bad), null);
  const d = L.cleanData({ version: 2, profile, weights: { nope: 80, '2026-01-02': 'x' }, days: { '2026-01-01': { steps: -4 } }, treats: [{ id: '../x', date: '2026-01-01' }, treat('ok', '2026-01-01', true), treat('ok', '2026-01-02', true)] });
  assert.deepEqual([d.weights, d.days, d.treats.length], [{}, {}, 1]);
});
test('backups from the first Reset app merge in without losing days', () => {
  const now = L.cleanData({ version: 2, profile, weights: { '2026-01-05': 99 }, days: { '2026-01-05': { steps: 10, note: 'mine' } } });
  const j = L.mergeOldReset({ version: 1, goal: 90, entries: [
    { date: '2026-01-05', weight: null, habit: 'planned', steps: 7000, notes: 'theirs' },
    { date: '2026-01-06', weight: 98, habit: 'unplanned', steps: null, notes: '' },
    { date: '2026-01-07', weight: null, habit: 'off', steps: null, notes: '' }, { date: 'bad' }] }, now);
  assert.deepEqual([j.added, j.skipped], [3, 1]);
  assert.deepEqual(j.data.weights, { '2026-01-05': 99, '2026-01-06': 98 });
  assert.deepEqual(j.data.days['2026-01-05'], { work: true, steps: 7000, note: 'mine\nSweets: as planned\ntheirs' });
  assert.deepEqual(j.data.days['2026-01-06'], { work: true, ate: 1 });
  assert.deepEqual(j.data.days['2026-01-07'], { work: false });
  const file = { version: 1, kind: 'reset-treat-journal', entries: [{ id: 'a-1', date: '2026-01-05', name: 'Cake', photo: 'data:image/jpeg;base64,AAAA', choice: 'passed', serving: '1 slice', kcal: 300, notes: '', created: 5 }] };
  const t = L.mergeOldReset(file, L.mergeOldReset(file, now).data);
  assert.equal(t.data.treats.length, 1);
  assert.deepEqual([t.data.treats[0].had, t.data.treats[0].serving, t.photos], [false, '1 slice', [['a-1', 'AAAA']]]);
  assert.equal(L.mergeOldReset({ version: 1, entries: [] }, now), null);
});
test('CSV quotes text and disarms formulas', () => {
  const csv = L.toCSV(L.cleanData({ version: 2, profile, weights: { '2026-01-05': 99 }, days: { '2026-01-05': { note: '=1+"a"' } } }));
  assert.equal(csv.split('\r\n')[1], `"2026-01-05","99","","Work day","'=1+""a"""`);
});
