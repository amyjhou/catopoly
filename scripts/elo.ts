/**
 * Measures the AI Elo scale.
 *
 *   bun scripts/elo.ts               # 200 games per pairing
 *   bun scripts/elo.ts --games 400
 *
 * It plays two-cat AI games between several skill levels on the classic board
 * (150-round limit by default, richest cat wins; --rounds to change), fits Elo ratings to the results and pins
 * the Normal preset at 1200. Copy the printed table into AI.eloTable in
 * src/config.ts.
 */
import { AI } from '../src/config';
import { aiAction, aiPlayersWithWork, newMemo } from '../src/engine/ai';
import { applyAction, createGame } from '../src/engine/game';
import type { GameState, SeatConfig } from '../src/engine/types';

const args = process.argv.slice(2);
const games = Number(args[args.indexOf('--games') + 1]) || 200;
const RL = Number(args[args.indexOf("--rounds") + 1]) || 150;
const LEVELS: number[] = args.includes("--levels") ? JSON.parse(args[args.indexOf("--levels") + 1]) : [0, 0.1, 0.2, 0.4, 0.55, 0.75, 1];
// --set '{"reserve":[100,100]}' tries other AI settings without editing config.
const over = args.includes('--set') ? JSON.parse(args[args.indexOf('--set') + 1]) : {};
Object.assign(AI as object, over);

// Measure in raw skill: make "Elo" mean skill × 1000 while this script runs.
(AI as unknown as { eloTable: [number, number][] }).eloTable = [[0, 0], [1, 1000]];

function mulberry(seed: number) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seat = (i: number, skill: number): SeatConfig => ({
  id: `p${i}`, name: `P${i}`, token: 'cat_face', kind: 'ai', difficulty: 'normal',
  ai: { elo: skill * 1000, caution: 50, building: 50, trading: 50, bidding: 50 },
});

/** 1 if the first seat wins, 0 if the second does, 0.5 for neither. */
function play(a: number, b: number, seed: number): number {
  let s: GameState = createGame([seat(0, a), seat(1, b)], { startingCash: 1500, quickDeal: 0, roundLimit: RL }, seed);
  const memos: Record<string, ReturnType<typeof newMemo>> = {};
  const rand = mulberry(seed * 31 + 7);
  for (let steps = 0; s.phase !== 'gameover' && steps < 20000; steps++) {
    let acted = false;
    for (const pid of aiPlayersWithWork(s)) {
      const act = aiAction(s, pid, (memos[pid] ??= newMemo()), rand);
      if (!act) continue;
      const r = applyAction(s, pid, act);
      if (r.error) throw new Error(r.error);
      s = r.state;
      acted = true;
      break;
    }
    if (!acted) break;
  }
  return s.winner === 'p0' ? 1 : s.winner === 'p1' ? 0 : 0.5;
}

// score[i][j] = points level i took off level j; n[i][j] = games between them
const k = LEVELS.length;
const score = LEVELS.map(() => new Array(k).fill(0));
const n = LEVELS.map(() => new Array(k).fill(0));
let seed = 1;
for (let i = 0; i < k; i++)
  for (let j = i + 1; j < k; j++)
    for (let g = 0; g < games; g++) {
      seed++;
      const first = g % 2 === 0;
      const r = first ? play(LEVELS[i], LEVELS[j], seed) : 1 - play(LEVELS[j], LEVELS[i], seed);
      score[i][j] += r;
      score[j][i] += 1 - r;
      n[i][j]++;
      n[j][i]++;
    }

// Fit Elo by gradient ascent on the log-likelihood.
const elo = new Array(k).fill(0);
const expect = (x: number, y: number) => 1 / (1 + 10 ** ((y - x) / 400));
for (let it = 0; it < 5000; it++) {
  for (let i = 0; i < k; i++) {
    let grad = 0;
    for (let j = 0; j < k; j++) if (n[i][j]) grad += score[i][j] - n[i][j] * expect(elo[i], elo[j]);
    elo[i] += grad * 0.5;
  }
}
// Skill should never cost strength; smooth out noise so the scale only goes up.
for (let i = 1; i < k; i++) elo[i] = Math.max(elo[i], elo[i - 1] + 1);
// Pin Normal at 1200.
const at = (t: number) => {
  for (let i = 1; i < k; i++) if (t <= LEVELS[i]) return elo[i - 1] + ((elo[i] - elo[i - 1]) * (t - LEVELS[i - 1])) / (LEVELS[i] - LEVELS[i - 1]);
  return elo[k - 1];
};
const shift = 1200 - at(AI.presetSkill.normal);
console.log('win rates (row vs column):');
for (let i = 0; i < k; i++) console.log(LEVELS[i].toFixed(2).padStart(5), LEVELS.map((_, j) => (n[i][j] ? (score[i][j] / n[i][j]).toFixed(2) : '  - ')).join('  '));
console.log('\neloTable: [');
for (let i = 0; i < k; i++) console.log(`  [${LEVELS[i]}, ${Math.round(elo[i] + shift)}],`);
console.log(']');
