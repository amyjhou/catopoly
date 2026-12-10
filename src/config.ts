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
  tagline: 'A cozy cat-collecting board game for two (or more)',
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
  maxPlayers: 4,
  /** Choices offered in setup. 0 means off. */
  quickDealChoices: [0, 2, 3, 4],
  roundLimitChoices: [0, 15, 25, 40],
  startingCashChoices: [1000, 1500, 2000],
  defaultQuickDeal: 0,
  defaultRoundLimit: 0,
  /** House rule: 'auction' (classic) or 'skip' (passing just leaves the cat unowned). */
  defaultDeclineMode: 'auction' as 'auction' | 'skip',
  /** Railroad-style "nap spot" rent by number owned. */
  napRent: [25, 50, 100, 200],
  /** Utility-style "toy" multiplier of the dice total by number owned. */
  toyMultiplier: [4, 10],
  logLimit: 80,
} as const;

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

export type GroupId = 'alley' | 'patch' | 'pointed' | 'wild' | 'fluff' | 'silver' | 'cuddle' | 'floof';

export const GROUPS: Record<GroupId, { name: string; color: string; buildCost: number }> = {
  alley: { name: 'Alley Cats', color: '#a9744f', buildCost: 50 },
  patch: { name: 'Patchwork Coats', color: '#8fd3f4', buildCost: 50 },
  pointed: { name: 'Pointed Pals', color: '#f49ac1', buildCost: 100 },
  wild: { name: 'Wild Spots', color: '#f6a54c', buildCost: 100 },
  fluff: { name: 'Fluffballs', color: '#e8655a', buildCost: 150 },
  silver: { name: 'Silver Coats', color: '#f3d14b', buildCost: 150 },
  cuddle: { name: 'Cuddle Club', color: '#6cc495', buildCost: 200 },
  floof: { name: 'Big Floofs', color: '#5b7fd6', buildCost: 200 },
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
  | { kind: 'gotoTub'; name: string; icon: string };

/** The 40 spaces, clockwise from the start corner. */
export const BOARD: readonly SpaceDef[] = [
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
export const TUB_INDEX = 10;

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
  | { kind: 'nearestNap' };

export type CardDef = { text: string; effect: CardEffect };

export const DECKS = {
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
} as const;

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
] as const;

export const PLAYER_COLORS = ['#e8655a', '#5b7fd6', '#6cc495', '#b07cd8'] as const;

export type Difficulty = 'easy' | 'normal' | 'hard';

export const AI = {
  difficulties: ['easy', 'normal', 'hard'] as Difficulty[],
  defaultDifficulty: 'normal' as Difficulty,
  names: ['Whiskers', 'Mochi', 'Biscuit', 'Pumpkin', 'Noodle', 'Pepper', 'Tofu', 'Clementine'],
  /** Delay before each AI move, so people can follow along (ms). */
  thinkMs: { easy: 1100, normal: 1100, hard: 1100 } as Record<Difficulty, number>,
  /** Cash an AI tries to keep on hand. */
  reserve: { easy: 300, normal: 150, hard: 100 } as Record<Difficulty, number>,
  /** Chance an easy AI makes a random choice instead of a sensible one. */
  easyRandomness: 0.35,
  /** Chance an easy AI simply skips a purchase it could afford. */
  easySkipBuy: 0.35,
  /** How far above list price each AI will bid in an auction (x price). */
  bidCeiling: { easy: 0.8, normal: 1.0, hard: 1.2 } as Record<Difficulty, number>,
  /** Sealed bids are shaded below value: [base, random spread] multiplier. */
  bidShade: { easy: [0.3, 0.5], normal: [0.75, 0.15], hard: [0.5, 0.15] } as Record<Difficulty, [number, number]>,
  /** Value boost for a property that completes or blocks a set. */
  setBonus: { easy: 1.0, normal: 1.5, hard: 2.0 } as Record<Difficulty, number>,
  /** Whether this level proposes trades, and how often it may (turns). */
  tradeEvery: { easy: 0, normal: 6, hard: 3 } as Record<Difficulty, number>,
  /** Cash offered for the last piece of a set, as a multiple of its price. */
  tradeOffer: { easy: 0, normal: 1.9, hard: 1.5 } as Record<Difficulty, number>,
  /** Max beds per property this level tries to build to. */
  buildTarget: { easy: 2, normal: 3, hard: 5 } as Record<Difficulty, number>,
  /** Rounds into the game after which hard AI prefers to stay in the tub. */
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
  toastMs: 3200,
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
  /** Recent happenings shown in the middle of the board. */
  recentLines: 3,
  emotes: ['😻', '❤️', '😹', '🙀', '😾', '🐟'],
  emoteMs: 2600,
  bidSteps: [1, 10, 50, 100],
};

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const $ = (n: number) => `$${n.toLocaleString('en-US')}`;
export const money = $;

export const TEXT = {
  money: $,
  home: {
    playOnline: 'Play online',
    playOnlineHint: 'With someone far away. No accounts, no server.',
    createRoom: 'Start a room',
    joinRoom: 'Join a room',
    playLocal: 'Play on this device',
    playLocalHint: 'Against AI cats, or pass the phone around.',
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
    leaveConfirm: 'Leave this game? You can resume it from the home screen.',
    round: (n: number, limit: number) => (limit ? `Round ${n} of ${limit}` : `Round ${n}`),
    debt: (amount: number) => `You owe ${$(amount)}. Sell beds or mortgage cats to raise cash.`,
    payDebt: 'Pay',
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
    toyRent1: 'One toy owned: 4 × dice roll',
    toyRent2: 'Both toys owned: 10 × dice roll',
    build: (cost: number) => `Add bed (${$(cost)})`,
    sell: (refund: number) => `Sell bed (+${$(refund)})`,
    mortgage: (n: number) => `Mortgage (+${$(n)})`,
    unmortgage: (n: number) => `Unmortgage (${$(n)})`,
    whyCantBuild: 'Own the whole set (none mortgaged) and build evenly to add beds.',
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
    accept: 'Accept',
    decline: 'Decline',
    pending: (name: string) => `Waiting for ${name} to answer…`,
    withdraw: 'Withdraw offer',
    empty: 'Pick at least one thing to trade.',
    noBuildings: 'Cats with beds can\'t be traded. Sell the beds first.',
    theyGive: 'They give',
    theyGet: 'They get',
    skipCard: 'Skip card',
  },
  log: {
    start: 'The game begins. Good luck, kitties!',
    rolled: (name: string, a: number, b: number) => `${name} rolled ${a} + ${b}${a === b ? ' (doubles!)' : ''}.`,
    passStart: (name: string, n: number) => `${name} zoomed past Zoomies! and got ${$(n)}.`,
    landed: (name: string, space: string) => `${name} landed on ${space}.`,
    bought: (name: string, space: string, price: number) => `${name} adopted ${space} for ${$(price)}.`,
    declined: (name: string, space: string) => `${name} passed on ${space}. Off to auction!`,
    skipped: (name: string, space: string) => `${name} left ${space} for someone else.`,
    auctionWon: (name: string, space: string, price: number) => `${name} won ${space} at auction for ${$(price)}.`,
    auctionNone: (space: string) => `Nobody bid on ${space}.`,
    paidRent: (name: string, owner: string, amount: number, space: string) => `${name} paid ${owner} ${$(amount)} to visit ${space}.`,
    paidTax: (name: string, amount: number, space: string) => `${name} paid ${$(amount)} for ${space}.`,
    potWon: (name: string, amount: number) => `${name} rolled around in the Catnip Patch and collected ${$(amount)}!`,
    potEmpty: (name: string) => `${name} sniffed the Catnip Patch. It's empty.`,
    toTub: (name: string) => `${name} fell in the tub! Splash!`,
    tripleDoubles: (name: string) => `${name} rolled doubles three times and got too excited. Into the tub!`,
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
    outCard: (name: string) => `${name} kept a skip card for later.`,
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
      { h: 'Cash trouble', p: 'If you owe more than you have, sell beds or mortgage cats. If you still can\'t pay, you\'re out.' },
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
  },
  misc: {
    aiBadge: (d: string) => `AI · ${d}`,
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
