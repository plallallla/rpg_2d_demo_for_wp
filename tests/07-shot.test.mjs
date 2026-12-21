import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveShot } from '../src/sim/shot.mjs';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const cfg = read('../data/demo-v1.json');
const table = read('./fixtures/shot-v1.json');
const shape = r => [r.kind, r.ammo, r.madness, r.lockTicks];
for (const {name,input,expect} of table.cases) {
  test(name, () => {
    const before = Object.freeze({...table.defaults, ...input});
    const r = resolveShot(before, cfg);
    assert.deepEqual(shape(r),expect);
  });
}
test('no move: plain shot', () => {
  assert.deepEqual(shape(resolveShot({...table.defaults, move:null}, cfg)),['shot',2,27,14]);
});
test('input and config stay untouched', () => {
  const input = {...table.defaults, ammo:0};
  const configBefore = JSON.stringify(cfg);
  resolveShot(input, cfg);
  assert.deepEqual(input,{...table.defaults, ammo:0});
  assert.equal(JSON.stringify(cfg),configBefore);
});
