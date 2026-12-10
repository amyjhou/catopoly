# Catopoly 🐾

A cozy cat-themed property trading board game for two to four players. Play online peer-to-peer with someone far away (no accounts, no server), or on one device against AI cats. Installable as a PWA and hosted on GitHub Pages.

## Play

- **Online:** one person taps **Play online → Start a room** and sends the link or 5-letter code. The other taps the link (or **Join a room** and types the code). If a network blocks the room code, use **Use invite codes instead** and swap the two codes by text message.
- **On this device:** play against AI cats (Easy, Normal or Hard), or add more people and pass the phone around.
- Games save automatically. Close the app and tap **Resume game** to continue; the guest rejoins the same room.

## Rules in a nutshell

Monopoly-style, with cat twists: adopt cat breeds in color sets, add cat beds and cat castles, land in **Bath Time** instead of jail, and collect the **Catnip Patch** pot in the middle (all taxes, tub fees and card payments go there). Optional quick start deals a few cats to everyone, and an optional round limit ends the game with the richest player winning.

## Develop

Uses [Bun](https://bun.sh), Vite, React and TypeScript.

```sh
bun install
bun run dev        # local dev server
bun run test       # rules engine + AI simulation tests
bun run build      # production build in dist/
```

**Every string and tunable number lives in [`src/config.ts`](src/config.ts)**: board spaces, prices, rents, card text, AI difficulty settings, UI wording, timings and audio settings.

Code map:

- `src/engine/` – pure rules engine (`game.ts`) and AI players (`ai.ts`). The host is authoritative; guests send actions and receive state.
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
