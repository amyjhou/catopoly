import { AI, APP, RULES, TEXT, TOKENS, UI, type Difficulty } from '../config';
import { aiAction, aiPlayersWithWork, difficultyForElo, matchingPreset, newMemo, presetProfile, type AiMemo } from '../engine/ai';
import { applyAction, createGame, currentPlayer, getPlayer } from '../engine/game';
import type { Action, AiProfile, GameSettings, GameState, SeatConfig } from '../engine/types';
import { animationMs } from '../ui/useAnimator';
import { ManualLinks, makeRoomCode, roomTransport, type Transport } from './transport';

export type Role = 'local' | 'host' | 'guest';
export type Screen = 'home' | 'setup' | 'join' | 'game';
export type NetStatus = 'idle' | 'connecting' | 'open' | 'connected' | 'hostAway';

export interface Lobby {
  seats: SeatConfig[];
  settings: GameSettings;
}

export interface Profile {
  pid: string;
  name: string;
  token: string;
}

export interface Emote {
  id: number;
  pid: string;
  emoji: string;
}

export interface Snapshot {
  screen: Screen;
  role: Role;
  roomCode: string | null;
  net: NetStatus;
  lobby: Lobby;
  game: GameState | null;
  /** Player ids that this device controls. */
  me: string[];
  online: Record<string, boolean>;
  emotes: Emote[];
  error: string | null;
  manual: ManualLinks | null;
}

type HostMsg =
  | { t: 'lobby'; host: true; lobby: Lobby }
  | { t: 'state'; host: true; game: GameState; lobby: Lobby }
  | { t: 'reject'; host: true; reason: string }
  | { t: 'emote'; host: true; pid: string; emoji: string }
  | { t: 'error'; host: true; pid: string; error: string }
  | { t: 'online'; host: true; online: Record<string, boolean> };

type GuestMsg =
  | { t: 'hello'; pid: string; name: string; token: string }
  | { t: 'act'; pid: string; action: Action }
  | { t: 'emote'; pid: string; emoji: string }
  | { t: 'seat'; pid: string; name: string; token: string };

const defaultSettings = (): GameSettings => ({
  startingCash: RULES.startingCash,
  quickDeal: RULES.defaultQuickDeal,
  roundLimit: RULES.defaultRoundLimit,
  declineMode: RULES.defaultDeclineMode,
  board: RULES.defaultBoard,
  autoSell: RULES.defaultAutoSell,
  balanced: RULES.defaultBalanced,
  softPaws: false,
  dividends: false,
  firstTurn: 'random',
});

const rid = () => Math.random().toString(36).slice(2, 10);

function load<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function save(key: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full or blocked */
  }
}

export function loadProfile(): Profile {
  const p = load<Profile>(APP.storageKeys.profile);
  if (p?.pid) return p;
  const names = TEXT.setup.defaultNames;
  const fresh = { pid: rid(), name: names[Math.floor(Math.random() * names.length)], token: TOKENS[Math.floor(Math.random() * 4)].id };
  save(APP.storageKeys.profile, fresh);
  return fresh;
}
export function saveProfile(p: Profile) {
  save(APP.storageKeys.profile, p);
}

export function hasSave(): Role | null {
  if (load(APP.storageKeys.hostSave)) return 'host';
  if (load(APP.storageKeys.localSave)) return 'local';
  if (load(APP.storageKeys.guestSave)) return 'guest';
  return null;
}

class Session {
  private snap: Snapshot = {
    screen: 'home',
    role: 'local',
    roomCode: null,
    net: 'idle',
    lobby: { seats: [], settings: defaultSettings() },
    game: null,
    me: [],
    online: {},
    emotes: [],
    error: null,
    manual: null,
  };
  private listeners = new Set<() => void>();
  private transports: Transport[] = [];
  private peerPid = new Map<string, string>();
  private hostPeer: string | null = null;
  private memos: Record<string, AiMemo> = {};
  private aiTimer: ReturnType<typeof setTimeout> | null = null;
  private emoteSeq = 0;
  /** When the screen will have finished playing out the latest moves (ms timestamp). */
  private busyUntil = 0;
  private profile: Profile = loadProfile();
  /** Called when a room turns out to be for the card game. Takes over the open connection. */
  onCardRoom?: (code: string, t: Transport, host: string) => void;

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  get = () => this.snap;

  private set(patch: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((l) => l());
  }

  setProfile(p: Partial<Profile>) {
    this.profile = { ...this.profile, ...p };
    saveProfile(this.profile);
    // Keep our own seat in sync while in a lobby.
    if (!this.snap.game && this.snap.screen === 'setup') {
      this.updateSeat(this.profile.pid, { name: this.profile.name, token: this.profile.token });
    }
    if (this.snap.role === 'guest' && !this.snap.game) {
      this.toHost({ t: 'seat', pid: this.profile.pid, name: this.profile.name, token: this.profile.token });
    }
  }
  getProfile = () => this.profile;

  goHome() {
    this.teardown();
    this.set({ screen: 'home', game: null, roomCode: null, net: 'idle', me: [], error: null, manual: null, online: {} });
  }

  clearError() {
    this.set({ error: null });
  }

  // ---------------------------------------------------------------------
  // Setup
  // ---------------------------------------------------------------------

  private mySeat(): SeatConfig {
    return { id: this.profile.pid, name: this.profile.name, token: this.profile.token, kind: 'human', difficulty: AI.defaultDifficulty };
  }

  startLocalSetup() {
    this.teardown();
    const ai = this.makeAiSeat([this.mySeat()]);
    this.set({ screen: 'setup', role: 'local', roomCode: null, net: 'idle', game: null, me: [this.profile.pid], lobby: { seats: [this.mySeat(), ai], settings: defaultSettings() } });
  }

  startHosting() {
    this.teardown();
    const code = makeRoomCode();
    this.set({ screen: 'setup', role: 'host', roomCode: code, net: 'connecting', game: null, me: [this.profile.pid], lobby: { seats: [this.mySeat()], settings: defaultSettings() }, online: { [this.profile.pid]: true } });
    this.openHostNet(code);
  }

  openJoin(code = '') {
    this.teardown();
    this.set({ screen: 'join', role: 'guest', roomCode: code.toUpperCase(), net: 'idle', game: null, me: [this.profile.pid] });
  }

  /** `open` is a connection the card game already made to this room's host. */
  joinRoom(code: string, open?: { t: Transport; host: string }) {
    this.teardown();
    const clean = code.trim().toUpperCase();
    this.set({ role: 'guest', roomCode: clean, net: 'connecting', me: [this.profile.pid], error: null });
    if (clean) save(APP.storageKeys.guestSave, { code: clean });
    this.attachGuest(open?.t ?? roomTransport(clean), open?.host);
  }

  /** Guest: paste an invite code, get a reply code back. */
  async joinManual(invite: string): Promise<string> {
    this.teardown();
    const links = new ManualLinks();
    this.set({ role: 'guest', roomCode: null, net: 'connecting', me: [this.profile.pid], manual: links });
    this.attachGuest(links);
    return links.answerInvite(invite);
  }

  /** Host: enable invite codes alongside the room code. */
  hostManual(): ManualLinks {
    if (this.snap.manual) return this.snap.manual;
    const links = new ManualLinks();
    this.attachHost(links);
    this.set({ manual: links });
    return links;
  }

  private makeAiSeat(existing: SeatConfig[], difficulty: Difficulty = AI.defaultDifficulty): SeatConfig {
    const usedNames = new Set(existing.map((s) => s.name));
    const usedTokens = new Set(existing.map((s) => s.token));
    const name = AI.names.find((n) => !usedNames.has(n)) ?? `Cat ${existing.length + 1}`;
    const token = freeToken(usedTokens);
    return { id: `ai-${rid()}`, name, token, kind: 'ai', difficulty, ai: presetProfile(difficulty) };
  }

  addAi() {
    const seats = this.snap.lobby.seats;
    if (seats.length >= RULES.maxPlayers) return;
    this.setLobby({ ...this.snap.lobby, seats: [...seats, this.makeAiSeat(seats)] });
  }

  addLocalHuman() {
    const seats = this.snap.lobby.seats;
    if (seats.length >= RULES.maxPlayers) return;
    const used = new Set(seats.map((s) => s.name));
    let n = seats.length + 1;
    while (used.has(TEXT.setup.playerName(n))) n++;
    const { ai: _ai, ...base } = this.makeAiSeat(seats);
    const seat: SeatConfig = { ...base, id: `local-${rid()}`, kind: 'human', name: TEXT.setup.playerName(n) };
    this.setLobby({ ...this.snap.lobby, seats: [...seats, seat] });
    this.set({ me: [...this.snap.me, seat.id] });
  }

  removeSeat(id: string) {
    if (id === this.profile.pid) return;
    this.setLobby({ ...this.snap.lobby, seats: this.snap.lobby.seats.filter((s) => s.id !== id) });
    this.set({ me: this.snap.me.filter((m) => m !== id) });
  }

  /** Move a seat one place up (-1) or down (+1). Seat order is turn order. */
  moveSeat(id: string, dir: -1 | 1) {
    const seats = [...this.snap.lobby.seats];
    const i = seats.findIndex((s) => s.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= seats.length) return;
    [seats[i], seats[j]] = [seats[j], seats[i]];
    this.setLobby({ ...this.snap.lobby, seats });
  }

  updateSeat(id: string, patch: Partial<SeatConfig>) {
    this.setLobby({ ...this.snap.lobby, seats: this.snap.lobby.seats.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  }

  /** Give an AI seat one of the Easy / Normal / Hard presets. */
  setAiPreset(id: string, difficulty: Difficulty) {
    this.updateSeat(id, { difficulty, ai: presetProfile(difficulty) });
  }

  /** Tune an AI seat by hand. Its think time follows the nearest preset. */
  setAiProfile(id: string, ai: AiProfile) {
    this.updateSeat(id, { ai, difficulty: matchingPreset(ai) ?? difficultyForElo(ai.elo) });
  }

  setSettings(patch: Partial<GameSettings>) {
    this.setLobby({ ...this.snap.lobby, settings: { ...this.snap.lobby.settings, ...patch } });
  }

  private setLobby(lobby: Lobby) {
    this.set({ lobby });
    if (this.snap.role === 'host') this.broadcast({ t: 'lobby', host: true, lobby });
  }

  startGame() {
    const { seats, settings } = this.snap.lobby;
    if (seats.length < RULES.minPlayers) return;
    const game = createGame(tidySeats(seats), settings);
    this.memos = {};
    this.set({ game, screen: 'game' });
    this.afterChange();
  }

  // ---------------------------------------------------------------------
  // Resume
  // ---------------------------------------------------------------------

  resume() {
    const host = load<{ code: string; lobby: Lobby; game: GameState }>(APP.storageKeys.hostSave);
    if (host) {
      this.teardown();
      this.set({ screen: 'game', role: 'host', roomCode: host.code, net: 'connecting', lobby: host.lobby, game: host.game, me: [this.profile.pid], online: { [this.profile.pid]: true } });
      this.openHostNet(host.code);
      this.scheduleAi();
      return;
    }
    const local = load<{ lobby: Lobby; game: GameState; me: string[] }>(APP.storageKeys.localSave);
    if (local) {
      this.teardown();
      this.set({ screen: 'game', role: 'local', roomCode: null, lobby: local.lobby, game: local.game, me: local.me });
      this.scheduleAi();
      return;
    }
    const guest = load<{ code: string }>(APP.storageKeys.guestSave);
    if (guest) {
      this.set({ screen: 'join' });
      this.joinRoom(guest.code);
    }
  }

  discardSave() {
    save(APP.storageKeys.hostSave, null);
    save(APP.storageKeys.localSave, null);
    save(APP.storageKeys.guestSave, null);
    this.set({});
  }

  // ---------------------------------------------------------------------
  // Playing
  // ---------------------------------------------------------------------

  act(pid: string, action: Action) {
    if (!this.snap.me.includes(pid)) return;
    if (this.snap.role === 'guest') {
      this.toHost({ t: 'act', pid, action });
      return;
    }
    this.applyLocal(pid, action);
  }

  emote(emoji: string) {
    const pid = this.profile.pid;
    if (this.snap.role === 'guest') this.toHost({ t: 'emote', pid, emoji });
    else this.broadcast({ t: 'emote', host: true, pid, emoji });
    this.showEmote(pid, emoji);
  }

  private showEmote(pid: string, emoji: string) {
    const e = { id: ++this.emoteSeq, pid, emoji };
    this.set({ emotes: [...this.snap.emotes, e].slice(-6) });
    setTimeout(() => this.set({ emotes: this.snap.emotes.filter((x) => x.id !== e.id) }), UI.emoteMs);
  }

  private applyLocal(pid: string, action: Action): string | undefined {
    const g = this.snap.game;
    if (!g) return TEXT.errors.invalid;
    const r = applyAction(g, pid, action);
    if (r.error) {
      if (this.snap.me.includes(pid)) this.set({ error: r.error });
      return r.error;
    }
    this.set({ game: r.state });
    this.afterChange(g.logSeq);
    return undefined;
  }

  private afterChange(prevSeq?: number) {
    const { game, lobby, role, roomCode, me } = this.snap;
    if (!game) return;
    if (prevSeq !== undefined) this.busyUntil = Math.max(this.busyUntil, Date.now()) + animationMs(game, prevSeq);
    if (role === 'host') {
      this.broadcast({ t: 'state', host: true, game, lobby });
      save(APP.storageKeys.hostSave, game.phase === 'gameover' ? null : { code: roomCode, lobby, game });
    } else if (role === 'local') {
      save(APP.storageKeys.localSave, game.phase === 'gameover' ? null : { lobby, game, me });
    }
    this.scheduleAi();
  }

  private scheduleAi() {
    if (this.aiTimer) return;
    const g = this.snap.game;
    if (!g || g.phase === 'gameover' || this.snap.role === 'guest') return;
    const who = aiPlayersWithWork(g);
    if (!who.length) return;
    const p = getPlayer(g, who[0])!;
    this.aiTimer = setTimeout(() => {
      this.aiTimer = null;
      this.runAi();
    }, Math.max(0, this.busyUntil - Date.now()) + AI.thinkMs[p.difficulty]);
  }

  private runAi() {
    const g = this.snap.game;
    if (!g) return;
    for (const pid of aiPlayersWithWork(g)) {
      const a = aiAction(g, pid, (this.memos[pid] ??= newMemo()));
      if (!a) continue;
      const r = applyAction(g, pid, a);
      if (r.error) {
        // Safety net: never let a confused AI stall the game.
        const fallback = applyAction(g, pid, fallbackAction(g, pid));
        if (!fallback.error) {
          this.set({ game: fallback.state });
          this.afterChange(g.logSeq);
        }
        return;
      }
      this.set({ game: r.state });
      this.afterChange(g.logSeq);
      return;
    }
  }

  // ---------------------------------------------------------------------
  // Network: host side
  // ---------------------------------------------------------------------

  private openHostNet(code: string) {
    const t = roomTransport(code);
    this.attachHost(t);
    // Trystero is ready as soon as it's created; there is no "open" callback.
    setTimeout(() => this.snap.net === 'connecting' && this.set({ net: 'open' }), 400);
  }

  private attachHost(t: Transport) {
    this.transports.push(t);
    t.onMessage((raw, peer) => this.onHostMsg(raw as GuestMsg, peer, t));
    t.onPeerJoin((peer) => {
      // Tell newcomers what's going on; they reply with hello.
      const { game, lobby } = this.snap;
      t.send(game ? { t: 'state', host: true, game, lobby } : { t: 'lobby', host: true, lobby }, peer);
    });
    t.onPeerLeave((peer) => {
      const pid = this.peerPid.get(peer);
      this.peerPid.delete(peer);
      if (pid && ![...this.peerPid.values()].includes(pid)) this.setOnline(pid, false);
    });
  }

  private setOnline(pid: string, on: boolean) {
    const online = { ...this.snap.online, [pid]: on };
    this.set({ online });
    this.broadcast({ t: 'online', host: true, online });
  }

  private onHostMsg(m: GuestMsg, peer: string, t: Transport) {
    if (!m || typeof m !== 'object' || !('t' in m)) return;
    // Someone looking for a card game: our lobby message already sent them the right way.
    if ('game' in m) return;
    const { game, lobby } = this.snap;
    switch (m.t) {
      case 'hello': {
        if (game) {
          if (!game.players.some((p) => p.id === m.pid)) {
            t.send({ t: 'reject', host: true, reason: TEXT.room.gameStarted }, peer);
            return;
          }
        } else if (!lobby.seats.some((s) => s.id === m.pid)) {
          if (lobby.seats.length >= RULES.maxPlayers) {
            t.send({ t: 'reject', host: true, reason: TEXT.room.full }, peer);
            return;
          }
          const usedTokens = new Set(lobby.seats.map((s) => s.token));
          const token = usedTokens.has(m.token) ? (TOKENS.find((x) => !usedTokens.has(x.id))?.id ?? m.token) : m.token;
          this.setLobby({ ...lobby, seats: [...lobby.seats, { id: m.pid, name: m.name.slice(0, 20), token, kind: 'human', difficulty: AI.defaultDifficulty }] });
        }
        this.peerPid.set(peer, m.pid);
        this.setOnline(m.pid, true);
        const s = this.snap;
        t.send(s.game ? { t: 'state', host: true, game: s.game, lobby: s.lobby } : { t: 'lobby', host: true, lobby: s.lobby }, peer);
        break;
      }
      case 'seat': {
        if (game || this.peerPid.get(peer) !== m.pid) return;
        this.updateSeat(m.pid, { name: m.name.slice(0, 20), token: m.token });
        break;
      }
      case 'act': {
        if (this.peerPid.get(peer) !== m.pid) return;
        const err = this.applyLocal(m.pid, m.action);
        if (err) t.send({ t: 'error', host: true, pid: m.pid, error: err }, peer);
        break;
      }
      case 'emote': {
        if (this.peerPid.get(peer) !== m.pid) return;
        this.showEmote(m.pid, m.emoji);
        this.broadcast({ t: 'emote', host: true, pid: m.pid, emoji: m.emoji });
        break;
      }
    }
  }

  private broadcast(msg: HostMsg) {
    for (const t of this.transports) t.send(msg);
  }

  // ---------------------------------------------------------------------
  // Network: guest side
  // ---------------------------------------------------------------------

  private attachGuest(t: Transport, host?: string) {
    this.transports.push(t);
    const hello = (peer?: string) => t.send({ t: 'hello', pid: this.profile.pid, name: this.profile.name, token: this.profile.token }, peer);
    // False once the card game has taken this connection over.
    const mine = () => this.transports.includes(t);
    if (host) hello(host);
    t.onPeerJoin((peer) => mine() && hello(peer));
    t.onPeerLeave((peer) => {
      if (mine() && peer === this.hostPeer) this.set({ net: 'hostAway' });
    });
    t.onMessage((raw, peer) => {
      const m = raw as HostMsg;
      if (!mine() || !m || typeof m !== 'object' || !('host' in m)) return;
      if ('game' in m && typeof m.game === 'string') {
        // This room is for the card game, so hand over to it.
        const code = this.snap.roomCode ?? '';
        save(APP.storageKeys.guestSave, null);
        this.transports = this.transports.filter((x) => x !== t);
        this.set({ manual: null });
        this.goHome();
        this.onCardRoom?.(code, t, peer);
        return;
      }
      if (this.hostPeer !== peer) {
        this.hostPeer = peer;
        if (m.t !== 'reject') hello(peer);
      }
      switch (m.t) {
        case 'lobby':
          this.set({ lobby: m.lobby, net: 'connected', screen: 'setup' });
          break;
        case 'state':
          this.set({ lobby: m.lobby, game: m.game, net: 'connected', screen: 'game' });
          if (m.game.phase === 'gameover') save(APP.storageKeys.guestSave, null);
          break;
        case 'reject':
          this.set({ error: m.reason, net: 'idle' });
          save(APP.storageKeys.guestSave, null);
          break;
        case 'emote':
          if (m.pid !== this.profile.pid) this.showEmote(m.pid, m.emoji);
          break;
        case 'error':
          if (m.pid === this.profile.pid) this.set({ error: m.error });
          break;
        case 'online':
          this.set({ online: m.online });
          break;
      }
    });
  }

  private toHost(msg: GuestMsg) {
    for (const t of this.transports) t.send(msg, this.hostPeer ?? undefined);
  }

  private teardown() {
    if (this.aiTimer) clearTimeout(this.aiTimer);
    this.aiTimer = null;
    this.transports.forEach((t) => t.close());
    this.transports = [];
    this.peerPid.clear();
    this.hostPeer = null;
    this.snap.manual?.close();
  }

  /** Leave the current game but keep its save so it can be resumed. */
  leave() {
    this.goHome();
  }
}

/** A free token, picked at random so new seats don't all get the same few. */
function freeToken(used: Set<string>): string {
  const free = TOKENS.filter((t) => !used.has(t.id));
  return free.length ? free[Math.floor(Math.random() * free.length)].id : TOKENS[0].id;
}

/** Fill in blank names and tell apart players with the same name before a game starts. */
export function tidySeats(seats: SeatConfig[]): SeatConfig[] {
  const used = new Set<string>();
  return seats.map((s, i) => {
    const base = s.name.trim().slice(0, 20) || (s.kind === 'ai' ? (AI.names[i] ?? `Cat ${i + 1}`) : TEXT.setup.playerName(i + 1));
    let name = base;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = `${base.slice(0, 17)} ${k}`;
    used.add(name.toLowerCase());
    return { ...s, name };
  });
}

function fallbackAction(g: GameState, pid: string): Action {
  if (g.trade?.to === pid) return { type: 'respondTrade', accept: false };
  if (g.phase === 'auction') return { type: 'bid', amount: 0 };
  if (g.phase === 'debt') return { type: 'bankrupt' };
  if (currentPlayer(g).id === pid) {
    if (g.phase === 'buy') return { type: 'decline' };
    if (g.phase === 'roll') return { type: 'roll' };
    return { type: 'endTurn' };
  }
  return { type: 'endTurn' };
}

export const session = new Session();
