/**
 * Compares house-rule combinations with AI-vs-AI games, to check that none of
 * them makes games drag on forever or lets one cat run away with it.
 *
 *   bun scripts/houserules.ts --games 300
 */
import { aiAction, aiPlayersWithWork, newMemo } from '../src/engine/ai';
import { applyAction, createGame, netWorth } from '../src/engine/game';
import type { GameSettings, GameState, SeatConfig } from '../src/engine/types';

const args = process.argv.slice(2);
const games = Number(args[args.indexOf('--games') + 1]) || 200;
const MAX_ROUNDS = 150;

function mulberry(seed: number) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function playOut(settings: Partial<GameSettings>, seed: number, diffs = ['normal', 'normal', 'normal']) {
  const seats: SeatConfig[] = diffs.map((d, i) => ({ id: `p${i}`, name: `P${i}`, token: 'cat_face', kind: 'ai', difficulty: d as 'normal' }));
  let s: GameState = createGame(seats, { startingCash: 1500, quickDeal: 0, roundLimit: MAX_ROUNDS, autoSell: true, ...settings }, seed);
  const memos: Record<string, ReturnType<typeof newMemo>> = {};
  const rand = mulberry(seed);
  let leadChanges = 0;
  let leader = '';
  let lastRound = 0;
  for (let step = 0; step < 60000 && s.phase !== 'gameover'; step++) {
    const pid = aiPlayersWithWork(s).find((id) => aiAction(s, id, (memos[id] ??= newMemo()), rand));
    if (!pid) throw new Error('stuck');
    const r = applyAction(s, pid, aiAction(s, pid, memos[pid], rand)!);
    if (r.error) throw new Error(r.error);
    s = r.state;
    if (s.round !== lastRound) {
      lastRound = s.round;
      const top = [...s.players].sort((a, b) => netWorth(s, b.id) - netWorth(s, a.id))[0].id;
      if (top !== leader) {
        if (leader) leadChanges++;
        leader = top;
      }
    }
  }
  return { s, rounds: s.round, finished: s.players.filter((p) => !p.bankrupt).length === 1, leadChanges };
}

if (import.meta.main) {
  const combos: [string, Partial<GameSettings>][] = [
    ['original', { autoSell: false }],
    ['scramble', {}],
    ['fair fur', { balanced: true }],
    ['soft paws', { softPaws: true }],
    ['kibble', { dividends: true }],
    ['soft paws + kibble', { softPaws: true, dividends: true }],
    ['all three', { balanced: true, softPaws: true, dividends: true }],
    ['giant', { board: 'giant' }],
    ['giant, all three', { board: 'giant', balanced: true, softPaws: true, dividends: true }],
  ];
  console.log('rules'.padEnd(22), 'finished', 'median rounds', 'lead changes');
  for (const [name, settings] of combos) {
    const rounds: number[] = [];
    let finished = 0;
    let changes = 0;
    for (let seed = 1; seed <= games; seed++) {
      const r = playOut(settings, seed);
      rounds.push(r.rounds);
      if (r.finished) finished++;
      changes += r.leadChanges;
    }
    rounds.sort((a, b) => a - b);
    console.log(name.padEnd(22), `${Math.round((finished / games) * 100)}%`.padStart(8), String(rounds[Math.floor(games / 2)]).padStart(13), (changes / games).toFixed(1).padStart(12));
  }
}
