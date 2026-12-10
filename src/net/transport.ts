import { joinRoom } from 'trystero';
import { APP } from '../config';

/** Anything that can carry JSON messages between this device and its peers. */
export interface Transport {
  send(msg: unknown, to?: string): void;
  onMessage(cb: (msg: unknown, peer: string) => void): void;
  onPeerJoin(cb: (peer: string) => void): void;
  onPeerLeave(cb: (peer: string) => void): void;
  close(): void;
}

type Handlers = {
  msg: ((m: unknown, p: string) => void)[];
  join: ((p: string) => void)[];
  leave: ((p: string) => void)[];
};

const newHandlers = (): Handlers => ({ msg: [], join: [], leave: [] });

// ---------------------------------------------------------------------------
// Room codes over public Nostr relays (Trystero)
// ---------------------------------------------------------------------------

export function roomTransport(code: string): Transport {
  const h = newHandlers();
  const room = joinRoom({ appId: APP.p2pAppId }, `room-${code}`);
  const action = room.makeAction<string>('m');
  action.onMessage((data, ctx) => {
    try {
      const m = JSON.parse(data);
      h.msg.forEach((f) => f(m, ctx.peerId));
    } catch {
      /* ignore junk */
    }
  });
  room.onPeerJoin(({ peerId }) => h.join.forEach((f) => f(peerId)));
  room.onPeerLeave(({ peerId }) => h.leave.forEach((f) => f(peerId)));
  return {
    send(msg, to) {
      void action.send(JSON.stringify(msg), to ? { target: to } : undefined).catch(() => {});
    },
    onMessage: (cb) => h.msg.push(cb),
    onPeerJoin: (cb) => h.join.push(cb),
    onPeerLeave: (cb) => h.leave.push(cb),
    close: () => void room.leave(),
  };
}

// ---------------------------------------------------------------------------
// Copy-paste invite codes (plain WebRTC, no signaling server at all)
// ---------------------------------------------------------------------------

async function compress(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  buf.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function decompress(code: string): Promise<string> {
  const clean = code.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(clean + '='.repeat((4 - (clean.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

function waitForIce(pc: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => pc.iceGatheringState === 'complete' && done();
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(done, APP.iceGatherTimeoutMs);
  });
}

/** A set of hand-made data channel links that behaves like one Transport. */
export class ManualLinks implements Transport {
  private h = newHandlers();
  private channels = new Map<string, RTCDataChannel>();
  private pending: RTCPeerConnection | null = null;
  private pcs: RTCPeerConnection[] = [];

  private wire(dc: RTCDataChannel, id: string) {
    dc.onopen = () => {
      this.channels.set(id, dc);
      this.h.join.forEach((f) => f(id));
    };
    dc.onclose = () => {
      this.channels.delete(id);
      this.h.leave.forEach((f) => f(id));
    };
    dc.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        this.h.msg.forEach((f) => f(m, id));
      } catch {
        /* ignore junk */
      }
    };
  }

  /** Host step 1: make an invite code. */
  async createInvite(): Promise<string> {
    const pc = new RTCPeerConnection({ iceServers: [...APP.iceServers] });
    this.pcs.push(pc);
    const id = `manual-${Math.random().toString(36).slice(2, 8)}`;
    this.wire(pc.createDataChannel('catopoly'), id);
    await pc.setLocalDescription(await pc.createOffer());
    await waitForIce(pc);
    this.pending = pc;
    return compress(JSON.stringify(pc.localDescription));
  }

  /** Host step 2: accept the guest's reply code. */
  async acceptReply(code: string): Promise<void> {
    if (!this.pending) throw new Error('no invite');
    const desc = JSON.parse(await decompress(code));
    await this.pending.setRemoteDescription(desc);
    this.pending = null;
  }

  /** Guest: turn an invite code into a reply code. */
  async answerInvite(code: string): Promise<string> {
    const desc = JSON.parse(await decompress(code));
    const pc = new RTCPeerConnection({ iceServers: [...APP.iceServers] });
    this.pcs.push(pc);
    const id = `manual-host`;
    pc.ondatachannel = (e) => this.wire(e.channel, id);
    await pc.setRemoteDescription(desc);
    await pc.setLocalDescription(await pc.createAnswer());
    await waitForIce(pc);
    return compress(JSON.stringify(pc.localDescription));
  }

  send(msg: unknown, to?: string) {
    const data = JSON.stringify(msg);
    for (const [id, dc] of this.channels) if ((!to || to === id) && dc.readyState === 'open') dc.send(data);
  }
  onMessage(cb: (m: unknown, p: string) => void) {
    this.h.msg.push(cb);
  }
  onPeerJoin(cb: (p: string) => void) {
    this.h.join.push(cb);
  }
  onPeerLeave(cb: (p: string) => void) {
    this.h.leave.push(cb);
  }
  close() {
    this.pcs.forEach((pc) => pc.close());
    this.channels.clear();
  }
}

export function makeRoomCode(): string {
  const a = APP.roomCodeAlphabet;
  const bytes = crypto.getRandomValues(new Uint8Array(APP.roomCodeLength));
  return Array.from(bytes, (b) => a[b % a.length]).join('');
}
