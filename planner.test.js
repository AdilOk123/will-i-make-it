import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  START, daysLeft, todayPlan, forecast, percent, learnPace, hoursLeft, expected,
} from './planner.js';

const today = '2026-12-23';
const exact = { ratio: 1, spread: 0.35 }; // guesses are right on average
const task = (id, date, hours, extra = {}) =>
  ({ id, name: id, date, hours, log: {}, finished: false, ...extra });

test('counts days across a new year', () => {
  assert.equal(daysLeft('2027-01-02', '2026-12-30'), 3);
});

test('plans the earliest deadline first', () => {
  const plan = todayPlan(
    [task('late', '2026-12-30', 5), task('soon', '2026-12-24', 2)], today, 3, exact);
  assert.deepEqual(plan.map(p => [p.id, p.hours]), [['soon', 2], ['late', 1]]);
});

test('hours logged today reduce what is left today', () => {
  const plan = todayPlan(
    [task('a', '2026-12-30', 5, { log: { [today]: 2 } })], today, 3, exact);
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

const past = (hours, actual) => task('p', '2026-12-01', hours, { finished: true, actual });

test('without data the starting assumption is used', () => {
  const pace = learnPace([past(4, null)]); // "Not sure" is ignored
  assert.equal(pace.count, 0);
  assert.ok(Math.abs(pace.ratio - START.ratio) < 1e-9);
  assert.ok(Math.abs(pace.spread - START.spread) < 1e-9);
});

test('the pace moves towards real data', () => {
  const slow = n => learnPace(Array(n).fill(past(2, 4))).ratio;
  assert.ok(START.ratio < slow(1) && slow(1) < slow(5) && slow(5) < slow(50));
  assert.ok(Math.abs(slow(50) - 2) < 0.1);
});

test('one typo cannot ruin the pace', () => {
  assert.ok(learnPace([past(1, 1000)]).ratio < 2);
});

test('a slower pace lowers the chance', () => {
  const tasks = [task('a', '2026-12-26', 6)];
  const chance = ratio => forecast(tasks, today, 3, { ratio, spread: 0.35 }).overall;
  assert.ok(chance(1) > chance(1.5) && chance(1.5) > chance(2));
});

test('a task over its guess still needs time', () => {
  const t = task('a', '2026-12-24', 2, { log: { '2026-12-22': 20 } });
  assert.equal(hoursLeft(t, START), 0.5);
  assert.ok(forecast([t], today, 1).overall < 0.01); // 10% of 20 h does not fit in 1 h
});

test('classmates pull the estimate towards their real hours', () => {
  const t = count => task('a', today, 4, { group: { actual: 9, count } });
  const own = expected(task('a', today, 4), exact);
  assert.equal(own, 4);
  assert.ok(own < expected(t(3), exact) && expected(t(3), exact) < expected(t(20), exact));
  assert.ok(expected(t(20), exact) < 9);
  assert.equal(expected(task('b', today, 4, { group: { actual: null, count: 2 } }), exact), 4);
});
