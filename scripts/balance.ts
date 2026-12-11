/**
 * Works out the Fair Fur visit fees.
 *
 *   bun scripts/balance.ts            # print landing odds and the payback table for both boards
 *   bun scripts/balance.ts --games 400
 *
 * It plays AI-vs-AI games with the real rules engine, counts how often each
 * space is landed on, and then works out how many opponent turns each color
 * set needs to pay back what it costs (price plus beds) at each level. Fair
 * Fur scales each set's visit fees so every set pays back in about the same
 * number of turns, while the board as a whole earns the same visit fees as
 * before. Two-cat sets are a little easier to complete, so they are asked to
 * pay back a little slower. Copy the printed table into BALANCED in
 * src/config.ts.
 */
import { GROUPS, VARIANTS, type BoardId, type GroupId } from '../src/config';
import { aiAction, aiPlayersWithWork, newMemo } from '../src/engine/ai';
import { applyAction, boardFor, createGame } from '../src/engine/game';
import type { GameState, SeatConfig } from '../src/engine/types';

const args = process.argv.slice(2);
const games = Number(args[args.indexOf('--games') + 1]) || 300;
/** Two-cat sets are easier to finish, so they should take this much longer to pay back. */
const PAIR_PENALTY = 1.15;
const LEVELS = ['whole set', '1 bed', '2 beds', '3 beds', '4 beds', 'castle'];

function mulberry(seed: number) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Landings per player turn on each space, from real AI games. */
export function landingOdds(board: BoardId, n = games): number[] {
  const size = VARIANTS[board].spaces.length;
  const hits = new Array(size).fill(0);
  let turns = 0;
  const seats: SeatConfig[] = ['normal', 'hard', 'normal'].map((d, i) => ({ id: `p${i}`, name: `P${i}`, token: 'cat_face', kind: 'ai', difficulty: d as 'normal' }));
  for (let seed = 1; seed <= n; seed++) {
    let s: GameState = createGame(seats, { startingCash: 1500, quickDeal: 0, roundLimit: 40, board, autoSell: true }, seed);
    const memos: Record<string, ReturnType<typeof newMemo>> = {};
    const rand = mulberry(seed);
    let seen = s.logSeq;
    for (let step = 0; step < 20000 && s.phase !== 'gameover'; step++) {
      const pid = aiPlayersWithWork(s).find((id) => aiAction(s, id, (memos[id] ??= newMemo()), rand));
      if (!pid) break;
      const a = aiAction(s, pid, memos[pid], rand)!;
      const before = s.turn;
      s = applyAction(s, pid, a).state;
      for (const l of s.log) {
        if (l.id <= seen) continue;
        if (l.event?.kind === 'move') hits[l.event.to]++;
      }
      seen = s.logSeq;
      if (s.turn !== before || s.phase === 'gameover') turns++;
    }
  }
  return hits.map((h) => h / turns);
}

const nice = (n: number) => (n < 20 ? Math.max(1, Math.round(n)) : n < 100 ? Math.round(n / 5) * 5 : n < 1000 ? Math.round(n / 25) * 25 : Math.round(n / 50) * 50);

export function balance(board: BoardId, odds: number[]) {
  const b = boardFor({ board });
  const rows: { g: GroupId; payback: number[] }[] = [];
  for (const g of b.groups) {
    const spaces = b.groupSpaces[g]!;
    const price = spaces.reduce((t, i) => t + (b.spaces[i] as { price: number }).price, 0);
    const payback = LEVELS.map((_, L) => {
      const invest = price + L * GROUPS[g].buildCost * spaces.length;
      const income = spaces.reduce((t, i) => {
        const r = (b.spaces[i] as { rent: readonly number[] }).rent;
        return t + odds[i] * (L === 0 ? r[0] * 2 : r[L]);
      }, 0);
      return invest / income;
    });
    rows.push({ g, payback });
  }
  // Start from the median payback across sets at each level.
  const target = LEVELS.map((_, L) => {
    const v = rows.map((r) => r.payback[L]).sort((a, c) => a - c);
    return v[Math.floor(v.length / 2)];
  });
  // Keep the total visit fees the board earns at each level the same as before,
  // so games don't get longer or shorter: only who earns them changes.
  const income = (g: GroupId, L: number) => {
    const spaces = b.groupSpaces[g]!;
    return spaces.reduce((t, i) => t + odds[i] * ((b.spaces[i] as { rent: readonly number[] }).rent[L] * (L === 0 ? 2 : 1)), 0);
  };
  const pair = (g: GroupId) => (b.groupSpaces[g]!.length === 2 ? PAIR_PENALTY : 1);
  for (let L = 0; L < LEVELS.length; L++) {
    const before = rows.reduce((t, r) => t + income(r.g, L), 0);
    const after = rows.reduce((t, r) => t + (income(r.g, L) * r.payback[L]) / (target[L] * pair(r.g)), 0);
    target[L] *= after / before;
  }
  const out: Record<string, { rent: number[] }> = {};
  for (const { g, payback } of rows) {
    const spaces = b.groupSpaces[g]!;
    const want = target.map((t) => t * pair(g));
    for (const i of spaces) {
      const d = b.spaces[i] as { name: string; rent: readonly number[] };
      const rent = d.rent.map((r, L) => nice(r * (payback[L] / want[L])));
      for (let L = 1; L < rent.length; L++) rent[L] = Math.max(rent[L], rent[L - 1] + 5);
      out[d.name.replace(/­/g, '')] = { rent };
    }
  }
  return { rows, target, out };
}

if (import.meta.main) {
  for (const board of ['classic', 'giant'] as BoardId[]) {
    const odds = landingOdds(board);
    const b = boardFor({ board });
    console.log(`\n=== ${board}: landings per 100 player turns ===`);
    console.log(b.spaces.map((d, i) => `${i} ${d.name.replace(/­/g, '')}: ${(odds[i] * 100).toFixed(2)}`).join('\n'));
    const { rows, target, out } = balance(board, odds);
    console.log(`\n=== ${board}: opponent turns to pay back (lower = stronger) ===`);
    console.log(['set'.padEnd(16), ...LEVELS.map((l) => l.padStart(9))].join(''));
    for (const r of rows) console.log([GROUPS[r.g].name.padEnd(16), ...r.payback.map((p) => p.toFixed(0).padStart(9))].join(''));
    console.log(['target'.padEnd(16), ...target.map((p) => p.toFixed(0).padStart(9))].join(''));
    console.log(`\n=== ${board}: Fair Fur fees ===`);
    for (const [name, t] of Object.entries(out)) console.log(`      '${name}': { rent: [${t.rent.join(', ')}] },`);
  }
}
