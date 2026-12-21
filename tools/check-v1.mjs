// Preflight only: no browser or game logic required. Run from any directory.
import { readFileSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const json = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const c = json('data/demo-v1.json');
const manifest = json('assets/manifest.json');
const fixtures = json('tests/fixtures/shot-v1.json');
const {room:r, player:p, knight:k, pistol:g, blade:b, execute:e, madness:m} = c;
const [w,h] = r.size;
const between = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const positive = v => between(v, 1, Number.MAX_SAFE_INTEGER);

assert.equal(c.version, 1);
assert.equal(c.tickHz, 60);
assert(positive(w) && positive(h) && between(r.floorY, 1, h), 'room geometry');
for (const [body, [x,y]] of [[p.body,r.playerFeet], [k.body,r.knightFeet]]) {
  assert(body.every(positive) && x >= body[0]/2 && x <= w-body[0]/2 &&
    y === r.floorY && y >= body[1], 'spawn bounds');
}
assert(positive(p.gravity) && positive(p.jumpSpeed), 'jump physics');
const t = p.jumpSpeed / p.gravity;
const height = t * (p.jumpSpeed - p.gravity * t / 2);
for (const s of r.oneWay) {
  assert(s.left >= 0 && s.right > s.left && s.right <= w && s.y >= p.body[1] &&
    r.floorY > s.y && r.floorY - s.y <= height, 'platform bounds/height');
}
assert(r.playerFeet[0] < r.knightFeet[0] &&
  r.knightFeet[0]-r.playerFeet[0] > k.wakeDistance, 'unsafe opening');
assert(positive(g.capacity) && between(g.startAmmo,0,g.capacity), 'ammo');
assert(between(m.initial,0,m.cap) && positive(b.hitsPerRound), 'resources');
assert(k.attackDistance <= g.parryReach && g.parryReach <= e.reach &&
  g.parryReach <= g.reach, 'melee/parry/execute distance');
assert(positive(p.dash.ticks) && p.dash.ticks <= p.dash.cooldownTicks &&
  p.dash.invulnerableTicks <= p.dash.ticks, 'dash');
const ids = new Set();
for (const move of [...b.chain,b.heavy,...k.moves]) {
  assert(move.id && !ids.has(move.id), 'duplicate or missing move id: '+move.id);
  ids.add(move.id);
  for (const field of ['windup','active','recovery','reach','damage']) {
    assert(positive(move[field]), move.id+'.'+field);
  }
}
const moves = new Set(k.moves.map(v=>v.id));
assert(k.pattern.length && k.pattern.every(id=>moves.has(id)), 'knight.pattern');
for (const move of k.moves) {
  assert(between(move.parryTicks,0,move.windup) &&
    between(move.anticipateTicks,move.parryTicks,move.windup), 'warning: '+move.id);
}
const images = [r.background,b.image,g.image,k.image,...c.presentation.hero,...c.presentation.effects];
const checkFile = path => assert(path && statSync(new URL(path,root)).size > 0, 'asset '+path);
for (const id of images) checkFile(manifest.images[id]?.src);
for (const id of c.presentation.sounds) checkFile(manifest.sounds[id]);
for (const id of c.presentation.hero) {
  assert(manifest.images[id].feet?.length === 2 && manifest.images[id].hand?.length === 2, id);
}
for (const id of [g.image,b.image]) assert(manifest.images[id].pivot?.length === 2,id);
assert.deepEqual(manifest.images[r.background].size,r.size);
const names = new Set();
for (const row of fixtures.cases) {
  const input = {...fixtures.defaults,...row.input};
  const [kind,ammo,madness,lock] = row.expect;
  assert(row.name && !names.has(row.name) && moves.has(input.move), row.name);
  names.add(row.name);
  assert(['shot','parry','early','late','blocked','miss','empty'].includes(kind) &&
    between(ammo,0,g.capacity) && between(madness,0,m.cap) && between(lock,0,600),row.name);
}
console.log('Preflight OK:', ids.size,'moves,',images.length,'images,',
  c.presentation.sounds.length,'sounds,',names.size,'fixture rows (structure only)');
