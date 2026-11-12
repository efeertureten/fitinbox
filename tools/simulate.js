#!/usr/bin/env node
/* How forgiving is each level to a player who does not plan? Builds every level exactly as the game does
   (engine + levels + baked table) and lets three naive, booster-less players try it many times.
   READ ONLY: writes nothing, bakes nothing, never touches src/levels.baked.js.
   Usage: node tools/simulate.js              levels 1-100
          node tools/simulate.js 61 100       a range (101+ are the endless levels)
          node tools/simulate.js 1 100 500    with 500 playouts per player instead of 300
   The numbers are for comparing levels with each other. A person plans ahead and has Undo, Vacuum and Shake,
   so real win rates are far higher than these. Report: docs/zorluk-egrisi-raporu.md */
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'src/engine.js'));
require(path.join(ROOT, 'src/levels.js'));
require(path.join(ROOT, 'src/levels.baked.js'));
const PJ = globalThis.PJ;

function entries(st, item) {
  const out = [], g = PJ.occ(st);
  st.gates.forEach((gate, gi) => { for (const opt of PJ.entryOptions(st, item, gate, g)) out.push({ gi, opt }); });
  return out;
}
function rearrangements(st) {
  const out = [];
  for (const b of st.blocks) {
    if (b.fixed || b.capped) continue;
    const g = PJ.occ(st, b.id);
    for (const ax of ['x', 'y']) {
      if (!PJ.canAxis(b, ax)) continue;
      const r = PJ.slideRange(st, b, ax, g), cur = ax === 'x' ? b.x : b.y;
      for (let v = r.min; v <= r.max; v++) if (v !== cur) out.push({ t: 'slide', b, x: ax === 'x' ? v : b.x, y: ax === 'y' ? v : b.y });
    }
    if (b.soft && !b.compressed) for (const d of [1, -1]) { const c = PJ.compressInfo(st, b, d, g); if (c) out.push({ t: 'compress', b, c }); }
  }
  return out;
}
/* how many cells around the landed item are wall or occupied: a tidy packer prefers snug spots */
function contact(st, item, opt) {
  const g = PJ.occ(st), W = st.W, H = st.H, solid = (x, y) => x < 0 || y < 0 || x >= W || y >= H || g[y * W + x];
  let n = 0;
  for (let x = opt.ex; x < opt.ex + item.w; x++) { if (solid(x, opt.ey - 1)) n++; if (solid(x, opt.ey + item.h)) n++; }
  for (let y = opt.ey; y < opt.ey + item.h; y++) { if (solid(opt.ex - 1, y)) n++; if (solid(opt.ex + item.w, y)) n++; }
  return n;
}
const pick = (list, R) => list[Math.floor(R() * list.length)];
function best(list, score, R) {
  let top = -Infinity, keep = [];
  for (const x of list) { const s = score(x); if (s > top) { top = s; keep = [x]; } else if (s === top) keep.push(x); }
  return pick(keep, R);
}
/* random: any legal entry · tidy: the snuggest entry · careful: tidy, but never an entry that leaves the next item no way in */
function chooseEntry(policy, st, queue, opts, R) {
  const head = queue[0];
  if (policy === 'random') return pick(opts, R);
  if (policy === 'tidy') return best(opts, o => contact(st, head, o.opt), R);
  const next = queue[1];
  return best(opts, o => {
    let alive = 1;
    if (next && next.type === 'block') {
      const trial = { W: st.W, H: st.H, gates: st.gates, blocks: PJ.cloneBlocks(st.blocks) };
      PJ.applyEnter(trial, head, trial.gates[o.gi], o.opt);
      alive = entries(trial, next).length ? 1 : 0;
    }
    return alive * 100 + contact(st, head, o.opt);
  }, R);
}
function playout(lv, policy, R) {
  const st = { W: lv.W, H: lv.H, gates: lv.gates, blocks: PJ.cloneBlocks(lv.initial) };
  const queue = lv.queue.slice(), total = queue.length;
  let stall = 0, actions = 0;
  while (queue.length && ++actions <= 600) {
    const head = queue[0];
    if (head.type === 'cap') {
      const b = PJ.blockById(st, head.baseId);
      if (b && !b.capped && PJ.isSnug(st, b)) { b.capped = true; queue.shift(); stall = 0; continue; }
    } else {
      const opts = entries(st, head);
      if (opts.length) { const o = chooseEntry(policy, st, queue, opts, R); PJ.applyEnter(st, head, st.gates[o.gi], o.opt); queue.shift(); stall = 0; continue; }
    }
    const moves = rearrangements(st);
    if (!moves.length || ++stall > 25) break;          // stuck: a person would see Out of Space, or give up shuffling
    const m = pick(moves, R);
    if (m.t === 'slide') { m.b.x = m.x; m.b.y = m.y; } else { Object.assign(m.b, m.c); m.b.compressed = true; }
  }
  return { win: queue.length === 0, progress: (total - queue.length) / total };
}
/* win% and average share of the queue placed, per player. Seeded: the same level always gives the same numbers */
function measure(n, lv, trials) {
  const out = {};
  for (const policy of ['random', 'tidy', 'careful']) {
    const R = PJ.mulberry32(0x9E3779B1 ^ Math.imul(n, 2654435761) ^ policy.length);
    let wins = 0, prog = 0;
    for (let t = 0; t < trials; t++) { const r = playout(lv, policy, R); if (r.win) wins++; prog += r.progress; }
    out[policy] = Math.round(wins / trials * 100);
    out[policy + 'Progress'] = Math.round(prog / trials * 100);
  }
  return out;
}
function describe(n, trials) {
  const lv = PJ.buildLevel(n - 1);
  if (!lv) return null;
  const cfg = lv.cfg, blocks = lv.queue.filter(q => q.type === 'block'), lid = lv.queue.findIndex(q => q.type === 'cap');
  return Object.assign({
    n, tier: cfg.tier, grid: lv.W + 'x' + lv.H, gaps: lv.gapCount, fillPct: Math.round(lv.targetCells / (lv.W * lv.H) * 100),
    queue: lv.queue.length, preplaced: lv.initial.filter(b => !b.fixed).length, dividers: lv.initial.filter(b => b.fixed).length,
    locked: blocks.filter(q => q.axis && q.axis !== 'free').length, towels: blocks.filter(q => q.soft).length + lv.initial.filter(b => b.soft).length,
    lids: lv.queue.filter(q => q.type === 'cap').length, firstLid: lid < 0 ? null : lid + 1,
    gates: lv.gates.length, steps: lv.solution.length, slides: lv.solution.filter(a => a.t === 'slide').length,
    par: Math.ceil(lv.solution.length * 1.1) + 1, baked: !!lv.baked
  }, measure(n, lv, trials));
}
module.exports = { playout, measure, describe };

if (require.main === module) {
  const from = +process.argv[2] || 1, to = +process.argv[3] || 100, trials = +process.argv[4] || 300;
  const pad = (v, w) => String(v == null ? '-' : v).padStart(w);
  console.log(`naive players, no boosters, ${trials} playouts each`);
  console.log('  n tier   grid gaps fill% queue lock twl lid(1st) steps  par | win% random tidy careful | placed% random tidy careful');
  for (let n = from; n <= to; n++) {
    const r = describe(n, trials);
    if (!r) { console.log(pad(n, 3), 'could not be built'); continue; }
    console.log(pad(n, 3), r.tier.padEnd(6), r.grid, pad(r.gaps, 4), pad(r.fillPct, 5), pad(r.queue, 5), pad(r.locked, 4), pad(r.towels, 3), pad(r.lids + (r.firstLid ? '(' + r.firstLid + ')' : ''), 8),
      pad(r.steps, 5), pad(r.par, 4), '|', pad(r.random, 11), pad(r.tidy, 4), pad(r.careful, 7), '|', pad(r.randomProgress, 14), pad(r.tidyProgress, 4), pad(r.carefulProgress, 7), r.baked ? '' : '  (not baked)');
  }
}
