import { APP, FAMILY_IDS, HOGS, TEXT, TOKENS, UI, type Difficulty, type FamilyId } from '../config';
import { loadProfile, saveProfile, session, type NetStatus, type Profile } from '../net/session';
import { ManualLinks, makeRoomCode, roomTransport, type Transport } from '../net/transport';
import { hogAi, randomFamilies } from './ai';
import { check, clone, foe, newMatch, play, viewFor } from './engine';
import { eventsSince, totalMs } from './timing';
import { LEARNER, TUTORIAL, scriptedMove, tutorialMatch } from './tutorial';
import type { HogAction, HogState, Side } from './types';

export interface HogSeat {
  id: string;
  name: string;
  token: string;
  families: [FamilyId, FamilyId];
  /** Set for computer players. */
  difficulty?: Difficulty;
  online: boolean;
}

export type HogScreen = 'off' | 'home' | 'cards' | 'join' | 'lobby' | 'match';

export interface HogSnapshot {
  screen: HogScreen;
  role: 'local' | 'host' | 'guest';
  roomCode: string | null;
  net: NetStatus;
  /** The person who opened the match, then their opponent. */
  seats: [HogSeat, HogSeat | null];
  /** The table as this player may see it. */
  view: HogState | null;
  side: Side;
  /** Which side the first seat plays. */
  hostSide: Side;
  /** Goes up with every new match, so the screen starts fresh. */
  matchNo: number;
  emotes: { id: number; mine: boolean; emoji: string }[];
  error: string | null;
  manual: ManualLinks | null;
  /** Position in the tutorial, or null outside it. */
  lesson: number | null;
}

/** What the first seat's device knows about a match. Only parts of it are ever sent. */
interface Match {
  state: HogState;
  hostSide: Side;
}

type Lobby = Pick<HogSnapshot, 'seats' | 'hostSide' | 'matchNo'>;
/** Marks card game messages, because both games use the same kind of room. */
const TAG = { game: 'hogs' as const };
type HostMsg = typeof TAG & { host: true } & (
    | { t: 'hogLobby'; lobby: Lobby }
    | { t: 'hogState'; lobby: Lobby; view: HogState }
    | { t: 'reject'; reason: string }
    | { t: 'emote'; emoji: string }
  );
type GuestMsg = typeof TAG & (
    | { t: 'hello' | 'seat'; pid: string; name: string; token: string; families: [FamilyId, FamilyId] }
    | { t: 'act'; seq: number; action: HogAction }
    | { t: 'emote'; emoji: string }
  );

function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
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

const KEYS = HOGS.storageKeys;
const okFamilies = (f: unknown): f is [FamilyId, FamilyId] => Array.isArray(f) && f.length === 2 && f[0] !== f[1] && f.every((x) => FAMILY_IDS.includes(x));

class HogSession {
  private snap: HogSnapshot;
  private listeners = new Set<() => void>();
  private match: Match | null = null;
  private transports: Transport[] = [];
  private hostPeer: string | null = null;
  /** The guest's current connection. */
  private guest: { peer: string; via: Transport } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busyUntil = 0;
  private emoteSeq = 0;
  private lessonMoves = 0;
  private lessonTurn = 0;

  constructor() {
    this.snap = {
      screen: 'off',
      role: 'local',
      roomCode: null,
      net: 'idle',
      seats: [this.mySeat(), null],
      view: null,
      side: 0,
      hostSide: 0,
      matchNo: 0,
      emotes: [],
      error: null,
      manual: null,
      lesson: null,
    };
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  get = () => this.snap;
  private set(patch: Partial<HogSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((l) => l());
  }

  // ---------------------------------------------------------------------
  // You
  // ---------------------------------------------------------------------

  myFamilies(): [FamilyId, FamilyId] {
    const f = load<unknown>(KEYS.deck);
    return okFamilies(f) ? f : ['zoomies', 'loafs'];
  }
  difficulty = (): Difficulty => load<Difficulty>(KEYS.difficulty) ?? 'easy';
  taught = () => load<boolean>(KEYS.taught) === true;

  private mySeat(): HogSeat {
    const p = loadProfile();
    return { id: p.pid, name: p.name, token: p.token, families: this.myFamilies(), online: true };
  }

  /** Change your name, cat or deck. Tells the other player while you're in a room. */
  setMe(patch: Partial<Pick<HogSeat, 'name' | 'token' | 'families'>>) {
    if (patch.families) save(KEYS.deck, patch.families);
    if (patch.name !== undefined || patch.token) {
      const { pid, name, token }: Profile = loadProfile();
      const next = { pid, name: patch.name ?? name, token: patch.token ?? token };
      saveProfile(next);
      session.setProfile(next);
    }
    const me = this.mySeat();
    const [a, b] = this.snap.seats;
    if (this.snap.role === 'guest') {
      this.set({ seats: b ? [a, me] : [a, b] });
      this.toHost({ ...TAG, t: 'seat', pid: me.id, name: me.name, token: me.token, families: me.families });
    } else this.setSeats([me, b]);
  }

  setDifficulty(difficulty: Difficulty) {
    save(KEYS.difficulty, difficulty);
    const [a, b] = this.snap.seats;
    if (b?.difficulty) this.setSeats([a, { ...b, difficulty }]);
  }

  /** Pick the computer's deck. */
  setTheirFamilies(families: [FamilyId, FamilyId]) {
    const [a, b] = this.snap.seats;
    if (b?.difficulty) this.setSeats([a, { ...b, families }]);
  }

  private setSeats(seats: HogSnapshot['seats']) {
    this.set({ seats });
    this.sendLobby();
  }

  // ---------------------------------------------------------------------
  // Getting around
  // ---------------------------------------------------------------------

  open() {
    this.teardown();
    this.set({ screen: 'home', role: 'local', seats: [this.mySeat(), null], roomCode: null, net: 'idle' });
  }
  /** Back to the front page of the whole app. */
  close() {
    this.teardown();
    this.set({ screen: 'off', roomCode: null, net: 'idle' });
  }
  showCards() {
    this.set({ screen: 'cards' });
  }
  clearError() {
    this.set({ error: null });
  }

  startVsComputer() {
    this.teardown();
    const token = TOKENS.find((t) => t.id !== loadProfile().token)!.id;
    const them: HogSeat = { id: 'computer', name: TEXT.hogs.computerName, token, families: randomFamilies(), difficulty: this.difficulty(), online: true };
    this.set({ screen: 'lobby', role: 'local', seats: [this.mySeat(), them], roomCode: null, net: 'idle' });
  }

  startHosting() {
    this.teardown();
    const code = makeRoomCode();
    this.set({ screen: 'lobby', role: 'host', seats: [this.mySeat(), null], roomCode: code, net: 'connecting' });
    this.openHostNet(code);
  }

  openJoin(code = '') {
    this.teardown();
    this.set({ screen: 'join', role: 'guest', seats: [this.mySeat(), null], roomCode: code.toUpperCase(), net: 'idle' });
  }

  /** `open` is a connection the board game already made to this room's host. */
  joinRoom(code: string, open?: { t: Transport; host: string }) {
    this.teardown();
    const clean = code.trim().toUpperCase();
    if (clean) save(KEYS.guestSave, { code: clean });
    this.set({ screen: 'join', role: 'guest', roomCode: clean, net: 'connecting', error: null });
    this.attachGuest(open?.t ?? roomTransport(clean), open?.host);
  }

  async joinManual(invite: string): Promise<string> {
    this.teardown();
    const links = new ManualLinks();
    this.set({ role: 'guest', roomCode: null, net: 'connecting', manual: links });
    this.attachGuest(links);
    return links.answerInvite(invite);
  }
  hostManual(): ManualLinks {
    if (this.snap.manual) return this.snap.manual;
    const links = new ManualLinks();
    this.attachHost(links);
    this.set({ manual: links });
    return links;
  }

  // ---------------------------------------------------------------------
  // Matches
  // ---------------------------------------------------------------------

  start() {
    const [a, b] = this.snap.seats;
    if (this.snap.role === 'guest' || !b) return;
    const hostSide: Side = Math.random() < 0.5 ? 0 : 1;
    const families = hostSide === 0 ? [a.families, b.families] : [b.families, a.families];
    this.begin({ state: newMatch(families as [HogSeat['families'], HogSeat['families']], Math.random), hostSide });
  }

  private begin(match: Match, lesson: number | null = null) {
    this.match = match;
    this.busyUntil = Date.now() + HOGS.showMs.turn;
    this.set({ screen: 'match', hostSide: match.hostSide, side: match.hostSide, matchNo: this.snap.matchNo + 1, lesson, view: viewFor(match.state, match.hostSide) });
    this.share();
  }

  /** After a match: back to choosing decks, with the same opponent. */
  backToLobby() {
    if (this.snap.role === 'guest') return;
    if (this.snap.lesson !== null) return this.open();
    this.stopTimer();
    this.match = null;
    this.clearSaves();
    this.set({ screen: 'lobby', view: null, seats: [this.mySeat(), this.snap.seats[1]] });
    this.sendLobby();
  }

  /** Play an action for the person using this device. */
  act(action: HogAction) {
    const { view, side, role, lesson } = this.snap;
    if (!view || check(view, side, action)) return;
    if (role === 'guest') {
      this.toHost({ ...TAG, t: 'act', seq: view.seq, action });
      return;
    }
    if (lesson !== null) {
      const step = TUTORIAL[lesson];
      if (!step?.want?.(view, action)) {
        this.set({ error: TEXT.hogs.tutorial.notYet });
        return;
      }
      this.set({ lesson: lesson + 1 });
    }
    this.apply(side, action);
  }

  private apply(side: Side, action: HogAction): boolean {
    const m = this.match;
    if (!m || m.state.waiting !== side || check(m.state, side, action)) return false;
    const next = clone(m.state);
    play(next, action);
    this.busyUntil = Math.max(this.busyUntil, Date.now()) + totalMs(eventsSince(next, m.state.seq), null);
    m.state = next;
    this.set({ view: viewFor(next, m.hostSide) });
    this.share();
    return true;
  }

  /** Save, send to the guest, and let the computer think. */
  private share() {
    const m = this.match;
    if (!m) return;
    const { role, roomCode, seats, lesson } = this.snap;
    if (lesson === null) {
      const over = m.state.phase === 'over';
      if (role === 'host') save(KEYS.hostSave, over ? null : { code: roomCode, seats, match: m });
      if (role === 'local') save(KEYS.localSave, over ? null : { seats, match: m });
    }
    this.sendState();
    this.scheduleComputer();
  }

  private scheduleComputer() {
    this.stopTimer();
    const m = this.match;
    if (!m || m.state.phase === 'over' || !this.snap.seats[1]?.difficulty || m.state.waiting === m.hostSide) return;
    this.timer = setTimeout(() => {
      const them = foe(m.hostSide);
      this.apply(them, this.snap.lesson !== null ? this.nextScripted(m.state) : hogAi(m.state, this.snap.seats[1]?.difficulty ?? 'normal'));
    }, Math.max(0, this.busyUntil - Date.now()) + HOGS.aiThinkMs);
  }
  private stopTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  // ---------------------------------------------------------------------
  // Tutorial
  // ---------------------------------------------------------------------

  startTutorial() {
    this.teardown();
    const them: HogSeat = { id: 'granny', name: TEXT.hogs.tutorial.opponent, token: 'cat', families: ['kittens', 'mischief'], difficulty: 'easy', online: true };
    this.lessonMoves = 0;
    this.lessonTurn = 0;
    this.set({ role: 'local', roomCode: null, net: 'idle', seats: [{ ...this.mySeat(), families: ['zoomies', 'loafs'] }, them] });
    this.begin({ state: tutorialMatch(), hostSide: LEARNER }, 0);
  }
  nextLesson() {
    if (this.snap.lesson !== null && !TUTORIAL[this.snap.lesson]?.want) this.set({ lesson: this.snap.lesson + 1 });
  }
  /** Finished or skipped: don't offer it again by itself. */
  endTutorial() {
    save(KEYS.taught, true);
    this.open();
  }
  markTaught() {
    save(KEYS.taught, true);
    this.set({});
  }
  private nextScripted(s: HogState): HogAction {
    if (this.lessonTurn !== s.turnNo) {
      this.lessonTurn = s.turnNo;
      this.lessonMoves = 0;
    }
    return scriptedMove(s, this.lessonMoves++);
  }

  // ---------------------------------------------------------------------
  // Picking a match back up
  // ---------------------------------------------------------------------

  hasSave = () => !!(load(KEYS.hostSave) ?? load(KEYS.localSave) ?? load(KEYS.guestSave));
  private clearSaves() {
    for (const k of [KEYS.hostSave, KEYS.localSave, KEYS.guestSave]) save(k, null);
  }
  discardSave() {
    this.clearSaves();
    this.set({});
  }
  resume() {
    const hosted = load<{ code: string; seats: HogSnapshot['seats']; match: Match }>(KEYS.hostSave);
    const local = load<{ seats: HogSnapshot['seats']; match: Match }>(KEYS.localSave);
    const guest = load<{ code: string }>(KEYS.guestSave);
    this.teardown();
    if (hosted) {
      const [a, b] = hosted.seats;
      this.set({ role: 'host', roomCode: hosted.code, net: 'connecting', seats: [a, b && { ...b, online: false }] });
      this.openHostNet(hosted.code);
      this.begin(hosted.match);
    } else if (local) {
      this.set({ role: 'local', roomCode: null, net: 'idle', seats: local.seats });
      this.begin(local.match);
    } else if (guest) this.joinRoom(guest.code);
  }

  // ---------------------------------------------------------------------
  // Network: first seat
  // ---------------------------------------------------------------------

  private lobby = (): Lobby => ({ seats: this.snap.seats, hostSide: this.snap.hostSide, matchNo: this.snap.matchNo });

  private openHostNet(code: string) {
    this.attachHost(roomTransport(code));
    setTimeout(() => this.snap.net === 'connecting' && this.set({ net: 'open' }), 400);
  }

  private attachHost(t: Transport) {
    this.transports.push(t);
    // Newcomers get no cards until they've said who they are.
    t.onPeerJoin((peer) => t.send({ ...TAG, host: true, t: 'hogLobby', lobby: { ...this.lobby(), seats: [this.snap.seats[0], null] } } satisfies HostMsg, peer));
    t.onPeerLeave((peer) => {
      if (this.guest?.peer !== peer) return;
      this.guest = null;
      const [a, b] = this.snap.seats;
      if (!b) return;
      // Someone who leaves mid-match keeps their place.
      this.set({ seats: [a, this.match ? { ...b, online: false } : null] });
    });
    t.onMessage((raw, peer) => {
      const m = raw as GuestMsg;
      if (!m || typeof m !== 'object' || m.game !== 'hogs') return;
      if (m.t === 'hello') return this.welcome(m, peer, t);
      if (this.guest?.peer !== peer) return;
      if (m.t === 'seat') this.seatGuest(m);
      else if (m.t === 'emote') this.showEmote(m.emoji, false);
      else if (m.t === 'act') {
        const state = this.match?.state;
        if (!state) return;
        const side = foe(this.match!.hostSide);
        // A tap made on an older table gets the current one back instead.
        if (m.seq !== state.seq || !this.apply(side, m.action)) this.sendState();
      }
    });
  }

  private welcome(m: Extract<GuestMsg, { t: 'hello' | 'seat' }>, peer: string, via: Transport) {
    const b = this.snap.seats[1];
    if (b && b.id !== m.pid && (b.online || this.match)) {
      via.send({ ...TAG, host: true, t: 'reject', reason: TEXT.room.full } satisfies HostMsg, peer);
      return;
    }
    this.guest = { peer, via };
    if (this.match && b) {
      this.set({ seats: [this.snap.seats[0], { ...b, online: true }] });
      this.sendState();
    } else this.seatGuest(m);
  }

  private seatGuest(m: Extract<GuestMsg, { t: 'hello' | 'seat' }>) {
    if (this.match) return;
    const families = okFamilies(m.families) ? m.families : randomFamilies();
    this.setSeats([this.snap.seats[0], { id: m.pid, name: String(m.name).slice(0, 20), token: m.token, families, online: true }]);
  }

  private toGuest(msg: HostMsg) {
    this.guest?.via.send(msg, this.guest.peer);
  }
  private sendLobby() {
    if (this.snap.role === 'host' && !this.match) this.toGuest({ ...TAG, host: true, t: 'hogLobby', lobby: this.lobby() });
  }
  private sendState() {
    if (this.snap.role !== 'host' || !this.match) return;
    this.toGuest({ ...TAG, host: true, t: 'hogState', lobby: this.lobby(), view: viewFor(this.match.state, foe(this.match.hostSide)) });
  }

  // ---------------------------------------------------------------------
  // Network: guest
  // ---------------------------------------------------------------------

  private attachGuest(t: Transport, host?: string) {
    this.transports.push(t);
    const me = () => this.mySeat();
    const hello = (peer: string) => {
      const s = me();
      t.send({ ...TAG, t: 'hello', pid: s.id, name: s.name, token: s.token, families: s.families } satisfies GuestMsg, peer);
    };
    // False once the board game has taken this connection over.
    const mine = () => this.transports.includes(t);
    if (host) hello(host);
    t.onPeerJoin((peer) => mine() && hello(peer));
    t.onPeerLeave((peer) => {
      if (mine() && peer === this.hostPeer) this.set({ net: 'hostAway' });
    });
    t.onMessage((raw, peer) => {
      const m = raw as HostMsg;
      if (!mine() || !m || typeof m !== 'object' || !('host' in m)) return;
      if (m.game !== 'hogs') {
        // This room is for the board game, so hand over to it.
        const code = this.snap.roomCode ?? '';
        save(KEYS.guestSave, null);
        this.transports = this.transports.filter((x) => x !== t);
        this.close();
        session.openJoin(code);
        session.joinRoom(code, { t, host: peer });
        return;
      }
      if (this.hostPeer !== peer) {
        this.hostPeer = peer;
        if (m.t !== 'reject') hello(peer);
      }
      switch (m.t) {
        case 'hogLobby':
          this.set({ ...m.lobby, seats: [m.lobby.seats[0], me()], net: 'connected', screen: 'lobby', view: null });
          break;
        case 'hogState':
          this.set({ ...m.lobby, view: m.view, side: foe(m.lobby.hostSide), net: 'connected', screen: 'match' });
          break;
        case 'reject':
          this.set({ error: m.reason, net: 'idle' });
          save(KEYS.guestSave, null);
          break;
        case 'emote':
          this.showEmote(m.emoji, false);
          break;
      }
    });
  }
  private toHost(msg: GuestMsg) {
    for (const t of this.transports) if (this.hostPeer) t.send(msg, this.hostPeer);
  }

  // ---------------------------------------------------------------------

  emote(emoji: string) {
    if (this.snap.role === 'guest') this.toHost({ ...TAG, t: 'emote', emoji });
    else this.toGuest({ ...TAG, host: true, t: 'emote', emoji });
    this.showEmote(emoji, true);
  }
  private showEmote(emoji: string, mine: boolean) {
    if (!UI.emotes.includes(emoji)) return;
    const e = { id: ++this.emoteSeq, mine, emoji };
    this.set({ emotes: [...this.snap.emotes, e].slice(-4) });
    setTimeout(() => this.set({ emotes: this.snap.emotes.filter((x) => x !== e) }), UI.emoteMs);
  }

  private teardown() {
    this.stopTimer();
    this.transports.forEach((t) => t.close());
    this.transports = [];
    this.match = null;
    this.guest = null;
    this.hostPeer = null;
    this.busyUntil = 0;
    this.set({ view: null, manual: null, lesson: null, emotes: [], error: null });
  }
}

export const hogs = new HogSession();

/** The invite link for a card game room. */
export const hogLink = (code: string) => `${location.origin}${location.pathname}?${APP.cardRoomParam}=${code}`;
