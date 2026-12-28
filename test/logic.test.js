import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

test('BMI and healthy range', () => {
  assert.equal(L.bmi(80, 200).toFixed(1), '20.0');
  assert.equal(L.bmiCategory(24.99), 'Healthy range');
  assert.equal(L.bmiCategory(25), 'Overweight');
  assert.equal(L.healthyRange(200).max, 100);
});
test('numbers accept comma or point, reject junk', () => {
  assert.equal(L.parseNumber(' 88,4 '), 88.4);
  assert.equal(L.parseNumber('88.4'), 88.4);
  for (const bad of ['', 'abc', '8 8', '-5', '1.2.3']) assert.equal(L.parseNumber(bad), null);
});
test('dates: week starts Monday, across year end and DST', () => {
  assert.equal(L.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(L.weekStart('2026-12-28'), '2026-12-28');
  assert.equal(L.daysBetween('2026-03-28', '2026-03-30'), 2);
  assert.equal(L.isDate('2026-02-30'), false);
});
test('trend averages only the last 7 days', () => {
  const s = L.weightSeries({ '2026-01-08': 86, '2026-01-01': 90, '2026-01-07': 88 });
  assert.deepEqual(s.map((x) => x.avg), [90, 89, 87]);
});
test('treat days count this week only', () => {
  const ate = { work: true, offered: true, ate: 1 };
  const days = { '2026-12-27': ate, '2026-12-28': ate, '2026-12-29': { ...ate, ate: 0 }, '2026-12-30': { ...ate, ate: 2 } };
  assert.equal(L.treatDays(days, '2026-12-30'), 2);
});
test('patterns split by day type and offer', () => {
  const p = L.patterns({
    a: { work: true, offered: true, ate: 1 }, b: { work: true, offered: true, ate: 0 },
    c: { work: false, offered: false, ate: 2 },
  });
  assert.deepEqual(p.map((r) => [r.ate, r.total]), [[1, 2], [0, 0], [0, 0], [1, 1]]);
});
test('import rejects foreign files and drops bad rows', () => {
  assert.equal(L.cleanData({ hello: 1 }), null);
  assert.equal(L.cleanData(null), null);
  const ok = L.cleanData({
    version: 1,
    profile: { heightCm: 180, startKg: 80, startDate: '2026-01-01', workDays: [1, 9] },
    weights: { '2026-01-01': 80, nope: 80, '2026-01-02': 'x' },
    days: { '2026-01-01': { work: true, offered: false, ate: 7 } },
  });
  assert.deepEqual(ok.weights, { '2026-01-01': 80 });
  assert.deepEqual(ok.days, {});
  assert.deepEqual(ok.profile.workDays, [1]);
});
