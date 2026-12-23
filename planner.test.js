import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysLeft, todayPlan, forecast, percent } from './planner.js';

const today = '2026-12-23';
const task = (id, date, hours, extra = {}) =>
  ({ id, name: id, date, hours, log: {}, finished: false, ...extra });

test('counts days across a new year', () => {
  assert.equal(daysLeft('2027-01-02', '2026-12-30'), 3);
});

test('plans the earliest deadline first', () => {
  const plan = todayPlan(
    [task('late', '2026-12-30', 5), task('soon', '2026-12-24', 2)], today, 3);
  assert.deepEqual(plan.map(p => [p.id, p.hours]), [['soon', 2], ['late', 1]]);
});

test('hours logged today reduce what is left today', () => {
  const plan = todayPlan(
    [task('a', '2026-12-30', 5, { log: { [today]: 2 } })], today, 3);
  assert.equal(plan[0].hours, 1);
});

test('finished and overdue tasks are ignored', () => {
  const result = forecast(
    [task('a', '2026-12-30', 5, { finished: true }), task('b', today, 5)], today, 3);
  assert.equal(result.overall, null);
});

test('more free hours never lower the chance', () => {
  const tasks = [task('a', '2026-12-26', 5), task('b', '2026-12-29', 8)];
  const chances = [1, 2, 3, 4, 6].map(f => forecast(tasks, today, f).overall);
  assert.deepEqual(chances, [...chances].sort((x, y) => x - y));
});

test('easy is likely, impossible is not', () => {
  assert.ok(forecast([task('a', '2027-01-23', 1)], today, 3).overall > 0.99);
  assert.ok(forecast([task('a', '2026-12-24', 100)], today, 3).overall < 0.01);
  assert.equal(percent(1), 99);
  assert.equal(percent(0), 1);
});
