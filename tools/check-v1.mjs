// Preflight only: no browser or game logic required. Run from any directory.
import { readFileSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
import { DEFAULT_TABLE, KINDS, validateTable } from '../src/adventure/moves.mjs';
import { DEFAULT_BESTIARY, validateBestiary } from '../src/adventure/ai.mjs';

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
// 冒险模式招式 / 武器表：三份必须一致（demo-v1 的 moves 块 = 镜像 moves.json = 缺 c 时的回退表）
const mirror = json('data/moves.json');
assert.deepEqual(mirror, c.moves, 'data/moves.json 与 demo-v1.json 的 moves 块不一致');
assert.deepEqual(DEFAULT_TABLE, c.moves, 'moves.mjs 的回退表与 demo-v1.json 的 moves 块不一致');
validateTable(c.moves);
let stances = 0;
for (const [type,list] of Object.entries(c.moves.enemies)) {
  assert(Array.isArray(list) && list.length, 'moves.enemies.'+type);
  stances += list.length;
  assert(list[list.length-1].veil === 2, type+' 最后一招应为沉沦强化招');
  assert(list.every(m => KINDS[m.kind]), type+' 有未实现的 kind');
}
for (const id of ['blade','great','spear','chain','fists']) assert(c.moves.weapons[id], 'moves.weapons.'+id);
// 枪械表：短铳必须存在（未知枪械的回退），散炮 / 长瞳带专属字段
assert(c.moves.guns?.pistol, 'moves.guns.pistol');
for (const id of ['scatter','rifle']) assert(c.moves.guns[id], 'moves.guns.'+id);
assert(c.moves.guns.scatter.pellets > 1 && c.moves.guns.rifle.charge, 'guns 专属字段');
assert(Object.keys(KINDS).length === 12, 'KINDS 应为 12 种（含 dive / hop）');
// 敌人图鉴：data/bestiary.json = ai.mjs 的回退表；结构校验 + 招式引用一致；每种敌人在招式表里有条目
const bestiary = json('data/bestiary.json');
assert.deepEqual(DEFAULT_BESTIARY, bestiary, 'ai.mjs 的回退图鉴与 data/bestiary.json 不一致');
validateBestiary(bestiary, c.moves);
for (const type of Object.keys(bestiary.foes)) assert(c.moves.enemies[type], 'bestiary.foes.'+type+' 没有招式表');
for (const type of Object.keys(c.moves.enemies)) assert(bestiary.foes[type], 'moves.enemies.'+type+' 没有图鉴条目');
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
  c.presentation.sounds.length,'sounds,',names.size,'fixture rows,',stances,'adventure moves,',
  Object.keys(DEFAULT_BESTIARY.foes).length,'foes (structure only)');
