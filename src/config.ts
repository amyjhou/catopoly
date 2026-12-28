/**
 * Catopoly — every user-facing string and every tunable constant lives here.
 *
 * Change a price, a card, a label or a timing in this one file and the whole
 * game picks it up. Templated strings are small functions so the wording stays
 * here too.
 */

// ---------------------------------------------------------------------------
// App / network
// ---------------------------------------------------------------------------

export const APP = {
  name: 'Catopoly',
  shortName: 'Catopoly',
  tagline: 'A cozy cat-collecting board game for two to eight',
  description: 'A cozy cat-themed property trading board game. Play online peer-to-peer with someone far away, or against cat-brained AI.',
  themeColor: '#f6c38b',
  backgroundColor: '#fff4e6',
  /** Unique id for the peer-to-peer matchmaking namespace. */
  p2pAppId: 'amyjhou-catopoly-v1',
  /** Letters used in room codes (no look-alikes such as 0/O or 1/I). */
  roomCodeAlphabet: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
  roomCodeLength: 5,
  /** URL query parameter that carries a room code in invite links. */
  roomParam: 'room',
  /** The same, for the card game. */
  cardRoomParam: 'cards',
  storageKeys: {
    profile: 'catopoly.profile',
    settings: 'catopoly.settings',
    hostSave: 'catopoly.hostSave',
    guestSave: 'catopoly.guestSave',
    localSave: 'catopoly.localSave',
  },
  /** STUN servers used for the copy-paste invite fallback. */
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }],
  /** How long to wait for ICE gathering when making an invite code (ms). */
  iceGatherTimeoutMs: 4000,
  /** Guests ping the host this often so the host can show who is online (ms). */
  heartbeatMs: 4000,
  /** A peer is shown offline after this much silence (ms). */
  offlineAfterMs: 12000,
} as const;

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export const RULES = {
  startingCash: 1500,
  passStartBonus: 200,
  tubFee: 50,
  maxTubTurns: 3,
  maxDoublesBeforeTub: 3,
  potStart: 0,
  mortgageRate: 0.5,
  unmortgageInterest: 0.1,
  buildingSellRate: 0.5,
  maxBeds: 4, // 5th level is a castle
  minPlayers: 2,
  maxPlayers: 8,
  /** Choices offered in setup. 0 means off. */
  quickDealChoices: [0, 2, 3, 4],
  roundLimitChoices: [0, 15, 25, 40],
  startingCashChoices: [1000, 1500, 2000],
  defaultQuickDeal: 0,
  defaultRoundLimit: 0,
  /** House rule: 'auction' (classic) or 'skip' (passing just leaves the cat unowned). */
  defaultDeclineMode: 'auction' as 'auction' | 'skip',
  /** New games sell beds and mortgage cats by themselves when someone is short of cash. */
  defaultAutoSell: true,
  /** Which board new games use. */
  defaultBoard: 'classic' as BoardId,
  /** New games use the original prices and visit fees unless players switch on balanced ones. */
  defaultBalanced: false,
  /** Railroad-style "nap spot" rent by number owned. */
  napRent: [25, 50, 100, 200],
  /** Utility-style "toy" multiplier of the dice total by number owned. */
  toyMultiplier: [4, 10],
  logLimit: 80,
} as const;

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

export type GroupId = 'alley' | 'patch' | 'pointed' | 'wild' | 'fluff' | 'silver' | 'cuddle' | 'floof' | 'pocket' | 'royal';

export const GROUPS: Record<GroupId, { name: string; color: string; buildCost: number }> = {
  alley: { name: 'Alley Cats', color: '#a9744f', buildCost: 50 },
  patch: { name: 'Patchwork Coats', color: '#8fd3f4', buildCost: 50 },
  pointed: { name: 'Pointed Pals', color: '#f49ac1', buildCost: 100 },
  wild: { name: 'Wild Spots', color: '#f6a54c', buildCost: 100 },
  fluff: { name: 'Fluffballs', color: '#e8655a', buildCost: 150 },
  silver: { name: 'Silver Coats', color: '#f3d14b', buildCost: 150 },
  cuddle: { name: 'Cuddle Club', color: '#6cc495', buildCost: 200 },
  floof: { name: 'Big Floofs', color: '#5b7fd6', buildCost: 200 },
  // Giant board only.
  pocket: { name: 'Pocket Cats', color: '#d9b8e8', buildCost: 50 },
  royal: { name: 'Rare Royals', color: '#4fb3b0', buildCost: 175 },
};

export type SpaceDef =
  | { kind: 'start'; name: string; icon: string }
  | { kind: 'cat'; name: string; group: GroupId; price: number; rent: readonly [number, number, number, number, number, number]; fact: string }
  | { kind: 'nap'; name: string; price: number; icon: string; fact: string }
  | { kind: 'toy'; name: string; price: number; icon: string; fact: string }
  | { kind: 'lucky'; name: string; icon: string }
  | { kind: 'oops'; name: string; icon: string }
  | { kind: 'tax'; name: string; amount: number; icon: string }
  | { kind: 'tub'; name: string; icon: string }
  | { kind: 'pot'; name: string; icon: string }
  | { kind: 'gotoTub'; name: string; icon: string }
  // Giant board spaces
  /** Cat Flap: pop straight out of the other Cat Flap on the board. */
  | { kind: 'tunnel'; name: string; icon: string }
  /** Purrthday Party: every other cat gives you `amount` (or all the cash they have). */
  | { kind: 'party'; name: string; amount: number; icon: string }
  /** Treat Jar: roll one die and collect that many times `perPip`. */
  | { kind: 'treats'; name: string; perPip: number; icon: string }
  /** Dinner Time: pay `perCat` for each cat, nap spot and toy you own into the Catnip Patch. */
  | { kind: 'dinner'; name: string; perCat: number; icon: string }
  /** Yarn Ball: roll one die and chase the yarn that many spaces forward. */
  | { kind: 'yarn'; name: string; icon: string };

export type SpaceKind = SpaceDef['kind'];

/** The classic board: 40 spaces, clockwise from the start corner. */
export const CLASSIC_SPACES: readonly SpaceDef[] = [
  { kind: 'start', name: 'Zoomies!', icon: 'dashing_away' },
  { kind: 'cat', name: 'Alley Tabby', group: 'alley', price: 60, rent: [2, 10, 30, 90, 160, 250], fact: 'The "M" on a tabby\'s forehead shows up in almost every tabby, whatever the breed.' },
  { kind: 'oops', name: 'Uh-Oh!', icon: 'weary_cat' },
  { kind: 'cat', name: 'Tuxedo', group: 'alley', price: 60, rent: [4, 20, 60, 180, 320, 450], fact: 'Tuxedo is a coat pattern, not a breed: black with a white chest and paws.' },
  { kind: 'tax', name: 'Vet Visit', amount: 200, icon: 'stethoscope' },
  { kind: 'nap', name: 'Sunny Window\u00ADsill', price: 200, icon: 'sun', fact: 'Cats sleep 12 to 16 hours a day, and they love doing it somewhere warm.' },
  { kind: 'cat', name: 'Calico', group: 'patch', price: 100, rent: [6, 30, 90, 270, 400, 550], fact: 'Almost every calico cat is female, because the coat colors ride on the X chromosome.' },
  { kind: 'lucky', name: 'Lucky Paws', icon: 'paw_prints' },
  { kind: 'cat', name: 'Ginger', group: 'patch', price: 100, rent: [6, 30, 90, 270, 400, 550], fact: 'About four in five ginger cats are male.' },
  { kind: 'cat', name: 'Tortoise\u00ADshell', group: 'patch', price: 120, rent: [8, 40, 100, 300, 450, 600], fact: 'Tortie owners swear by "tortitude": big opinions in a small cat.' },
  { kind: 'tub', name: 'Bath Time', icon: 'bathtub' },
  { kind: 'cat', name: 'Siamese', group: 'pointed', price: 140, rent: [10, 50, 150, 450, 625, 750], fact: 'Siamese kittens are born white; their darker points come in as they grow.' },
  { kind: 'toy', name: 'Laser Dot', price: 150, icon: 'flashlight', fact: 'Let them catch a real toy at the end so the hunt feels finished.' },
  { kind: 'cat', name: 'Burmese', group: 'pointed', price: 140, rent: [10, 50, 150, 450, 625, 750], fact: 'Burmese cats are known as "bricks wrapped in silk": small, heavy and glossy.' },
  { kind: 'cat', name: 'Tonkinese', group: 'pointed', price: 160, rent: [12, 60, 180, 500, 700, 900], fact: 'The Tonkinese is a cross between the Siamese and the Burmese.' },
  { kind: 'nap', name: 'Cardboard Box', price: 200, icon: 'package', fact: 'A box is a safe den to a cat: walls on every side and a view out the top.' },
  { kind: 'cat', name: 'Abyssinian', group: 'wild', price: 180, rent: [14, 70, 200, 550, 750, 950], fact: 'Each Abyssinian hair has bands of color, which gives the coat its shimmer.' },
  { kind: 'oops', name: 'Uh-Oh!', icon: 'weary_cat' },
  { kind: 'cat', name: 'Bengal', group: 'wild', price: 180, rent: [14, 70, 200, 550, 750, 950], fact: 'Many Bengals love water and will happily play in a dripping tap.' },
  { kind: 'cat', name: 'Ocicat', group: 'wild', price: 200, rent: [16, 80, 220, 600, 800, 1000], fact: 'The spotted Ocicat looks wild but has no wild cat in its family tree.' },
  { kind: 'pot', name: 'Catnip Patch', icon: 'herb' },
  { kind: 'cat', name: 'Ragdoll', group: 'fluff', price: 220, rent: [18, 90, 250, 700, 875, 1050], fact: 'Ragdolls often go limp and relaxed when you pick them up.' },
  { kind: 'lucky', name: 'Lucky Paws', icon: 'paw_prints' },
  { kind: 'cat', name: 'Birman', group: 'fluff', price: 220, rent: [18, 90, 250, 700, 875, 1050], fact: 'Birmans have pure white "gloves" on all four paws.' },
  { kind: 'cat', name: 'Himalayan', group: 'fluff', price: 240, rent: [20, 100, 300, 750, 925, 1100], fact: 'A Himalayan has a Persian\'s long coat with a Siamese\'s pointed colors.' },
  { kind: 'nap', name: 'Laundry Basket', price: 200, icon: 'basket', fact: 'Warm clean laundry smells like their favorite human. Irresistible.' },
  { kind: 'cat', name: 'Russian Blue', group: 'silver', price: 260, rent: [22, 110, 330, 800, 975, 1150], fact: 'Russian Blues have a dense double coat that looks silver-tipped in the light.' },
  { kind: 'cat', name: 'Chartreux', group: 'silver', price: 260, rent: [22, 110, 330, 800, 975, 1150], fact: 'The Chartreux has copper-to-orange eyes and a famously quiet meow.' },
  { kind: 'toy', name: 'Feather Wand', price: 150, icon: 'feather', fact: 'Wand toys let cats leap and pounce without ever chasing your fingers.' },
  { kind: 'cat', name: 'Korat', group: 'silver', price: 280, rent: [24, 120, 360, 850, 1025, 1200], fact: 'In Thailand the Korat is a traditional good-luck gift.' },
  { kind: 'gotoTub', name: 'Into the Tub!', icon: 'droplet' },
  { kind: 'cat', name: 'Scottish Fold', group: 'cuddle', price: 300, rent: [26, 130, 390, 900, 1100, 1275], fact: 'Folds are famous for sitting upright like a little person, the "Buddha sit".' },
  { kind: 'cat', name: 'British Shorthair', group: 'cuddle', price: 300, rent: [26, 130, 390, 900, 1100, 1275], fact: 'British Shorthairs are calm, round-faced and plush as a teddy bear.' },
  { kind: 'oops', name: 'Uh-Oh!', icon: 'weary_cat' },
  { kind: 'cat', name: 'Persian', group: 'cuddle', price: 320, rent: [28, 150, 450, 1000, 1200, 1400], fact: 'A Persian\'s long coat needs brushing every day to stay tangle-free.' },
  { kind: 'nap', name: 'Cat Tree Tower', price: 200, icon: 'deciduous_tree', fact: 'Cats feel safest up high, where they can watch the whole room.' },
  { kind: 'lucky', name: 'Lucky Paws', icon: 'paw_prints' },
  { kind: 'cat', name: 'Maine Coon', group: 'floof', price: 350, rent: [35, 175, 500, 1100, 1300, 1500], fact: 'Maine Coons can reach over a meter long, tufted ears to fluffy tail.' },
  { kind: 'tax', name: 'Dog Next Door', amount: 100, icon: 'dog_face' },
  { kind: 'cat', name: 'Norwegian Forest', group: 'floof', price: 400, rent: [50, 200, 600, 1400, 1700, 2000], fact: 'Norwegian Forest cats climb down trees head first, like squirrels.' },
];

export const START_INDEX = 0;

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export type CardEffect =
  | { kind: 'move'; to: number }
  | { kind: 'moveBy'; by: number }
  | { kind: 'gain'; amount: number }
  | { kind: 'pay'; amount: number }
  | { kind: 'tub' }
  | { kind: 'outCard' }
  | { kind: 'repairs'; perBed: number; perCastle: number }
  | { kind: 'nearestNap' }
  // Used by the giant board's cards.
  | { kind: 'collectEach'; amount: number }
  | { kind: 'nearestToy' }
  | { kind: 'nearestTunnel' };

export type CardDef = { text: string; effect: CardEffect };
export type DeckId = 'lucky' | 'oops';
export type DeckDef = { name: string; icon: string; cards: readonly CardDef[] };

export const CLASSIC_DECKS: Record<DeckId, DeckDef> = {
  lucky: {
    name: 'Lucky Paws',
    icon: 'paw_prints',
    cards: [
      { text: 'You found a sunbeam! Zoom to Zoomies! and collect your treats.', effect: { kind: 'move', to: 0 } },
      { text: 'A tuna can rolled out from under the couch. Collect $50.', effect: { kind: 'gain', amount: 50 } },
      { text: 'Treat bag rattle! Trot over to the Ragdoll.', effect: { kind: 'move', to: 21 } },
      { text: 'Nap break. Head to the Cardboard Box.', effect: { kind: 'move', to: 15 } },
      { text: 'CUCUMBER! Leap back 3 spaces.', effect: { kind: 'moveBy', by: -3 } },
      { text: 'Skip Bath Time. Keep this card until you need it.', effect: { kind: 'outCard' } },
      { text: 'Your human bought the fancy food. Collect $150.', effect: { kind: 'gain', amount: 150 } },
      { text: 'You knocked a glass off the table. Pay $15 into the Catnip Patch.', effect: { kind: 'pay', amount: 15 } },
      { text: 'You chased the laser all the way to the Norwegian Forest.', effect: { kind: 'move', to: 39 } },
      { text: 'Splash! Straight into the tub. No Zoomies! treats.', effect: { kind: 'tub' } },
      { text: 'You won the window-watching contest. Collect $100.', effect: { kind: 'gain', amount: 100 } },
      { text: 'Grooming day for the whole crew. Pay $25 per cat bed and $100 per castle.', effect: { kind: 'repairs', perBed: 25, perCastle: 100 } },
      { text: 'Sleepy! Prowl ahead to the nearest nap spot.', effect: { kind: 'nearestNap' } },
      { text: 'Hop over to the Siamese.', effect: { kind: 'move', to: 11 } },
    ] as CardDef[],
  },
  oops: {
    name: 'Uh-Oh!',
    icon: 'weary_cat',
    cards: [
      { text: 'Breakfast is served! Zoom to Zoomies!', effect: { kind: 'move', to: 0 } },
      { text: 'Checkup at the vet. Pay $50 into the Catnip Patch.', effect: { kind: 'pay', amount: 50 } },
      { text: 'You found catnip in the couch cushions. Collect $100.', effect: { kind: 'gain', amount: 100 } },
      { text: 'You shredded the new curtains. Pay $100 into the Catnip Patch.', effect: { kind: 'pay', amount: 100 } },
      { text: 'Skip Bath Time. Keep this card until you need it.', effect: { kind: 'outCard' } },
      { text: 'Someone left the bathroom door open. Into the tub!', effect: { kind: 'tub' } },
      { text: 'Hairball on the good rug. Pay $50 into the Catnip Patch.', effect: { kind: 'pay', amount: 50 } },
      { text: 'Blue ribbon at the cat show! Collect $25.', effect: { kind: 'gain', amount: 25 } },
      { text: 'You sold your hand-knit kitten mittens. Collect $45.', effect: { kind: 'gain', amount: 45 } },
      { text: 'Your human found the toy you lost under the fridge. Collect $20.', effect: { kind: 'gain', amount: 20 } },
      { text: 'Flea season. Pay $40 per cat bed and $115 per castle.', effect: { kind: 'repairs', perBed: 40, perCastle: 115 } },
      { text: 'A rich old auntie cat left you her yarn stash. Collect $100.', effect: { kind: 'gain', amount: 100 } },
      { text: 'Cozy blanket sale. Collect $50.', effect: { kind: 'gain', amount: 50 } },
      { text: 'You got stuck on top of the curtains. Rescue fee: $50 into the Catnip Patch.', effect: { kind: 'pay', amount: 50 } },
    ] as CardDef[],
  },
};

// ---------------------------------------------------------------------------
// Giant board
// ---------------------------------------------------------------------------

/** The giant board: 56 spaces, 13 between each corner, with two extra cat sets and new kinds of space. */
export const GIANT_SPACES: readonly SpaceDef[] = [
  // Bottom side
  { kind: 'start', name: 'Zoomies!', icon: 'dashing_away' },
  { kind: 'cat', name: 'Munchkin', group: 'pocket', price: 60, rent: [2, 10, 30, 90, 160, 250], fact: 'Munchkins have short legs but still run, climb and pounce like any other cat.' },
  { kind: 'oops', name: 'Uh-Oh!', icon: 'weary_cat' },
  { kind: 'cat', name: 'Singapura', group: 'pocket', price: 60, rent: [4, 20, 60, 180, 320, 450], fact: 'The Singapura is one of the smallest cat breeds, with huge eyes and ears.' },
  { kind: 'dinner', name: 'Dinner Time', perCat: 10, icon: 'fish' },
  { kind: 'nap', name: 'Sunny Window\u00ADsill', price: 200, icon: 'sun', fact: 'Cats sleep 12 to 16 hours a day, and they love doing it somewhere warm.' },
  { kind: 'cat', name: 'Alley Tabby', group: 'alley', price: 80, rent: [4, 20, 60, 180, 320, 450], fact: 'The "M" on a tabby\'s forehead shows up in almost every tabby, whatever the breed.' },
  { kind: 'treats', name: 'Treat Jar', perPip: 20, icon: 'wrapped_gift' },
  { kind: 'cat', name: 'Tuxedo', group: 'alley', price: 80, rent: [4, 20, 60, 180, 320, 450], fact: 'Tuxedo is a coat pattern, not a breed: black with a white chest and paws.' },
  { kind: 'cat', name: 'Bicolor', group: 'alley', price: 100, rent: [6, 30, 90, 270, 400, 550], fact: 'A bicolor cat is part white and part one other color, often in a "cow" pattern.' },
  { kind: 'tunnel', name: 'Cat Flap', icon: 'door' },
  { kind: 'cat', name: 'Calico', group: 'patch', price: 120, rent: [8, 40, 100, 300, 450, 600], fact: 'Almost every calico cat is female, because the coat colors ride on the X chromosome.' },
  { kind: 'lucky', name: 'Lucky Paws', icon: 'paw_prints' },
  { kind: 'cat', name: 'Ginger', group: 'patch', price: 120, rent: [8, 40, 100, 300, 450, 600], fact: 'About four in five ginger cats are male.' },
  // Left side
  { kind: 'tub', name: 'Bath Time', icon: 'bathtub' },
  { kind: 'cat', name: 'Tortoise\u00ADshell', group: 'patch', price: 140, rent: [10, 50, 150, 450, 625, 750], fact: 'Tortie owners swear by "tortitude": big opinions in a small cat.' },
  { kind: 'toy', name: 'Laser Dot', price: 150, icon: 'flashlight', fact: 'Let them catch a real toy at the end so the hunt feels finished.' },
  { kind: 'cat', name: 'Siamese', group: 'pointed', price: 160, rent: [12, 60, 180, 500, 700, 900], fact: 'Siamese kittens are born white; their darker points come in as they grow.' },
  { kind: 'tax', name: 'Vet Visit', amount: 200, icon: 'stethoscope' },
  { kind: 'cat', name: 'Burmese', group: 'pointed', price: 160, rent: [12, 60, 180, 500, 700, 900], fact: 'Burmese cats are known as "bricks wrapped in silk": small, heavy and glossy.' },
  { kind: 'cat', name: 'Tonkinese', group: 'pointed', price: 180, rent: [14, 70, 200, 550, 750, 950], fact: 'The Tonkinese is a cross between the Siamese and the Burmese.' },
  { kind: 'nap', name: 'Cardboard Box', price: 200, icon: 'package', fact: 'A box is a safe den to a cat: walls on every side and a view out the top.' },
  { kind: 'cat', name: 'Abyssinian', group: 'wild', price: 200, rent: [16, 80, 220, 600, 800, 1000], fact: 'Each Abyssinian hair has bands of color, which gives the coat its shimmer.' },
  { kind: 'oops', name: 'Uh-Oh!', icon: 'weary_cat' },
  { kind: 'cat', name: 'Bengal', group: 'wild', price: 200, rent: [16, 80, 220, 600, 800, 1000], fact: 'Many Bengals love water and will happily play in a dripping tap.' },
  { kind: 'party', name: 'Purrthday Party', amount: 25, icon: 'party_popper' },
  { kind: 'cat', name: 'Ocicat', group: 'wild', price: 220, rent: [18, 90, 250, 700, 875, 1050], fact: 'The spotted Ocicat looks wild but has no wild cat in its family tree.' },
  { kind: 'yarn', name: 'Yarn Ball', icon: 'yarn' },
  // Top side
  { kind: 'pot', name: 'Catnip Patch', icon: 'herb' },
  { kind: 'cat', name: 'Ragdoll', group: 'fluff', price: 240, rent: [20, 100, 300, 750, 925, 1100], fact: 'Ragdolls often go limp and relaxed when you pick them up.' },
  { kind: 'lucky', name: 'Lucky Paws', icon: 'paw_prints' },
  { kind: 'cat', name: 'Birman', group: 'fluff', price: 240, rent: [20, 100, 300, 750, 925, 1100], fact: 'Birmans have pure white "gloves" on all four paws.' },
  { kind: 'cat', name: 'Himalayan', group: 'fluff', price: 260, rent: [22, 110, 330, 800, 975, 1150], fact: 'A Himalayan has a Persian\'s long coat with a Siamese\'s pointed colors.' },
  { kind: 'nap', name: 'Laundry Basket', price: 200, icon: 'basket', fact: 'Warm clean laundry smells like their favorite human. Irresistible.' },
  { kind: 'cat', name: 'Russian Blue', group: 'silver', price: 280, rent: [24, 120, 360, 850, 1025, 1200], fact: 'Russian Blues have a dense double coat that looks silver-tipped in the light.' },
  { kind: 'cat', name: 'Chartreux', group: 'silver', price: 280, rent: [24, 120, 360, 850, 1025, 1200], fact: 'The Chartreux has copper-to-orange eyes and a famously quiet meow.' },
  { kind: 'toy', name: 'Feather Wand', price: 150, icon: 'feather', fact: 'Wand toys let cats leap and pounce without ever chasing your fingers.' },
  { kind: 'cat', name: 'Korat', group: 'silver', price: 300, rent: [26, 130, 390, 900, 1100, 1275], fact: 'In Thailand the Korat is a traditional good-luck gift.' },
  { kind: 'tunnel', name: 'Cat Flap', icon: 'door' },
  { kind: 'cat', name: 'Turkish Van', group: 'royal', price: 320, rent: [28, 150, 450, 1000, 1200, 1400], fact: 'Turkish Vans are nicknamed "swimming cats" because many of them enjoy water.' },
  { kind: 'nap', name: 'Cozy Teacup', price: 200, icon: 'teacup_without_handle', fact: 'Kittens will squeeze into almost any cup, bowl or box that is nearly too small.' },
  { kind: 'cat', name: 'Sphynx', group: 'royal', price: 340, rent: [30, 160, 480, 1050, 1250, 1450], fact: 'A Sphynx feels warm and soft like suede, and needs a bath now and then.' },
  // Right side
  { kind: 'gotoTub', name: 'Into the Tub!', icon: 'droplet' },
  { kind: 'cat', name: 'Scottish Fold', group: 'cuddle', price: 360, rent: [32, 170, 500, 1100, 1300, 1500], fact: 'Folds are famous for sitting upright like a little person, the "Buddha sit".' },
  { kind: 'cat', name: 'British Shorthair', group: 'cuddle', price: 360, rent: [32, 170, 500, 1100, 1300, 1500], fact: 'British Shorthairs are calm, round-faced and plush as a teddy bear.' },
  { kind: 'oops', name: 'Uh-Oh!', icon: 'weary_cat' },
  { kind: 'cat', name: 'Persian', group: 'cuddle', price: 380, rent: [35, 180, 520, 1150, 1350, 1550], fact: 'A Persian\'s long coat needs brushing every day to stay tangle-free.' },
  { kind: 'nap', name: 'Cat Tree Tower', price: 200, icon: 'deciduous_tree', fact: 'Cats feel safest up high, where they can watch the whole room.' },
  { kind: 'toy', name: 'Toy Mouse', price: 150, icon: 'mouse', fact: 'Many cats carry toy mice around the house and "gift" them to their humans.' },
  { kind: 'lucky', name: 'Lucky Paws', icon: 'paw_prints' },
  { kind: 'cat', name: 'Maine Coon', group: 'floof', price: 400, rent: [40, 200, 600, 1300, 1550, 1800], fact: 'Maine Coons can reach over a meter long, tufted ears to fluffy tail.' },
  { kind: 'treats', name: 'Treat Jar', perPip: 20, icon: 'wrapped_gift' },
  { kind: 'cat', name: 'Siberian', group: 'floof', price: 400, rent: [40, 200, 600, 1300, 1550, 1800], fact: 'Siberians have a thick triple coat for snowy forests, and love to play fetch.' },
  { kind: 'tax', name: 'Dog Next Door', amount: 100, icon: 'dog_face' },
  { kind: 'cat', name: 'Norwegian Forest', group: 'floof', price: 440, rent: [50, 220, 650, 1450, 1750, 2050], fact: 'Norwegian Forest cats climb down trees head first, like squirrels.' },
  { kind: 'nap', name: 'Flower Bed', price: 200, icon: 'blossom', fact: 'A soft patch of sun-warmed soil is a five-star bed to a cat.' },
];

const giantAt = (name: string): number => {
  const i = GIANT_SPACES.findIndex((d) => d.name.replace(/\u00AD/g, '') === name);
  if (i < 0) throw new Error(`No giant board space called ${name}`);
  return i;
};

export const GIANT_DECKS: Record<DeckId, DeckDef> = {
  lucky: {
    name: 'Lucky Paws',
    icon: 'paw_prints',
    cards: [
      { text: 'You found a sunbeam! Zoom to Zoomies! and collect your treats.', effect: { kind: 'move', to: 0 } },
      { text: 'A tuna can rolled out from under the couch. Collect $50.', effect: { kind: 'gain', amount: 50 } },
      { text: 'Treat bag rattle! Trot over to the Ragdoll.', effect: { kind: 'move', to: giantAt('Ragdoll') } },
      { text: 'Nap break. Head to the Cardboard Box.', effect: { kind: 'move', to: giantAt('Cardboard Box') } },
      { text: 'CUCUMBER! Leap back 3 spaces.', effect: { kind: 'moveBy', by: -3 } },
      { text: 'Skip Bath Time. Keep this card until you need it.', effect: { kind: 'outCard' } },
      { text: 'Your human bought the fancy food. Collect $150.', effect: { kind: 'gain', amount: 150 } },
      { text: 'You knocked a glass off the table. Pay $15 into the Catnip Patch.', effect: { kind: 'pay', amount: 15 } },
      { text: 'You chased the laser all the way to the Norwegian Forest.', effect: { kind: 'move', to: giantAt('Norwegian Forest') } },
      { text: 'Splash! Straight into the tub. No Zoomies! treats.', effect: { kind: 'tub' } },
      { text: 'You won the window-watching contest. Collect $100.', effect: { kind: 'gain', amount: 100 } },
      { text: 'Grooming day for the whole crew. Pay $25 per cat bed and $100 per castle.', effect: { kind: 'repairs', perBed: 25, perCastle: 100 } },
      { text: 'Sleepy! Prowl ahead to the nearest nap spot.', effect: { kind: 'nearestNap' } },
      { text: 'It\'s your purrthday! Every cat gives you $20.', effect: { kind: 'collectEach', amount: 20 } },
      { text: 'Squeeze through the nearest Cat Flap.', effect: { kind: 'nearestTunnel' } },
      { text: 'Pounce! Chase the nearest toy.', effect: { kind: 'nearestToy' } },
      { text: 'Royal visit. Prance over to the Sphynx.', effect: { kind: 'move', to: giantAt('Sphynx') } },
    ],
  },
  oops: {
    name: 'Uh-Oh!',
    icon: 'weary_cat',
    cards: [
      { text: 'Breakfast is served! Zoom to Zoomies!', effect: { kind: 'move', to: 0 } },
      { text: 'Checkup at the vet. Pay $50 into the Catnip Patch.', effect: { kind: 'pay', amount: 50 } },
      { text: 'You found catnip in the couch cushions. Collect $100.', effect: { kind: 'gain', amount: 100 } },
      { text: 'You shredded the new curtains. Pay $100 into the Catnip Patch.', effect: { kind: 'pay', amount: 100 } },
      { text: 'Skip Bath Time. Keep this card until you need it.', effect: { kind: 'outCard' } },
      { text: 'Someone left the bathroom door open. Into the tub!', effect: { kind: 'tub' } },
      { text: 'Hairball on the good rug. Pay $50 into the Catnip Patch.', effect: { kind: 'pay', amount: 50 } },
      { text: 'Blue ribbon at the cat show! Collect $25.', effect: { kind: 'gain', amount: 25 } },
      { text: 'Flea season. Pay $40 per cat bed and $115 per castle.', effect: { kind: 'repairs', perBed: 40, perCastle: 115 } },
      { text: 'A rich old auntie cat left you her yarn stash. Collect $100.', effect: { kind: 'gain', amount: 100 } },
      { text: 'You got stuck in the Cat Flap. Wriggle through to the nearest one.', effect: { kind: 'nearestTunnel' } },
      { text: 'Everyone chipped in for your new scratching post. Collect $10 from every cat.', effect: { kind: 'collectEach', amount: 10 } },
      { text: 'The Pocket Cats are having a tea party. Scamper over to the Munchkin.', effect: { kind: 'move', to: giantAt('Munchkin') } },
      { text: 'You got stuck on top of the curtains. Rescue fee: $50 into the Catnip Patch.', effect: { kind: 'pay', amount: 50 } },
    ],
  },
};

// ---------------------------------------------------------------------------
// Board variants
// ---------------------------------------------------------------------------

export type BoardId = 'classic' | 'giant';

export interface VariantDef {
  id: BoardId;
  spaces: readonly SpaceDef[];
  decks: Record<DeckId, DeckDef>;
  passStartBonus: number;
  /** Nap spot rent by number owned. */
  napRent: readonly number[];
  /** Toy multiplier of the dice total by number owned. */
  toyMultiplier: readonly number[];
}

export const VARIANTS: Record<BoardId, VariantDef> = {
  classic: { id: 'classic', spaces: CLASSIC_SPACES, decks: CLASSIC_DECKS, passStartBonus: RULES.passStartBonus, napRent: RULES.napRent, toyMultiplier: RULES.toyMultiplier },
  giant: {
    id: 'giant',
    spaces: GIANT_SPACES,
    decks: GIANT_DECKS,
    // A lap is 40% longer, so the treats for passing Zoomies! are bigger.
    passStartBonus: 280,
    napRent: [25, 50, 75, 125, 175, 250],
    toyMultiplier: [4, 8, 14],
  },
};

// ---------------------------------------------------------------------------
// Optional house rules
// ---------------------------------------------------------------------------

type Rents = readonly [number, number, number, number, number, number];

/** What the Fair Fur option changes on each board. Filled in from landing odds (see scripts/balance.ts). */
export interface BalanceTweaks {
  spaces: Record<string, { price?: number; rent?: Rents }>;
  napRent?: readonly number[];
  toyMultiplier?: readonly number[];
}

export const BALANCED: Record<BoardId, BalanceTweaks> = {
  // Generated by `bun scripts/balance.ts --games 1000`: every set pays back its
  // price and beds in about the same number of opponent turns (two-cat sets a
  // little slower, since they are easier to complete), and the board as a whole
  // earns the same visit fees as before. Prices stay the same.
  classic: {
    spaces: {
      'Alley Tabby': { rent: [4, 20, 65, 175, 225, 300] },
      'Tuxedo': { rent: [8, 40, 125, 350, 450, 525] },
      'Calico': { rent: [9, 40, 125, 300, 375, 450] },
      'Ginger': { rent: [9, 40, 125, 300, 375, 450] },
      'Tortoiseshell': { rent: [12, 55, 125, 325, 425, 475] },
      'Siamese': { rent: [12, 65, 200, 500, 650, 750] },
      'Burmese': { rent: [12, 65, 200, 500, 650, 750] },
      'Tonkinese': { rent: [15, 75, 225, 550, 725, 900] },
      'Abyssinian': { rent: [14, 65, 200, 475, 600, 725] },
      'Bengal': { rent: [14, 65, 200, 475, 600, 725] },
      'Ocicat': { rent: [16, 75, 200, 525, 650, 775] },
      'Ragdoll': { rent: [17, 85, 250, 650, 850, 1050] },
      'Birman': { rent: [17, 85, 250, 650, 850, 1050] },
      'Himalayan': { rent: [19, 95, 300, 700, 900, 1100] },
      'Russian Blue': { rent: [20, 100, 300, 775, 1000, 1200] },
      'Chartreux': { rent: [20, 100, 300, 775, 1000, 1200] },
      'Korat': { rent: [25, 125, 325, 825, 1050, 1250] },
      'Scottish Fold': { rent: [25, 125, 400, 1050, 1350, 1650] },
      'British Shorthair': { rent: [25, 125, 400, 1050, 1350, 1650] },
      'Persian': { rent: [30, 150, 475, 1150, 1450, 1800] },
      'Maine Coon': { rent: [25, 150, 375, 925, 1150, 1400] },
      'Norwegian Forest': { rent: [35, 150, 450, 1200, 1500, 1850] },
    },
  },
  giant: {
    spaces: {
      'Munchkin': { rent: [4, 20, 70, 175, 225, 300] },
      'Singapura': { rent: [7, 45, 125, 350, 450, 525] },
      'Alley Tabby': { rent: [6, 35, 100, 225, 325, 400] },
      'Tuxedo': { rent: [6, 35, 100, 225, 325, 400] },
      'Bicolor': { rent: [9, 50, 150, 350, 400, 475] },
      'Calico': { rent: [11, 50, 125, 300, 375, 475] },
      'Ginger': { rent: [11, 50, 125, 300, 375, 475] },
      'Tortoiseshell': { rent: [14, 60, 200, 450, 550, 600] },
      'Siamese': { rent: [13, 70, 225, 525, 675, 825] },
      'Burmese': { rent: [13, 70, 225, 525, 675, 825] },
      'Tonkinese': { rent: [15, 80, 225, 575, 725, 850] },
      'Abyssinian': { rent: [15, 75, 225, 500, 650, 800] },
      'Bengal': { rent: [15, 75, 225, 500, 650, 800] },
      'Ocicat': { rent: [17, 85, 250, 600, 700, 825] },
      'Ragdoll': { rent: [17, 90, 275, 675, 850, 1050] },
      'Birman': { rent: [17, 90, 275, 675, 850, 1050] },
      'Himalayan': { rent: [19, 100, 300, 700, 900, 1100] },
      'Russian Blue': { rent: [25, 125, 400, 950, 1200, 1450] },
      'Chartreux': { rent: [25, 125, 400, 950, 1200, 1450] },
      'Korat': { rent: [30, 150, 425, 1000, 1250, 1500] },
      'Turkish Van': { rent: [20, 100, 325, 775, 1000, 1200] },
      'Sphynx': { rent: [25, 125, 350, 825, 1050, 1250] },
      'Scottish Fold': { rent: [30, 150, 475, 1150, 1450, 1800] },
      'British Shorthair': { rent: [30, 150, 475, 1150, 1450, 1800] },
      'Persian': { rent: [35, 175, 500, 1200, 1550, 1850] },
      'Maine Coon': { rent: [40, 200, 600, 1400, 1750, 2050] },
      'Siberian': { rent: [40, 200, 600, 1400, 1750, 2050] },
      'Norwegian Forest': { rent: [50, 225, 625, 1550, 1950, 2350] },
    },
  },
};

/**
 * Soft Paws visit fees: the fee leans on how much of a color set the owner has
 * collected, and beds and castles add less, so one unlucky landing stings less.
 */
export const SOFT_PAWS = {
  /** Unbuilt fee = base fee x (lone + share x fraction of the set owned). */
  lone: 0.5,
  share: 2.5,
  /** Each bed or castle adds this share of what it adds in the normal game. */
  bedScale: 0.85,
};

/** Kibble Dividends: extra treats for each cat you own whenever you zoom past Zoomies!. */
export const KIBBLE = {
  /** Per cat, nap spot or toy you own (mortgaged ones pay nothing). */
  perCat: 5,
  /** Per cat bed (a castle counts as five). */
  perBed: 5,
};

// ---------------------------------------------------------------------------
// Players, tokens and AI
// ---------------------------------------------------------------------------

export const TOKENS = [
  { id: 'cat_face', label: 'Orange cat' },
  { id: 'black_cat', label: 'Black cat' },
  { id: 'grinning_cat', label: 'Happy cat' },
  { id: 'smiling_cat_with_heart-eyes', label: 'Lovestruck cat' },
  { id: 'cat_with_wry_smile', label: 'Smug cat' },
  { id: 'kissing_cat', label: 'Kissy cat' },
  { id: 'tiger_face', label: 'Tiger' },
  { id: 'lion', label: 'Lion' },
  { id: 'grinning_cat_with_smiling_eyes', label: 'Beaming cat' },
  { id: 'cat_with_tears_of_joy', label: 'Giggly cat' },
  { id: 'pouting_cat', label: 'Grumpy cat' },
  { id: 'weary_cat', label: 'Startled cat' },
  { id: 'fox', label: 'Fox' },
  { id: 'rabbit_face', label: 'Bunny' },
  { id: 'hamster', label: 'Hamster' },
  { id: 'mouse_face', label: 'Mouse' },
  { id: 'dog_face', label: 'Dog' },
  { id: 'panda', label: 'Panda' },
  { id: 'bear', label: 'Bear' },
  { id: 'koala', label: 'Koala' },
  { id: 'frog', label: 'Frog' },
  { id: 'owl', label: 'Owl' },
  { id: 'penguin', label: 'Penguin' },
  { id: 'unicorn', label: 'Unicorn' },
] as const;

/** One color per seat, in seat order. The first four are the original colors. */
export const PLAYER_COLORS = ['#e8655a', '#5b7fd6', '#6cc495', '#b07cd8', '#f0a23b', '#3fb3c2', '#e96fae', '#8a6a4f'] as const;

export type Difficulty = 'easy' | 'normal' | 'hard';

export const AI = {
  difficulties: ['easy', 'normal', 'hard'] as Difficulty[],
  defaultDifficulty: 'normal' as Difficulty,
  names: ['Whiskers', 'Mochi', 'Biscuit', 'Pumpkin', 'Noodle', 'Pepper', 'Tofu', 'Clementine'],
  /** Delay before each AI move, so people can follow along (ms). */
  thinkMs: { easy: 1100, normal: 1100, hard: 1100 } as Record<Difficulty, number>,

  /**
   * Skill runs from 0 (a kitten) to 1 (the best this AI can do). Every AI number below
   * is a [at skill 0, at skill 1] pair, blended by skill. Style dials (0-100, 50 = normal)
   * then nudge caution, building, trading and bidding.
   */
  presetSkill: { easy: 0.1, normal: 0.3, hard: 1 } as Record<Difficulty, number>,
  /**
   * Measured Elo at each skill, from two-cat AI games of up to 150 rounds (bun scripts/elo.ts),
   * with Normal pinned at 1200. A 100-point gap means the stronger cat wins about 64 games in
   * 100. The dice matter a lot: most of the gain comes from building sets up to three beds,
   * and the top of the scale is fairly flat.
   */
  eloTable: [
    [0, 1027],
    [0.1, 1040],
    [0.2, 1189],
    [0.4, 1210],
    [0.55, 1245],
    [0.75, 1252],
    [1, 1255],
  ] as [number, number][],
  eloStep: 25,
  /** Chance of a careless move (buying, bidding, building at random). */
  mistakes: [0.5, 0],
  /** How far off its sense of what a cat is worth can be (x value, either way). */
  valueNoise: [0.3, 0.03],
  /** Chance it skips a cat it could afford. */
  skipBuy: [0.4, 0],
  /** Extra value for a cat that finishes (or blocks) a set, as x price. */
  setBonus: [0.8, 2.2],
  /** Least it must come out ahead before it takes a trade (treats). */
  tradeMargin: [10, 80],
  /** Rounds between its own trade offers (at trading 50). Below minTradeSkill it never offers. */
  tradeEvery: [14, 2],
  minTradeSkill: 0.05,
  /** Cash offered for the last cat of a set, x its price (at trading 50). */
  tradeOffer: [2, 1.5],
  /** Only skilled cats add one of their own spare cats to sweeten an offer. */
  sweetenSkill: 0.7,
  /** Cash kept on hand no matter what (at caution 50). */
  reserve: [150, 110],
  /** Share of the worst visit fee on the board it keeps on hand (at caution 50). */
  dangerShare: [0.5, 0.4],
  /** Worst visit fee it worries about. */
  dangerCap: 1000,
  /** Highest bid as x list price (at bidding 50), and how much it shades below its value. */
  bidCeiling: [0.75, 1.2],
  bidShade: [0.6, 0.2] as [number, number],
  /** Beds per cat it builds up to (at building 50; 5 = a castle). */
  buildTarget: [2, 5],
  /** Most beds it adds in one turn (at building 50). */
  buildsPerTurn: [1, 3],
  /** It always pays its way out of the bath early from this skill (less often below), and from
   *  tubCampSkill late in the game camps there once others have built. */
  tubSkill: 0.5,
  tubCampSkill: 0.8,
  tubCampAfterRound: 14,
};

// ---------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------

export const AUDIO = {
  defaultMusicVolume: 0.45,
  defaultSfxVolume: 0.7,
  /** Music files in public/music, played in order. Leave empty to use the built-in generative lo-fi. */
  tracks: [
    { file: 'fire-place.mp3', title: 'Fire Place', artist: 'HoliznaCC0', license: 'CC0 1.0', url: 'https://freemusicarchive.org/music/holiznacc0/winter-lofi/fire-place/' },
    { file: 'first-snow.mp3', title: 'First Snow', artist: 'HoliznaCC0', license: 'CC0 1.0', url: 'https://freemusicarchive.org/music/holiznacc0/winter-lofi/first-snowmp3/' },
    { file: 'snow-drift.mp3', title: 'Snow Drift', artist: 'HoliznaCC0', license: 'CC0 1.0', url: 'https://freemusicarchive.org/music/holiznacc0/winter-lofi/snow-drift/' },
    { file: 'winter-blues.mp3', title: 'Winter Blues', artist: 'HoliznaCC0', license: 'CC0 1.0', url: 'https://freemusicarchive.org/music/holiznacc0/winter-lofi/winter-blues/' },
    { file: '2-hour-delay.mp3', title: '2 Hour Delay', artist: 'HoliznaCC0', license: 'CC0 1.0', url: 'https://freemusicarchive.org/music/holiznacc0/winter-lofi/2-hour-delay-1/' },
  ] as { file: string; title: string; artist: string; license: string; url: string }[],
  /** Start the playlist at a random track so each session feels fresh. */
  shuffleStart: true,
  /** Built-in generative lo-fi settings. */
  lofi: {
    bpm: 72,
    /** Chord progression as MIDI note numbers. */
    chords: [
      [53, 57, 60, 64], // Fmaj7
      [52, 55, 59, 62], // Em7
      [50, 53, 57, 60], // Dm7
      [48, 52, 55, 59], // Cmaj7
      [53, 57, 60, 64],
      [52, 55, 59, 62],
      [50, 53, 57, 60],
      [55, 59, 62, 65], // G7
    ],
    melodyScale: [60, 62, 64, 67, 69, 72, 74, 76],
    filterHz: 1800,
    crackle: 0.025,
  },
  stepMs: 170,
};

// ---------------------------------------------------------------------------
// UI timing
// ---------------------------------------------------------------------------

export const UI = {
  /** How often an open app looks for a new version of the site. */
  updateCheckMs: 60_000,
  toastMs: 3200,
  /** How long a player's cash counts up or down to its new amount (ms). */
  cashCountMs: 600,
  /** How long the dice tumble before they land (ms). */
  diceRollMs: 700,
  /** Pause after the dice land before the token starts moving (ms). */
  afterDiceMs: 250,
  /** Time per space as a token walks around the board (ms). */
  tokenHopMs: 190,
  /** Time for a token that jumps (into the tub, backwards) (ms). */
  tokenJumpMs: 450,
  /** Pause after a token lands before showing what happened next (ms). */
  afterLandMs: 300,
  /** How long a drawn card is shown before its effect plays out (ms). */
  cardPauseMs: 2000,
  /** Pause after other events (buys, rent, builds) so people can read them (ms). */
  eventPauseMs: 350,
  /** How long the card stays on screen (keep close to cardPauseMs). */
  cardShowMs: 2100,
  /** Full-screen scene for the biggest plays: how long it lasts, and when the impact frame hits (ms). */
  sceneMs: 2600,
  sceneImpactMs: 450,
  /** A single payment at least this big gets a scene. */
  bigHitAt: 500,
  /** Recent happenings shown in the middle of the board. */
  recentLines: 3,
  emotes: ['😻', '❤️', '😹', '🙀', '😾', '🐟'],
  emoteMs: 2600,
  bidSteps: [1, 10, 50, 100],
};

// ---------------------------------------------------------------------------
// Blanket Hogs (the card game): rules, cards, computer players, words
// ---------------------------------------------------------------------------

export const HOGS = {
  /** Pull the blanket this many steps to your side to win. */
  blanketToWin: 10,
  rounds: 9,
  /** Extra rounds played when the blanket ends exactly in the middle. */
  tieRounds: 1,
  energyPerTurn: 3,
  drawPerTurn: 2,
  /** The first player's first turn is smaller, to make up for going first. */
  firstTurnEnergy: 2,
  firstTurnDraw: 1,
  openingHand: [4, 5] as const,
  handLimit: 7,
  /** Places for cats and face-down cards, per player. */
  spots: 5,
  /** Being this many steps behind draws one more card each turn. */
  behindBy: 4,
  behindDraw: 1,
  bossCost: 2,
  goals: { pull: 4, strength: 12, cats: 4, faceDown: 2, discarded: 7 },
  marigoldBonus: 2,
  louDefense: 1,
  dotMax: 5,
  duchessBlock: 2,
  doorBlock: 1,
  winniePull: 2,
  nigelPull: 2,
  bellyPull: 2,
  sunnyDraw: 3,
  milkDraw: 3,
  boxPlaces: 2,
  sidCost: 2,
  loafWakes: 2,
  /** Happenings kept in a match, so a device that reconnects can catch up. */
  eventLimit: 60,
  /** Remember an unfinished match and whether the tutorial was offered. */
  storageKeys: {
    hostSave: 'catopoly.hogs.hostSave',
    guestSave: 'catopoly.hogs.guestSave',
    localSave: 'catopoly.hogs.localSave',
    deck: 'catopoly.hogs.deck',
    taught: 'catopoly.hogs.taught',
    difficulty: 'catopoly.hogs.difficulty',
  },
  /**
   * Computer players. samples: how many guesses it makes about hidden cards.
   * noise: random wobble in its judgement. bluff: how often it places a card
   * that does nothing face-down. lookahead: matches it plays out in its head.
   */
  ai: {
    easy: { samples: 1, noise: 5, bluff: 0.3, lookahead: 0 },
    normal: { samples: 2, noise: 1.2, bluff: 0.2, lookahead: 0 },
    hard: { samples: 3, noise: 0, bluff: 0.2, lookahead: 6 },
  } as Record<Difficulty, { samples: number; noise: number; bluff: number; lookahead: number }>,
  aiThinkMs: 750,
  /** Longest the computer looks ahead for one choice (ms). */
  aiMaxMs: 350,
  /** How long each kind of happening is shown (ms). */
  showMs: {
    turn: 900,
    play: 950,
    ownPlay: 260,
    place: 320,
    flip: 1200,
    trap: 1700,
    attack: 720,
    discard: 320,
    pull: 650,
    move: 620,
    small: 380,
    goal: 1100,
    over: 300,
  },
  /** Pause before passing for you when none of your face-down cards can answer. */
  autoPassMs: 700,
} as const;

export type FamilyId = 'zoomies' | 'loafs' | 'kittens' | 'mischief' | 'dreamers';
export const FAMILY_IDS: readonly FamilyId[] = ['zoomies', 'loafs', 'kittens', 'mischief', 'dreamers'];
export const FAMILIES: Record<FamilyId, { name: string; color: string; hint: string }> = {
  zoomies: { name: 'Zoomies', color: '#f6a54c', hint: 'Fast cats and big pulls.' },
  loafs: { name: 'Loafs', color: '#6cc495', hint: 'Strong cats that are hard to move.' },
  kittens: { name: 'Kittens', color: '#f49ac1', hint: 'Small cats that win as a group.' },
  mischief: { name: 'Mischief', color: '#9a7fd1', hint: 'Tricks with face-down cards.' },
  dreamers: { name: 'Dreamers', color: '#7f9fe0', hint: 'Cards that come back after they\'re discarded.' },
};

export type HogType = 'boss' | 'cat' | 'action' | 'pullTrap' | 'cancelTrap' | 'attackTrap';
export type HogCardDef = {
  name: string;
  /** Used where space is tight. */
  short: string;
  family: FamilyId;
  type: HogType;
  copies: number;
  energy: number;
  strength: number;
  /** Steps this cat moves the blanket when it pulls. */
  pull: number;
  text: string;
  goal?: string;
};

const boss = (family: FamilyId, name: string, short: string, strength: number, pull: number, text: string, goal: string): HogCardDef => ({ name, short, family, type: 'boss', copies: 1, energy: HOGS.bossCost, strength, pull, text, goal });
const kitty = (family: FamilyId, name: string, short: string, energy: number, strength: number, text: string, pull = 1): HogCardDef => ({ name, short, family, type: 'cat', copies: 2, energy, strength, pull, text });
const other = (family: FamilyId, type: 'action' | 'pullTrap' | 'cancelTrap' | 'attackTrap', name: string, short: string, copies: number, text: string): HogCardDef => ({ name, short, family, type, copies, energy: type === 'action' ? 1 : 0, strength: 0, pull: 0, text });

/** Every card. Art lives in public/cards/<id>.svg. */
export const HOG_CARDS = {
  biscuit: boss('zoomies', 'Captain Biscuit', 'Biscuit', 5, 3, 'Pulls 3.', 'Move the blanket 4 or more in one pull.'),
  comet: kitty('zoomies', 'Comet', 'Comet', 2, 3, 'Pulls 2.', 2),
  skid: kitty('zoomies', 'Hallway Skidder', 'Skidder', 1, 2, 'When played: move the blanket 1.'),
  turbo: kitty('zoomies', 'Turbo Beans', 'Turbo', 1, 2, 'Can attack and pull in the same turn.'),
  curtain: kitty('zoomies', 'Curtain Climber', 'Climber', 2, 3, 'When this cat wins an attack, move the blanket 1.'),
  laser: other('zoomies', 'action', 'Laser Dot', 'Laser Dot', 2, 'Choose an opposing cat. It can\'t act on its next turn.'),
  sock: other('zoomies', 'pullTrap', 'Sock Slide', 'Sock Slide', 1, 'The pull moves the blanket your way instead.'),
  toofast: other('zoomies', 'cancelTrap', 'Too Fast to Catch', 'Too Fast', 1, 'Cancel the card. If it\'s your pull, it moves 1 more.'),

  duchess: boss('loafs', 'Duchess Fluffington', 'Duchess', 7, 0, 'Can\'t pull. Opponent\'s pulls move 2 less.', 'Start your turn with 12 or more total strength.'),
  mossy: kitty('loafs', 'Mossy Tom', 'Mossy', 3, 6, 'Traps and action cards don\'t affect him.'),
  door: kitty('loafs', 'Doorway Sitter', 'Doorway', 2, 3, 'Can\'t pull. Opponent\'s pulls move 1 less.', 0),
  laundry: kitty('loafs', 'Warm Laundry Lou', 'Lou', 1, 3, '+1 strength when defending.'),
  keyboard: kitty('loafs', 'Keyboard Sitter', 'Keyboard', 2, 3, 'When played: the strongest opposing cat can\'t act on its next turn.'),
  sunny: other('loafs', 'action', 'Sunny Windowsill', 'Windowsill', 1, 'Draw 3. Your cats can\'t pull this turn.'),
  boneless: other('loafs', 'pullTrap', 'Suddenly Boneless', 'Boneless', 2, 'The pull does nothing. The cats that pulled can\'t act on their next turn.'),
  belly: other('loafs', 'attackTrap', 'Belly Rub Trap', 'Belly Rub', 1, 'Discard the attacking cat and move the blanket 2.'),

  marigold: boss('kittens', 'Marigold', 'Marigold', 4, 1, 'Your other cats have +2 strength.', 'Start your turn with 4 or more cats.'),
  pip: kitty('kittens', 'Pip Squeak', 'Pip', 1, 2, 'When played: your next 1-energy cat this turn is free.'),
  mimi: kitty('kittens', 'Me-Too Mimi', 'Mimi', 1, 1, '+1 strength for each other cat you have.'),
  nellie: kitty('kittens', 'Kneady Nellie', 'Nellie', 1, 2, 'When played: draw 1 if you have 2 or more other cats.'),
  bram: kitty('kittens', 'Babysitter Bram', 'Bram', 2, 4, 'Opponents must attack Bram before your other face-up cats.'),
  puddle: other('kittens', 'action', 'Cuddle Puddle', 'Puddle', 1, 'Move the blanket 1 for each cat you have.'),
  pile: other('kittens', 'action', 'Everybody On Top!', 'On Top!', 1, 'This turn, all your cats can attack and still pull, even ones you just played.'),
  anchors: other('kittens', 'pullTrap', 'Tiny Anchors', 'Anchors', 2, 'Move the blanket 1 for each cat you have.'),

  domino: boss('mischief', 'Domino Dapper', 'Domino', 5, 1, 'When played: take an opposing cat that has less strength.', 'Start your turn with 2 or more face-down cards.'),
  miso: kitty('mischief', 'Miso the Chatty', 'Miso', 1, 2, 'When played: look at all your opponent\'s face-down cards.'),
  tipper: kitty('mischief', 'Glass Tipper', 'Tipper', 2, 3, 'When played: return a face-down card to your opponent\'s hand.'),
  nigel: kitty('mischief', 'Not-Me Nigel', 'Nigel', 2, 3, 'When turned face-up on your opponent\'s turn, move the blanket 2.'),
  winnie: kitty('mischief', 'Whodunnit Winnie', 'Winnie', 1, 3, 'When your opponent attacks one of your face-down cards, move the blanket 2.'),
  box: other('mischief', 'action', 'Cardboard Box', 'Box', 1, 'Place up to 2 more cards face-down this turn.'),
  innocent: other('mischief', 'cancelTrap', 'Innocent Face', 'Innocent', 1, 'Cancel the card.'),
  toe: other('mischief', 'pullTrap', 'Toe Ambush', 'Toe Ambush', 2, 'Discard the strongest cat in the pull.'),

  loaf: boss('dreamers', 'Sir Loafington', 'Loafington', 6, 1, 'When played: bring back your 2 strongest discarded cats.', 'Have 7 or more cats in your discard pile.'),
  earl: kitty('dreamers', 'Earl Greypaw', 'Earl', 2, 3, 'When played: return your most recently discarded cat to your hand.'),
  nora: kitty('dreamers', 'Nine-Naps Nora', 'Nora', 1, 2, 'When discarded from play: draw 1.'),
  sid: kitty('dreamers', 'Sleepwalker Sid', 'Sid', 1, 2, 'Can be played from your discard pile for 2 energy.'),
  dot: kitty('dreamers', 'Dreamy Dot', 'Dot', 2, 2, '+1 strength for each cat in your discard pile, up to +5.'),
  milk: other('dreamers', 'action', 'Warm Milk', 'Warm Milk', 1, 'Discard one of your cats in play, then draw 3.'),
  lullaby: other('dreamers', 'action', 'Group Nap', 'Group Nap', 1, 'Discard one of your cats in play and one opposing cat.'),
  talk: other('dreamers', 'pullTrap', 'Twitchy Dream', 'Twitchy', 2, 'The pull moves 1 less. Bring back your strongest discarded cat.'),
} satisfies Record<string, HogCardDef>;
export type HogCardId = keyof typeof HOG_CARDS;

export type TutorialStepId = 'hello' | 'blanket' | 'energy' | 'playCat' | 'placeTrap' | 'pull' | 'answer' | 'attack' | 'playLou' | 'playSkidder' | 'pullAgain' | 'boss' | 'bigPull' | 'faceDown' | 'playBoss' | 'finish';

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const $ = (n: number) => `$${n.toLocaleString('en-US')}`;
export const money = $;

export const TEXT = {
  money: $,
  hogs: {
    title: 'Blanket Hogs',
    tagline: 'A card game for two. One blanket. Pull it to your side.',
    computerName: 'Pickles',
    home: {
      back: 'Catopoly',
      learn: 'Learn to play',
      learnHint: 'Granny Mittens walks you through a short match. You can skip it any time.',
      learnFirst: 'New here? Start with a short guided match. You can skip it any time.',
      skip: 'Skip, I\'ll figure it out',
      online: 'Play online',
      computer: 'Play the computer',
      computerHint: 'Three levels, from easy to hard.',
      cards: 'All 40 cards',
      rules: 'Rules',
      sound: 'Sound',
      resume: 'Resume match',
      resumeHint: 'You have a match in progress.',
    },
    lobby: {
      titleComputer: 'Play the computer',
      titleRoom: 'Your room',
      yourDeck: 'Your deck',
      deckHint: 'Pick two card families. Together they make your deck of 24 cards and 2 boss cards.',
      theirDeck: (name: string) => `${name}'s deck`,
      surprise: 'Surprise me',
      seeCards: 'See the cards',
      waiting: 'Waiting for the other player to join…',
      theyPicked: (name: string, a: string, b: string) => `${name} is playing ${a} and ${b}.`,
      start: 'Start match',
      waitHost: (name: string) => `Waiting for ${name} to start…`,
      pickTwo: 'Pick one more family.',
      level: 'Level',
      levelHints: {
        easy: 'Makes plenty of mistakes. Good for a first match.',
        normal: 'Plays sensibly.',
        hard: 'Thinks ahead.',
      } as Record<Difficulty, string>,
    },
    types: { boss: 'Boss cat', cat: 'Cat', action: 'Action', pullTrap: 'Pull trap', cancelTrap: 'Cancel trap', attackTrap: 'Attack trap' } as Record<HogType, string>,
    typeHints: {
      boss: 'Reach its goal to unlock it, then play it on your turn.',
      cat: '',
      action: 'Play it on your turn. It works once.',
      pullTrap: 'Place it face-down. Use it when your opponent pulls.',
      cancelTrap: 'Place it face-down. Use it when your opponent answers your pull, or cancels your trap.',
      attackTrap: 'Place it face-down. It works by itself when your opponent attacks it.',
    } as Record<HogType, string>,
    card: {
      energy: 'Energy',
      strength: 'Strength',
      pull: 'Pull',
      goal: 'Goal',
      copies: (n: number) => (n === 1 ? '1 in the deck' : `${n} in the deck`),
      faceDown: 'Face-down card',
      faceDownTheirs: 'Nobody but your opponent knows what this is. Attack it with one cat to turn it over.',
      seen: 'Your opponent has seen this card.',
      seenTheirs: 'You\'ve seen this face-down card.',
      stunned: 'Can\'t act',
      fresh: 'New: can pull, can\'t attack yet',
      unlocked: 'Ready!',
      locked: 'Locked',
      gone: 'Played',
    },
    match: {
      round: (n: number, of: number) => (n > of ? 'Extra round' : `Round ${n} of ${of}`),
      yourTurn: 'Your turn',
      theirTurn: (name: string) => `${name}'s turn`,
      thinking: (name: string) => `${name} is thinking…`,
      away: (name: string) => `${name} is offline. Waiting for them to come back…`,
      energy: 'Energy',
      hand: 'Hand',
      deck: 'Deck',
      discard: 'Discard',
      bosses: 'Boss cards',
      story: 'What happened',
      even: 'The blanket is in the middle',
      ahead: (n: number) => `You're ahead by ${n}`,
      behind: (n: number) => `You're behind by ${n}`,
      emptyDiscard: 'No cards here yet.',
      discardOf: (who: string) => `${who}: discard pile`,
      yours: 'You',
      play: (cost: number) => (cost ? `Play for ${cost} energy` : 'Play for free'),
      place: 'Place face-down',
      flip: 'Turn face-up',
      attack: 'Attack',
      details: 'Details',
      cancel: 'Cancel',
      pull: (n: number) => `Pull ${n}`,
      pullPlain: 'Pull',
      endTurn: 'End turn',
      endNoPull: 'End without pulling',
      confirmPull: (n: number) => `Pull ${n} and end turn`,
      choosePullers: 'Tap a cat to leave it out of the pull.',
      pickAttackTarget: (who: string, n: number) => `${who}: ${n} strength. Tap a card to attack, or add another cat.`,
      win: 'Win',
      lose: 'Lose',
      tie: 'Tie',
      unknown: '?',
      forecast: (a: number, b: number) => (a > b ? `${a} beats ${b}. Their cat is discarded.` : a === b ? `${a} ties ${b}. Everyone in the fight is discarded.` : `${a} loses to ${b}. Your side is discarded.`),
      forecastDown: 'This turns the card over. It could be a cat or a trap.',
      chooseOwn: 'Choose one of your cats.',
      chooseTheirs: 'Choose an opposing cat.',
      chooseDown: 'Choose a face-down card.',
      hint: 'Tap a card to see what it does.',
      hintAnswer: 'You can answer this pull.',
      hintReply: 'You can cancel their card.',
      nothingLeft: 'Pull the blanket or end your turn.',
      toss: (n: number) => `Too many cards. Discard ${n} from your hand.`,
      tossOne: 'Discard this card',
      answerTitle: (name: string, n: number) => `${name} is pulling ${n}. Answer it?`,
      answerHint: 'Use one of your face-down cards, or let it happen.',
      fightWho: 'Which cat should it fight?',
      replyTitle: (card: string) => `${card}! Cancel it?`,
      use: 'Use it',
      pass: 'Let it happen',
      menu: 'Menu',
      leave: 'Leave match',
      leaveHint: 'Your match is saved. You can resume it later.',
      again: 'Play again',
      home: 'Done',
      waitAgain: (name: string) => `Waiting for ${name} to start another…`,
      won: 'You win the blanket!',
      lost: (name: string) => `${name} wins the blanket`,
      tied: 'You share the blanket',
      byBlanket: 'Pulled all the way across.',
      byRounds: (n: number) => `Ahead by ${n} after the last round.`,
      byTie: 'It ended exactly in the middle.',
      skipShow: 'Tap to continue',
    },
    /** Why a button is greyed out. */
    why: {
      notNow: 'You can\'t do that right now.',
      energy: 'Not enough energy.',
      full: 'All your spots are full.',
      placed: 'You\'ve already placed a card face-down this turn.',
      target: 'Choose a card first.',
      fresh: 'New cats can\'t attack until your next turn.',
      tired: 'This cat has already attacked this turn.',
      stunned: 'This cat can\'t act right now.',
      cantPull: 'This cat can\'t pull.',
      noPull: 'Your cats can\'t pull this turn.',
      guard: 'You have to attack Bram first.',
      locked: 'Reach its goal to unlock it.',
      soon: 'You can turn it face-up next turn.',
      oneAtATime: 'Only one cat can attack a face-down card.',
      trapPlay: 'Traps only work from face-down.',
      noCats: 'There\'s no cat to use it on.',
    } as Record<string, string>,
    /** The story of the match. you: true when it's about the person reading. */
    log: {
      turn: (you: boolean, n: string, round: number) => `${you ? 'Your' : `${n}'s`} turn (round ${round}).`,
      behind: (you: boolean, n: string) => `${you ? 'You draw' : `${n} draws`} an extra card for being behind.`,
      play: (you: boolean, n: string, c: string) => `${you ? 'You play' : `${n} plays`} ${c}.`,
      place: (you: boolean, n: string) => `${you ? 'You place' : `${n} places`} a card face-down.`,
      flip: (you: boolean, n: string, c: string) => `${you ? 'Your' : `${n}'s`} face-down card is ${c}.`,
      attack: (cats: string, target: string, a: number, b: number) => `${cats} ${cats.includes(' and ') ? 'attack' : 'attacks'} ${target}: ${a} against ${b}.`,
      out: (c: string) => `${c} is discarded.`,
      toss: (you: boolean, n: string, c: string) => `${you ? 'You discard' : `${n} discards`} ${c}.`,
      pull: (you: boolean, n: string) => `${you ? 'You pull' : `${n} pulls`} the blanket.`,
      pulledNone: 'The pull doesn\'t move the blanket.',
      skip: (you: boolean, n: string) => `${you ? 'You don\'t' : `${n} doesn't`} pull.`,
      trap: (you: boolean, n: string, c: string) => `${you ? 'You use' : `${n} uses`} ${c}.`,
      wasted: (c: string) => `It was a trap: ${c}. It's discarded.`,
      cancelled: (c: string) => `${c} is cancelled.`,
      move: (you: boolean, n: string, steps: number, c?: string) => `${c ? `${c}: the` : 'The'} blanket moves ${steps} toward ${you ? 'you' : n}.`,
      stun: (c: string) => `${c} can't act for now.`,
      bounce: (you: boolean, n: string) => `A face-down card goes back to ${you ? 'your' : `${n}'s`} hand.`,
      steal: (you: boolean, n: string, c: string) => `${c} joins ${you ? 'you' : n}.`,
      back: (c: string, toHand: boolean) => (toHand ? `${c} returns to the hand.` : `${c} comes back.`),
      peek: (you: boolean, n: string) => `${you ? 'You look' : `${n} looks`} at the face-down cards.`,
      goal: (you: boolean, n: string, c: string) => `${you ? 'You unlock' : `${n} unlocks`} ${c}!`,
    },
    labels: {
      trap: 'Trap!',
      wasted: 'It was a trap',
      flip: 'Turned face-up',
      cancelled: 'Cancelled!',
      goal: 'Boss unlocked!',
      play: (name: string) => `${name} plays`,
    },
    rules: [
      { h: 'Goal', p: 'Pull the blanket 10 steps to your side and you win at once. If nobody has after 9 rounds, whoever has more of the blanket wins.' },
      { h: 'Your turn', p: 'Draw 2 cards and get 3 energy. Play cats and action cards by paying the number in the corner. You can also place one card face-down for free, attack, and turn an earlier face-down cat face-up. Then pull the blanket, or skip the pull. Either one ends your turn.' },
      { h: 'Attacking', p: 'Compare strength. The weaker cat is discarded, and a tie discards both. New cats can\'t attack until your next turn. Several cats can attack one cat together: add up their strength. A cat can attack or pull each turn, not both.' },
      { h: 'Pulling', p: 'Each cat that pulls moves the blanket 1 step, unless its card says otherwise. New cats can pull right away. Your opponent can answer with one face-down card.' },
      { h: 'Face-down cards', p: 'Any card can go face-down, even as a bluff. A face-down cat can jump out and fight a pulling cat. A trap does what it says. Attack a face-down card with one cat to turn it over: a trap is discarded without working, but your cat can\'t act on its next turn.' },
      { h: 'Boss cards', p: 'Your two boss cards wait beside your deck. Reach a boss card\'s goal to unlock it, then play it for 2 energy.' },
      { h: 'Catching up', p: 'When the blanket is 4 or more steps toward your opponent, you draw 3 cards instead of 2.' },
      { h: 'Spots and hand', p: 'You have 5 spots for cats and face-down cards. You can keep up to 7 cards in hand at the end of your turn.' },
    ],
    tutorial: {
      opponent: 'Pickles',
      teacher: 'Granny Mittens',
      next: 'Next',
      begin: 'Let\'s play',
      skip: 'Skip tutorial',
      notYet: 'Follow the glowing card or button for now.',
      progress: (n: number, of: number) => `${n} of ${of}`,
      doneTitle: 'You\'ve got it!',
      done: 'That\'s how to play. Pick two card families and try a real match.',
      doneButton: 'Pick a deck',
      steps: {
        hello: { h: 'Hello, dear!', p: 'I\'m Granny Mittens. Let\'s play a short match together. It takes about 3 minutes, and you can skip it any time.' },
        blanket: { h: 'This is the blanket', p: 'Pull it 10 steps to your side and you win. If nobody does in 9 rounds, whoever has more of it wins.' },
        energy: { h: 'Energy pays for cards', p: 'You get 3 energy each turn, but only 2 on the very first turn. A card\'s cost is the number in its corner.' },
        playCat: { h: 'Play a cat', p: 'Comet costs 2. Tap Comet in your hand, then tap Play.' },
        placeTrap: { h: 'Set a trap', p: 'Each turn you can place one card face-down for free. Suddenly Boneless is a trap. Tap it, then tap Place face-down.' },
        pull: { h: 'Pull the blanket', p: 'New cats can pull right away, and Comet pulls 2. Tap Pull, then confirm. Pulling ends your turn.' },
        answer: { h: 'Spring your trap!', p: 'Pickles is pulling. You can answer with a face-down card. Use Suddenly Boneless to stop the pull.' },
        attack: { h: 'Now attack', p: 'The higher strength wins. Comet has 3 and Nellie has 2. Tap Comet, tap Nellie, then tap Attack.' },
        playLou: { h: 'You need someone to pull', p: 'A cat can attack or pull each turn, not both. Comet has attacked, so play Warm Laundry Lou.' },
        playSkidder: { h: 'Some cats do something when played', p: 'Hallway Skidder moves the blanket 1 as soon as you play it. You have the energy, so play it too.' },
        pullAgain: { h: 'Pull with both', p: 'Lou and Skidder pull 1 each. Tap Pull, then confirm.' },
        boss: { h: 'Meet your boss card', p: 'Captain Biscuit waits beside your deck. His goal is to move the blanket 4 or more in one pull. Reach it, and you can play him.' },
        bigPull: { h: 'Go for the goal', p: 'Comet pulls 2, Lou pulls 1 and Skidder pulls 1. That\'s 4! Pull with everyone.' },
        faceDown: { h: 'What\'s under there?', p: 'Pickles has a face-down card. If it\'s a trap, it could spoil your pull. Send Lou to attack it. The trap won\'t work, but Lou has to sit out a turn.' },
        playBoss: { h: 'Bring out the boss', p: 'You unlocked Captain Biscuit. Tap him beside your deck, then play him for 2 energy.' },
        finish: { h: 'Finish it!', p: 'Biscuit pulls 3, Comet pulls 2 and Skidder pulls 1. That\'s enough to win. Pull!' },
      } satisfies Record<TutorialStepId, { h: string; p: string }> as Record<TutorialStepId, { h: string; p: string }>,
    },
    aria: {
      unit: (name: string, strength: number, pull: number) => `${name}, strength ${strength}, pull ${pull}`,
      down: 'Face-down card',
      empty: 'Empty spot',
      meter: (lead: number) => (lead === 0 ? 'Blanket in the middle' : lead > 0 ? `Blanket ${lead} toward you` : `Blanket ${-lead} toward your opponent`),
      energy: (n: number) => `${n} energy left`,
      emote: (e: string) => `Send ${e}`,
      family: (name: string) => `Cards in ${name}`,
    },
  },
  home: {
    playOnline: 'Play online',
    playOnlineHint: 'With someone far away. No accounts, no server.',
    createRoom: 'Start a room',
    joinRoom: 'Join a room',
    playLocal: 'Play on this device',
    playLocalHint: 'Against AI cats, or pass the phone around.',
    cardGame: 'Blanket Hogs',
    cardGameHint: 'A card game for two. Play cats, set traps, and pull the blanket to your side.',
    cardGameOpen: 'Play the card game',
    resume: 'Resume game',
    howTo: 'How to play',
    credits: 'Credits',
    settings: 'Sound',
    install: 'Install app',
  },
  setup: {
    titleLocal: 'New game on this device',
    titleHost: 'Your room',
    yourName: 'Your name',
    defaultNames: ['Kitty', 'Pounce', 'Snickers', 'Marmalade', 'Socks', 'Butterscotch', 'Nugget', 'Pebble'],
    pickToken: 'Pick your cat',
    pickTokenFor: (name: string) => `Pick a cat for ${name || 'this player'}`,
    tapToChange: 'Tap a cat to change it.',
    playerName: (n: number) => `Player ${n}`,
    namePlaceholder: 'Name',
    maxPlayers: (n: number) => `That's a full table: ${n} players.`,
    firstTurn: 'Who goes first',
    firstTurnHint: 'Turns go down the list in this order, then back to the top.',
    firstRandom: 'Random',
    firstList: 'Top of the list',
    players: 'Players',
    addAi: 'Add AI cat',
    addHuman: 'Add a person',
    remove: 'Remove',
    difficulty: 'Difficulty',
    difficultyNames: { easy: 'Easy', normal: 'Normal', hard: 'Hard' } as Record<Difficulty, string>,
    difficultyHints: {
      easy: 'Playful kitten. Makes silly choices.',
      normal: 'House cat. Plays sensibly.',
      hard: 'Alley boss. Trades hard and builds fast.',
    } as Record<Difficulty, string>,
    custom: 'Custom',
    customHint: 'Tuned by hand.',
    elo: (n: number) => `Elo ${n}`,
    tune: 'Tune',
    tuneTitle: (name: string) => `Tune ${name}`,
    tuneIntro: 'Elo sets how well it plays. Normal is 1200, and 100 points more wins about 64 games in 100. The dice still decide a lot.',
    eloLabel: 'Strength (Elo)',
    styles: {
      caution: { label: 'Caution', low: 'Spends freely', high: 'Keeps plenty of cash' },
      building: { label: 'Building', low: 'Builds slowly', high: 'Builds tall and fast' },
      trading: { label: 'Trading', low: 'Never offers trades', high: 'Offers trades often' },
      bidding: { label: 'Bidding', low: 'Bids low', high: 'Bids high' },
    },
    tuneReset: 'Back to Normal',
    tuneDone: 'Done',
    options: 'Options',
    startingCash: 'Starting cash',
    quickDeal: 'Quick start',
    quickDealOff: 'Off',
    quickDealValue: (n: number) => `Deal ${n} cats each`,
    quickDealHint: 'Everyone buys a few random cats at the start for a shorter game.',
    roundLimit: 'Game length',
    roundLimitOff: 'Until one cat is left',
    roundLimitValue: (n: number) => `${n} rounds, then richest wins`,
    declineMode: 'Passing on a cat',
    declineModeHint: 'House rule: when someone lands on a cat and doesn\'t want it.',
    declineAuction: 'Auction it',
    declineSkip: 'Just leave it',
    board: 'Board',
    boardNames: { classic: 'Cozy Corner', giant: 'Big Cat Mansion' } as Record<BoardId, string>,
    boardHints: {
      classic: 'The classic 40-space board.',
      giant: 'A giant 56-space board with Pocket Cats, Rare Royals, Cat Flaps, Purrthday Parties, Treat Jars, Dinner Time and a runaway Yarn Ball. Longer games.',
    } as Record<BoardId, string>,
    autoSell: 'Short on treats',
    autoSellHint: 'Treat Scramble: when you owe more than you have, the game sells beds and mortgages cats for you, least useful first. If that still isn\'t enough, you\'re out.',
    autoSellOn: 'Scramble for me',
    autoSellOff: 'I\'ll do it myself',
    houseRules: 'Fairer play',
    houseRulesHint: 'Optional rules that take some luck out of the dice. All off is the original game.',
    balanced: 'Fair Fur visit fees',
    balancedHint: 'Evens out what each color set earns for what it costs, based on how often cats really get landed on. Prices stay the same. The Big Floofs and Patchwork Coats (the blues) change the most.',
    softPaws: 'Soft Paws visit fees',
    softPawsHint: 'Visit fees grow with how much of a color set the owner has collected, and beds and castles add less, so one unlucky landing stings less.',
    dividends: 'Kibble Dividends',
    dividendsHint: (perCat: number, perBed: number) => `Every time you zoom past Zoomies!, collect ${$(perCat)} for each cat you own and ${$(perBed)} for each bed on it.`,
    on: 'On',
    off: 'Off',
    start: 'Start game',
    needPlayers: 'Add at least one more player.',
    waitingForGuest: 'Waiting for your friend to join…',
    back: 'Back',
    human: 'Person',
    ai: 'AI',
    you: 'you',
    online: 'online',
    offline: 'offline',
  },
  room: {
    codeLabel: 'Room code',
    shareHint: 'Send this link or code to your friend.',
    copyLink: 'Copy invite link',
    share: 'Share',
    copied: 'Copied!',
    connecting: 'Opening room…',
    ready: 'Room open',
    joinTitle: 'Join a room',
    enterCode: 'Room code',
    join: 'Join',
    joining: 'Looking for the room…',
    joinSlow: 'Still looking. Make sure your friend has the room open. If it never connects, use an invite code instead.',
    joined: 'Connected! Waiting for the host to start…',
    hostLeft: 'The host is offline. Waiting for them to come back…',
    manualTitle: 'Connect with invite codes',
    manualHint: 'Use this if the room code doesn\'t connect (some work or school networks block it).',
    manualHostStep1: '1. Send this invite code to your friend.',
    manualHostStep2: '2. Paste the reply code they send back.',
    manualGuestStep1: '1. Paste the invite code from the host.',
    manualGuestStep2: '2. Send this reply code back to the host.',
    makeInvite: 'Make invite code',
    makeReply: 'Make reply code',
    connect: 'Connect',
    pasteHere: 'Paste code here',
    working: 'Working…',
    badCode: 'That code didn\'t work. Copy the whole thing and try again.',
    manualConnected: 'Connected!',
    useManual: 'Use invite codes instead',
    full: 'This room is full.',
    gameStarted: 'This game already started and you are not in it.',
  },
  game: {
    yourTurn: 'Your turn!',
    /** When several people share this device, say whose turn it is by name. */
    namedTurn: (name: string) => `${name}, your turn!`,
    theirTurn: (name: string) => `${name}${name.endsWith('s') ? "'" : "'s"} turn`,
    roll: 'Roll',
    rollAgain: 'Roll again (doubles!)',
    endTurn: 'End turn',
    buy: (price: number) => `Adopt for ${$(price)}`,
    auction: 'Auction',
    skip: 'Leave it',
    payTub: (fee: number) => `Pay ${$(fee)}`,
    useCard: 'Use skip card',
    rollDoubles: 'Roll for doubles',
    inTub: (tries: number, max: number) => `In the tub (try ${tries + 1} of ${max})`,
    pot: 'Catnip Patch',
    potHint: 'Taxes and fees land here. Stop on the Catnip Patch to collect it all.',
    cash: 'Cash',
    worth: 'Worth',
    myCats: 'My cats',
    trade: 'Trade',
    log: 'Story so far',
    menu: 'Menu',
    leave: 'Leave game',
    version: (when: string) => `Version from ${when}`,
    leaveConfirm: 'Leave this game? You can resume it from the home screen.',
    round: (n: number, limit: number) => (limit ? `Round ${n} of ${limit}` : `Round ${n}`),
    debt: (amount: number) => `You owe ${$(amount)}. Sell beds or mortgage cats to raise cash.`,
    rules: 'House rules',
    payDebt: 'Pay',
    needMore: (n: number) => `You need ${$(n)} more.`,
    tradeAfterAuction: 'Trading opens again after the auction.',
    tradeOneAtATime: 'One trade at a time. Wait for the open one to finish.',
    watching: 'You are watching this game.',
    bankrupt: 'Give up',
    bankruptConfirm: 'Give up? Everything you own goes to whoever you owe.',
    waiting: (name: string) => `Waiting for ${name}…`,
    aiThinking: (name: string) => `${name} is thinking…`,
    noCats: 'No cats yet. Land on one and adopt it!',
    winner: (name: string) => `${name} wins!`,
    winnerSub: 'The coziest cat collector of them all.',
    playAgain: 'Back to home',
    rematch: 'Rematch',
    offline: 'offline',
    emote: 'Send a meow',
    music: 'Music',
    sfx: 'Sounds',
    owner: (name: string) => `Owned by ${name}`,
    unowned: 'Up for adoption',
    mortgaged: 'Mortgaged',
    close: 'Close',
    netWorth: 'Net worth',
    tubCards: (n: number) => `${n} skip card${n === 1 ? '' : 's'}`,
  },
  deed: {
    price: 'Adoption fee',
    rent: 'Visit fee',
    rentFullSet: 'With the whole set',
    beds: (n: number) => `With ${n} cat bed${n === 1 ? '' : 's'}`,
    castle: 'With a cat castle',
    bedCost: (n: number) => `Cat beds cost ${$(n)} each`,
    mortgageValue: (n: number) => `Mortgage value ${$(n)}`,
    napRent: (n: number, rent: number) => `${n} nap spot${n === 1 ? '' : 's'} owned: ${$(rent)}`,
    toyRent: (n: number, mult: number) => `${n} toy${n === 1 ? '' : 's'} owned: ${mult} × dice roll`,
    softPaws: 'Soft Paws: the fee depends on how much of the set the owner holds.',
    softPawsRow: (n: number, total: number) => `Owner has ${n} of ${total}`,
    kibble: (perCat: number, perBed: number) => `Kibble Dividends: the owner collects ${$(perCat)} plus ${$(perBed)} per bed when passing Zoomies!`,
    tunnel: 'Pop straight out of the other Cat Flap.',
    party: (n: number) => `Purrthday! Every other cat gives you ${$(n)}.`,
    treats: (n: number) => `Roll one die and collect ${$(n)} for each pip.`,
    dinner: (n: number) => `Pay ${$(n)} for each cat, nap spot and toy you own into the Catnip Patch.`,
    yarn: 'Roll one die and chase the yarn that many spaces forward.',
    build: (cost: number) => `Add bed (${$(cost)})`,
    sell: (refund: number) => `Sell bed (+${$(refund)})`,
    mortgage: (n: number) => `Mortgage (+${$(n)})`,
    unmortgage: (n: number) => `Unmortgage (${$(n)})`,
    whyFullSet: 'Own the whole color set to add beds.',
    whyMortgaged: 'Unmortgage every cat in this set to add beds.',
    whyEven: (name: string) => `Build evenly: add a bed to ${name} first.`,
    whyBedCash: (n: number) => `You need ${$(n)} more for a bed.`,
    whySellEven: (name: string) => `Sell evenly: sell a bed from ${name} first.`,
    whyMortgageBeds: 'Sell the beds in this set before mortgaging.',
    whyUnmortgageCash: (n: number) => `You need ${$(n)} more to unmortgage.`,
    facts: 'Cat fact',
    tax: (n: number) => `Pay ${$(n)} into the Catnip Patch`,
    start: (n: number) => `Collect ${$(n)} each time you pass`,
    tub: 'Just peeking if you land here. If you fall in, roll doubles, pay, or use a skip card to get out.',
    gotoTub: 'Splash! Go straight to Bath Time.',
    pot: 'Collect everything in the Catnip Patch.',
    card: (deck: string) => `Draw a ${deck} card.`,
    level: (houses: number) => (houses === 5 ? 'Cat castle' : houses ? `${houses} bed${houses === 1 ? '' : 's'}` : ''),
  },
  auction: {
    title: (name: string) => `Auction: ${name}`,
    hint: 'Secret bids. Highest bid adopts the cat. Ties go to whoever is next in turn order.',
    yourBid: 'Your bid',
    bid: (n: number) => `Bid ${$(n)}`,
    pass: 'Pass',
    waiting: 'Waiting for the other bids…',
    submitted: 'Bid in!',
    whoseBid: (name: string) => `${name}, it's your bid (pass the device)`,
  },
  trade: {
    title: 'Propose a trade',
    with: 'Trade with',
    youGive: 'You give',
    youGet: 'You get',
    cash: 'Cash',
    send: 'Send offer',
    cancel: 'Cancel',
    incoming: (name: string) => `${name} offers a trade`,
    passTo: (to: string, from: string) => `${to}, ${from} wants to trade with you (pass the device)`,
    accept: 'Accept',
    decline: 'Decline',
    pending: (name: string) => `Waiting for ${name} to answer…`,
    withdraw: 'Withdraw offer',
    onYourTurn: 'You can offer trades on your turn.',
    empty: 'Pick at least one thing to trade.',
    noBuildings: 'Cats with beds can\'t be traded. Sell the beds first.',
    theyGive: 'They give',
    theyGet: 'They get',
    skipCard: 'Skip card',
  },
  log: {
    start: 'The game begins. Good luck, kitties!',
    rolled: (name: string, a: number, b: number) => `${name} rolled ${a} + ${b}${a === b ? ' (doubles!)' : ''}.`,
    passStart: (name: string, n: number) => `${name} passed Zoomies! and got ${$(n)}.`,
    landed: (name: string, space: string) => `${name} landed on ${space}.`,
    bought: (name: string, space: string, price: number) => `${name} adopted ${space} for ${$(price)}.`,
    declined: (name: string, space: string) => `${name} passed on ${space}. Off to auction!`,
    skipped: (name: string, space: string) => `${name} left ${space} for someone else.`,
    auctionWon: (name: string, space: string, price: number) => `${name} won ${space} at auction for ${$(price)}.`,
    auctionNone: (space: string) => `Nobody bid on ${space}.`,
    paidRent: (name: string, owner: string, amount: number, space: string) => `${name} paid ${owner} ${$(amount)} to visit ${space}.`,
    paidTax: (name: string, amount: number, space: string) => `${name} paid ${$(amount)} for ${space}.`,
    potWon: (name: string, amount: number) => `${name} rolled in the Catnip Patch and got ${$(amount)}!`,
    potEmpty: (name: string) => `${name} sniffed the Catnip Patch. It's empty.`,
    toTub: (name: string) => `${name} fell in the tub! Splash!`,
    tripleDoubles: (name: string) => `${name} rolled three doubles in a row. Into the tub!`,
    tubEscapeDoubles: (name: string) => `${name} rolled doubles and hopped out of the tub.`,
    tubStay: (name: string) => `${name} is still soggy in the tub.`,
    tubPaid: (name: string, fee: number) => `${name} paid ${$(fee)} to get out of the tub.`,
    tubCard: (name: string) => `${name} used a skip card to get out of the tub.`,
    card: (name: string, deck: string, text: string) => `${name} drew ${deck}: "${text}"`,
    built: (name: string, space: string) => `${name} added a bed to ${space}.`,
    builtCastle: (name: string, space: string) => `${name} built a cat castle on ${space}!`,
    sold: (name: string, space: string) => `${name} sold a bed from ${space}.`,
    mortgaged: (name: string, space: string) => `${name} mortgaged ${space}.`,
    unmortgaged: (name: string, space: string) => `${name} paid off ${space}.`,
    trade: (a: string, b: string) => `${a} and ${b} made a trade.`,
    tradeDeclined: (a: string, b: string) => `${b} declined ${a}'s trade.`,
    bankrupt: (name: string) => `${name} is out of treats and leaves the game.`,
    gameOver: (name: string) => `${name} wins the game!`,
    roundLimit: 'Time is up! Richest cat collector wins.',
    dealt: (name: string, space: string) => `${name} adopted ${space} in the quick start.`,
    debt: (name: string, amount: number) => `${name} owes ${$(amount)} and needs to raise cash.`,
    paidDebt: (name: string) => `${name} paid up.`,
    cardGain: (name: string, amount: number) => `${name} collected ${$(amount)}.`,
    cardPay: (name: string, amount: number) => `${name} put ${$(amount)} into the Catnip Patch.`,
    scramble: (name: string, short: number, parts: string[]) => `${name} was ${$(short)} short and scrambled: ${parts.join(', ')}.`,
    scrambleSold: (n: number, space: string) => `sold ${n === 1 ? 'a bed' : `${n} beds`} from ${space}`,
    scrambleMortgaged: (space: string) => `mortgaged ${space}`,
    scrambleFailed: (name: string, amount: number) => `${name} couldn't raise ${$(amount)}, even selling everything.`,
    kibble: (name: string, amount: number) => `${name} collected ${$(amount)} in Kibble Dividends.`,
    collectEach: (name: string, amount: number) => `Every cat chipped in. ${name} collected ${$(amount)}.`,
    tunnel: (name: string, space: string) => `${name} zipped through the ${space} to the far side!`,
    party: (name: string, space: string) => `${name} is throwing a ${space}!`,
    treats: (name: string, pips: number, amount: number) => `${name} rolled ${pips} at the Treat Jar and got ${$(amount)}.`,
    dinner: (name: string, cats: number, amount: number) => `Dinner Time! ${name} fed ${cats} cat${cats === 1 ? '' : 's'} for ${$(amount)}.`,
    dinnerFree: (name: string) => `Dinner Time! ${name} has no cats to feed yet.`,
    yarn: (name: string, steps: number) => `${name} chased the Yarn Ball ${steps} space${steps === 1 ? '' : 's'}!`,
    outCard: (name: string) => `${name} kept a skip card for later.`,
  },
  /** Big words that pop up in the middle of the board for big moments. */
  /** Words for the full-screen scenes on the biggest plays. */
  cutscene: {
    castle: 'CAT CASTLE!',
    castleSub: (name: string, space: string) => `${name} crowns ${space}`,
    jackpot: 'JACKPOT!',
    jackpotSub: (name: string, n: number) => `${name} scoops ${$(n)} of catnip`,
    knockout: 'KNOCKED OUT!',
    knockoutSub: (name: string) => `${name} is out of the game`,
    bigHit: 'CRITICAL HIT!',
    bigHitSub: (name: string, n: number) => `${name} pays ${$(n)}`,
  },
  callout: {
    doubles: 'Doubles!',
    adopted: 'Adopted!',
    ouch: (n: number) => `Ouch! −${$(n)}`,
    splash: 'Splash!',
    zoomies: (n: number) => `Zoomies! +${$(n)}`,
  },
  errors: {
    notYourTurn: 'It isn\'t your turn.',
    cantAfford: 'Not enough cash.',
    invalid: 'You can\'t do that right now.',
  },
  howTo: {
    title: 'How to play',
    sections: [
      { h: 'Goal', p: 'Adopt cats, collect visit fees, and be the last cat collector standing (or the richest when the round limit ends the game).' },
      { h: 'Your turn', p: 'Roll the dice and move. Land on an unowned cat, nap spot or toy and you can adopt it. If you pass, it goes to a secret-bid auction.' },
      { h: 'Visit fees', p: 'Land on someone else\'s cat and you pay them a visit fee. Owning the whole color set doubles it, and cat beds and castles raise it a lot.' },
      { h: 'Cat beds and castles', p: 'Own a whole color set to add cat beds, building evenly. Four beds can become a cat castle. Tap any of your cats to build.' },
      { h: 'Bath Time', p: 'Land on Into the Tub!, draw a splash card, or roll doubles three times and you fall in. Roll doubles, pay, or use a skip card to get out. You still collect fees while soaking.' },
      { h: 'Catnip Patch', p: 'Vet Visits, the Dog Next Door, tub fees and card payments all go into the Catnip Patch in the middle. Land on it to collect everything.' },
      { h: 'Trading', p: 'On your turn, tap Trade to offer cats, treats or skip cards to another player. One offer can be open at a time, and an offer nobody has answered lapses when your turn ends.' },
      { h: 'AI cats', p: 'Each AI cat has an Elo rating: higher plays better. Pick Easy, Normal or Hard, or set the rating yourself and tune how careful it is with cash, how hard it builds, how much it trades and how high it bids.' },
      { h: 'Cash trouble', p: 'If you owe more than you have, sell beds or mortgage cats. With Treat Scramble on, the game does this for you, least useful first. If you still can\'t pay, you\'re out.' },
      { h: 'Big Cat Mansion', p: 'The giant board has two more color sets, two Cat Flaps that pop you out on the far side, a Purrthday Party where everyone gives you treats, Treat Jars, Dinner Time (pay for each cat you own) and a Yarn Ball that sends you chasing a few more spaces.' },
      { h: 'Fairer play', p: 'Fair Fur prices even out what each color set earns. Soft Paws makes visit fees depend more on whole sets and less on beds. Kibble Dividends pay you a little for every cat you own each time you pass Zoomies!.' },
      { h: 'Playing online', p: 'One person starts a room and shares the link or code. Everything runs directly between your devices. If you close the app, tap Resume to pick up where you left off.' },
    ],
  },
  credits: {
    title: 'Credits',
    intro: 'Catopoly is a fan-made game inspired by classic cat-themed property trading games. All names, card text and code here are original.',
    items: [
      { what: 'Cat and icon art', who: 'Fluent Emoji by Microsoft', license: 'MIT', url: 'https://github.com/microsoft/fluentui-emoji' },
      { what: 'Fonts', who: 'Fredoka and Nunito', license: 'SIL Open Font License 1.1', url: 'https://fontsource.org' },
      { what: 'Peer-to-peer networking', who: 'Trystero by Dan Motzenbecker', license: 'MIT', url: 'https://github.com/dmotz/trystero' },
      { what: 'Sound effects', who: 'Made for this game in code', license: 'CC0', url: '' },
      { what: 'Music: Winter Lofi album', who: 'HoliznaCC0 (Free Music Archive)', license: 'CC0 1.0 public domain', url: 'https://freemusicarchive.org/music/holiznacc0/winter-lofi' },
    ],
  },
  settings: {
    title: 'Sound',
    music: 'Music',
    sfx: 'Sound effects',
    nowPlaying: 'Now playing',
    generative: 'Cozy lo-fi (made live in your browser)',
  },
  aria: {
    board: 'Game board',
    dice: (a: number, b: number) => `Dice showing ${a} and ${b}`,
    soundToggle: 'Sound settings',
    menu: 'Menu',
    close: 'Close',
    token: (label: string) => `Token: ${label}`,
    changeToken: (name: string) => `Change ${name || 'this player'}'s cat`,
    moveUp: (name: string) => `Move ${name || 'this player'} up`,
    moveDown: (name: string) => `Move ${name || 'this player'} down`,
    seatName: (n: number) => `Name of player ${n}`,
  },
  misc: {
    aiBadge: (elo: number) => `AI · ${elo}`,
    yourSeat: '(you)',
    vs: 'vs',
    cardFrom: (deck: string) => deck,
    soakTries: (n: number, max: number) => `${n}/${max}`,
    roundShort: (n: number) => `R${n}`,
    pass: 'Pass the device to',
    ok: 'OK',
    backHome: 'Home',
    resumeHint: 'You have a game in progress.',
    discard: 'Discard saved game',
    hostCode: (code: string) => `Room ${code}`,
    noTrades: 'No one to trade with.',
    tradeTotal: (n: number) => `${n} item${n === 1 ? '' : 's'}`,
  },
  update: {
    ready: 'A new version is ready.',
    reload: 'Update',
  },
};
