import test from 'node:test';
import { simulate } from '../lib/risk.ts';
void test('rare damage is not rounded to zero', () => {
  const r = run({
    initial: '1',
    maximum: '1',
    rate: '100',
    mean: '1000',
    std: '20',
    rules: '1200,1',
  });
  assert.ok(r.selected.count > 1e22);
});
void test('simulation applies costs and stops at zero', () => {
  const r = run({ rules: '200,5', mean: '1100', rate: '100' });
  const sample = simulate(r, () => 0);
  assert.deepEqual(sample?.net, [4152, 4152, 4152]);
  assert.equal(sample?.loss, 0);
});
import assert from 'node:assert/strict';
import { calculate, defaults, validate } from '../lib/calculator.ts';
const run = (extra: Partial<typeof defaults>) =>
  calculate({ ...defaults, ...extra });
void test('default and probability mass', () => {
  const r = run({});
  assert.ok(Math.abs(r.selected.total - 5743.085203) < 0.001);
  assert.ok(
    Math.abs(r.outcomes.reduce((a, b) => a + b.probability, 0) - 1) < 1e-10,
  );
  assert.ok(Math.abs(r.balance! - 6.2) < 0.01);
  assert.equal(r.curve.length, 91);
});
void test('fixed damage and fallback self-loop', () => {
  const a = run({ rate: '100', rules: '200,5', mean: '1100' });
  assert.equal(a.selected.total, 4152);
  const b = run({ rate: '25', fallback: '100', rules: '200,5', mean: '1100' });
  assert.equal(b.selected.count, 16);
  assert.equal(b.selected.total, 16608);
  assert.equal(b.balance, 0);
});
void test('zero health and impossible orders', () => {
  assert.equal(run({ initial: '0' }).selected.total, 0);
  assert.throws(() => run({ rules: '200,0' }), /无法结束/);
  const r = run({ rules: '200,0', change: '-1', rate: '50' });
  assert.equal(r.selected.count, 40);
  assert.equal(r.curve.at(-1)?.count, null);
});
void test('bounds and truncated distribution', () => {
  assert.ok(validate({ ...defaults, maximum: '201' }).errors.maximum);
  assert.throws(() => run({ rules: '600,1\n600,2' }), /重复/);
  assert.ok(Math.abs(run({ mean: '200', std: '600' }).mean - 674.694) < 0.01);
  assert.ok(run({ maximum: '200' }).curve[0].count! > 1e12);
});
void test('two health states with healing', () => {
  // T1=1+0.5 T2, T2=1+0.5 T1+0.5 T2
  assert.equal(
    run({ initial: '1', maximum: '2', change: '1', rate: '50', rules: '200,1' })
      .selected.count,
    4,
  );
});
