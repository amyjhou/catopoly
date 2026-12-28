import { HOG_CARDS, TEXT, type HogCardId } from '../../config';
import type { HogEvent, Side } from '../../hogs/types';

const L = TEXT.hogs.log;
const nameOf = (id: HogCardId) => HOG_CARDS[id].name;
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** One line about something that happened, or null when it isn't worth telling. */
export function story(e: HogEvent, me: Side, opponent: string): string | null {
  const you = 'side' in e && e.side === me;
  switch (e.k) {
    case 'turn':
      return L.turn(you, opponent, e.round);
    case 'draw':
      return e.behind ? L.behind(you, opponent) : null;
    case 'play':
      return L.play(you, opponent, nameOf(e.card));
    case 'place':
      return L.place(you, opponent);
    case 'flip':
      return L.flip(you, opponent, nameOf(e.card));
    case 'attack':
      return L.attack(list(e.cards.map(nameOf)), nameOf(e.target), e.a, e.b);
    case 'out':
      return L.out(nameOf(e.card));
    case 'toss':
      return L.toss(you, opponent, nameOf(e.card));
    case 'pull':
      return L.pull(you, opponent);
    case 'pulled':
      return e.n === 0 ? L.pulledNone : null;
    case 'skip':
      return L.skip(you, opponent);
    case 'trap':
      return e.wasted ? L.wasted(nameOf(e.card)) : L.trap(you, opponent, nameOf(e.card));
    case 'cancelled':
      return L.cancelled(nameOf(e.card));
    case 'move':
      return L.move(you, opponent, e.n, e.card && nameOf(e.card));
    case 'stun':
      return L.stun(nameOf(e.card));
    case 'bounce':
      return L.bounce(you, opponent);
    case 'steal':
      return L.steal(you, opponent, nameOf(e.card));
    case 'back':
      return L.back(nameOf(e.card), e.to === 'hand');
    case 'peek':
      return L.peek(you, opponent);
    case 'goal':
      return L.goal(you, opponent, nameOf(e.card));
    default:
      return null;
  }
}
