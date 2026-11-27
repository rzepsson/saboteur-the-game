# Saboteur

_[Polski](README.pl.md)_

The card game Saboteur, playable in the browser. 3-10 players, one room code, no accounts. Dwarves lay tunnel cards toward the gold, and a couple of them secretly don't want it found. Short a few friends? Seat bots that play by the same rules.

**Play it:** [saboteur.maciej-rzepka-projekty.workers.dev](https://saboteur.maciej-rzepka-projekty.workers.dev)

**Stack:** React 19 · Convex · react-three-fiber with Blockbench models · Vite+ · Tailwind v4 · Framer Motion · Paraglide (en/pl) · Cloudflare Workers

## Screenshots

Mid-round, with a tunnel card picked up and every cell it fits lit on the board. The mine has to reach one of the three goal cards on the right, and only one of them is the gold.

![The board](docs/screenshots/board.png)

The lobby is a campfire: every player who joins sits down as a dwarf. The host sets the player cap, the rounds and the turn timer, and can seat bots.

![Lobby](docs/screenshots/lobby.png)

End of a round, when the roles flip face up and the gold is shared out.

![Round end](docs/screenshots/round-end.png)

<details>
<summary>Phone layout and home screen</summary>

<img src="docs/screenshots/mobile.png" alt="The game on a phone" width="320">

![Home](docs/screenshots/home.png)

</details>

All of these come from `npm run shots`, which plays a real round in a browser against three bots.

## Running it

```bash
vp install
npx convex dev    # first run creates a deployment and writes .env.local
vp dev
```

No keys, no seed data, no sign-up. Create a room, add bots or open a second tab and join with the code.

## What's in it

- **3D board** - the board, the cards, the dwarves and the campfire are Blockbench models rendered with react-three-fiber. Placement highlights, the camera and the HUD are built for both desktop and phones.
- **Rooms** - a six-character code and a random session id in localStorage are the whole identity system. The host can kick people, pass the crown on and seat bots; if the host leaves, someone else gets it automatically.
- **Placement rules** - a BFS from the start card decides what's reachable. A new card has to line up on every shared edge _and_ touch the passable network, so you can't grow a tunnel off a dead end. Dead-end cards are the fun case: they have openings but a blocked centre, so they look connected and aren't.
- **Hidden information** - the public game state, your hand and your role are separate queries, so the client is never sent anything it shouldn't have. Roles unlock when the round ends, gold totals when the game does. Role cards follow the rulebook: one more than there are players, with the spare set aside unseen.
- **Bots** - they run on the server, so a bot's turn needs no open browser. They measure the distance from the open end of the tunnel to the goals they still believe in: miners shorten it, clear dead ends out of the way and use maps; saboteurs block the open ends and cut the tunnel near the goal. They read the move log to decide whose tools to break or mend. A test plays 200 all-bot rounds for every table size and keeps the miners' win rate realistic.
- **Leaving mid-game** - a bot takes over the seat, the hand and the gold. Come back to the game page and the seat is yours again.
- **Move log** - every move is stored on the server, so the log survives a reload.
- **Turn timer** - every turn schedules a timeout carrying a serial number. Move in time and the serial changes, so the timeout wakes up, sees it's stale and does nothing.
- **Sound** - every effect is synthesized with Web Audio, so there are no audio files at all. M mutes.
- **Housekeeping** - clients heartbeat every 10 s and a cron sweeps anyone quiet for 45. A room with no people left deletes itself, its games and its cards. Creating and joining rooms is rate-limited, and server errors reach the client as error codes it can translate.
- **Two languages** - en/pl through Paraglide, which compiles each message into a function, so unused translations get tree-shaken instead of shipped.

## Tests

```bash
vp test
```

Board geometry and placement rules, card data and role dealing, the bot's decisions, and the all-bot simulation.

## Deploying

The frontend is a static Vite build served by Cloudflare Workers (`wrangler.jsonc`, with a single-page-app fallback); the backend is a Convex production deployment.

```bash
npx wrangler login     # once
npm run deploy         # convex deploy, build against it, wrangler deploy
```

`npm run deploy` deploys the Convex functions first and builds the site with the production Convex URL. In CI, set `CONVEX_DEPLOY_KEY` (a production deploy key from the Convex dashboard) and a Cloudflare API token instead of logging in.

## License and credits

Unofficial, non-commercial fan project, not affiliated with AMIGO Spiele. Saboteur is a card game by Frederic Moyersoen, published by AMIGO; this repository reimplements its rules and uses none of the original art. The code and the art made for this project are under the [MIT License](LICENSE). Asset sources are listed in [CREDITS.md](CREDITS.md).
