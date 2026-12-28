# Catopoly 🐾

A cozy cat-themed property trading board game for two to eight players. Play online peer-to-peer with someone far away (no accounts, no server), or on one device against AI cats. Installable as a PWA and hosted on GitHub Pages.

## Play

- **Online:** one person taps **Play online → Start a room** and sends the link or 5-letter code. The other taps the link (or **Join a room** and types the code). If a network blocks the room code, use **Use invite codes instead** and swap the two codes by text message.
- **On this device:** play against AI cats (Easy, Normal or Hard, or **Tune** one to set its Elo rating and how cautious it is, how fast it builds, how often it trades and how high it bids), or add more people and pass the phone around. Up to eight players: everyone picks their own cat, AI cats can be renamed and given any cat, and the arrows on each row set the turn order (choose **Who goes first: Top of the list** to start at the top).
- **Blanket Hogs:** a two-player cat card game, from the home screen. See below.
- Games save automatically. Close the app and tap **Resume game** to continue; the guest rejoins the same room.

## Rules in a nutshell

Monopoly-style, with cat twists: adopt cat breeds in color sets, add cat beds and cat castles, land in **Bath Time** instead of jail, and collect the **Catnip Patch** pot in the middle (all taxes, tub fees and card payments go there). Optional quick start deals a few cats to everyone, and an optional round limit ends the game with the richest player winning.

Game options on the setup screen:

- **Board:** *Cozy Corner* is the classic 40-space board. *Big Cat Mansion* is a 56-space board with Pocket Cats and Rare Royals, two Cat Flaps that carry you across the house, Purrthday Parties, Treat Jars, Dinner Time, a Yarn Ball that rolls you onward, and bigger decks.
- **Treat Scramble** (on by default): when a cat is short of treats, it sells beds and mortgages cats by itself, least useful first, instead of stopping at the debt screen.
- **Fairer play** (all off by default): *Fair Fur visit fees* evens out what each color set earns for its price, blues included; *Soft Paws* makes visit fees grow with how much of a set the owner holds; *Kibble Dividends* pays owners a little per cat and bed each time they pass Zoomies!.

## Blanket Hogs, the card game

Two players, one blanket. Pick two of five card families to make a 24-card deck with 2 boss cards, play cats, set face-down traps, attack, and pull the blanket 10 steps to your side. After 9 rounds, whoever has more of it wins. Play online with a room link, or against the computer at three levels. A skippable tutorial teaches the rules, and all 40 cards are free to browse: there is no collecting or trading.

Online, the player who opens the room runs the rules, so the other player's device only ever receives the cards that player may see.

## Develop

Uses [Bun](https://bun.sh), Vite, React and TypeScript.

```sh
bun install
bun run dev        # local dev server
bun run test       # rules engine + AI simulation tests
bun run build      # production build in dist/
bun scripts/balance.ts --games 1000     # regenerate the Fair Fur visit fees
bun scripts/elo.ts --games 200 --rounds 150   # re-measure the AI Elo scale (copy into AI.eloTable)
bun scripts/houserules.ts --games 150   # compare game length with each option
```

**Every string and tunable number lives in [`src/config.ts`](src/config.ts)**: board spaces, prices, rents, card text, AI strength and Elo settings, UI wording, timings and audio settings.

Code map:

- `src/engine/` – pure rules engine (`game.ts`), board variants and options (`board.ts`) and AI players (`ai.ts`). The host is authoritative; guests send actions and receive state.
- `src/hogs/` – the card game: rules (`engine.ts`), computer opponent (`ai.ts`), tutorial script and session store. Its screens are in `src/ui/hogs/`, its cards in `src/config.ts` (`HOG_CARDS`) and its art in `public/cards/`.
- `src/net/` – peer-to-peer transport (Trystero room codes over public Nostr relays, plus a copy-paste WebRTC fallback) and the session store.
- `src/audio/` – synthesized sound effects and a generative lo-fi music loop, plus an optional playlist.
- `src/ui/` – React screens.

### Adding music files

The game ships five CC0 tracks from HoliznaCC0's *Winter Lofi* album in `public/music/` (see `CREDITS.txt` there). To add or swap tracks, drop `.mp3` files into `public/music/` and list them in `AUDIO.tracks` in `src/config.ts` (with title, artist, license and source URL so they appear on the Credits screen). With no tracks listed, a built-in generated lo-fi loop plays instead.

## Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`. Enable it once under **Settings → Pages → Source: GitHub Actions**.

## Credits

- Cat and icon art: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft, MIT (license in `public/icons/`).
- Fonts: Fredoka and Nunito, SIL Open Font License 1.1.
- Networking: [Trystero](https://github.com/dmotz/trystero), MIT.
- Music: [Winter Lofi](https://freemusicarchive.org/music/holiznacc0/winter-lofi) by HoliznaCC0, CC0 1.0.
- Sound effects are generated in code for this game.

Inspired by classic cat-themed property trading games; all names, card text and code here are original.
