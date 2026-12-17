# Arcade Games (Deno)

Three multiplayer browser games built with Deno's HTTP/WebSocket APIs: Agar.io,
Slither.io, and a Diep.io-style tank arena.

For a source-code map and a guide to what the main functions do, see
[`docs/CODE_GUIDE.md`](./docs/CODE_GUIDE.md).

## Run

```sh
deno task build      # bundle both browser clients
deno task start      # build, then serve at http://localhost:8000
deno task dev        # build, then watch mode
deno task test       # build and run 40 tests
```

The home page at `/` selects a game:

- Agar.io: `/agario` (admin tools at `/agario/admin`)
- Slither.io: `/slitherio` (admin tools at `/slitherio/admin`)
- Diep.io: `/diepio` (admin tools at `/diepio/admin`)

Settings live in [`config.toml`](./config.toml):

```toml
[bots]
starting_size_divisor = 8

[server]
host = "0.0.0.0"
port = 8000
default_lobby = "arena"

[admin]
password = "" # set a strong shared password for all game admin pages

[agario]
enabled = true # true, false, or "dynamic"
default_arena = "arena"
max_admin_mass = 1000000
[[agario.arenas]]
name = "arena"
bots_per_lobby = 90
max_players_per_lobby = 100
death_mass_drop_percent = 40
[[agario.arenas]]
name = "casual"
bots_per_lobby = 4
max_players_per_lobby = 12
death_mass_drop_percent = 60
[[agario.arenas]]
name = "duel"
bots_per_lobby = 1
max_players_per_lobby = 2

[slitherio]
enabled = true # true, false, or "dynamic"
default_arena = "classic"
max_admin_score = 1000
[[slitherio.arenas]]
name = "classic"
bots = 8
max_players = 50
[[slitherio.arenas]]
name = "crowded"
bots = 18
max_players = 80

[diepio]
enabled = true # true, false, or "dynamic"
default_arena = "classic"
max_admin_score = 1000000
[[diepio.arenas]]
name = "classic"
bots = 6
max_players = 50
[[diepio.arenas]]
name = "skirmish"
bots = 12
max_players = 80

[logging]
level = "info"   # debug, info, warn, error, or silent (warnings/errors only)
```

Each `[[agario.arenas]]`, `[[slitherio.arenas]]`, and `[[diepio.arenas]]`
entry creates an independent arena with configurable bots/player caps. Agar
arenas also configure death-drop percentage. `HOST` / `PORT` override server
settings. Each game page has an arena selector; live arena lists are available
at `/agario/api/lobbies`, `/slitherio/api/arenas`, and `/diepio/api/arenas`.
Set a game's `enabled` option to `false` to skip creating and ticking its
arenas, hide it from the home page, and disable its routes. Use `"dynamic"` to
keep the game available but create its configured bots when someone loads its
game page and keep them while a human remains connected to the selected arena.
The bots are removed when the last connection closes and return when someone
loads the game again. All games are enabled by default.
Configured bot counts are arena bot caps and keep arenas active with few human
players. Player caps count humans and bots together; when a full arena receives
a human join, it evicts the highest-score bot first. Bots respawn when slots
become available.
New bots get a random starting size/score from the normal minimum up to the
game's configured `max_admin_mass` or `max_admin_score` divided by
`[bots].starting_size_divisor` (default `8`). Respawning resets them to the
normal minimum. The admin limits also cap the `/mass set` command.

Open the page in two browser tabs to see multiplayer state syncing over
`/agario/ws?lobby=<name>`, `/slitherio/ws?arena=<name>`, or
`/diepio/ws?arena=<name>`.

## Admin mode

Set a long, unique password in `[admin].password` and restart the server. Admin
tools are available on `/agario/admin`, `/slitherio/admin`, and `/diepio/admin`.
Admin pages keep the normal start screen: choose a name/arena and click **Play**
or **Spectate random**. Once connected, enter the password in the chat panel and
click **Unlock**, then run commands in chat:

```text
/mass set PlayerName 500
/admin logout
```

On Agar, mass sets a player's total mass while preserving their cell
proportions. On Slither, it sets the snake's score and body length. On Diep, it
sets the tank's score and level. Player names must match a living player uniquely
in that arena; use underscores for spaces (for example, `/mass set Player_Name 500`).
Exact names with literal underscores still match first. All games have lobby chat with join, leave, and death system
messages, plus public `/spectate <name>` and `/spectate @r` commands with
previous/next/exit controls.
The password is verified by a one-time HMAC challenge rather than sent over the
WebSocket. Plain HTTP remains supported with no HTTPS redirect. Use a strong
password, especially on untrusted networks. Empty password disables admin mode;
five failed attempts close that WebSocket connection.

## Physics and feel

- **Blob physics** — cells are drawn as soft bodies: they squash and stretch
  along their direction of travel using a damped spring, and jiggle when they
  eat. The spring runs on the client at 60 FPS, driven by the server's 20 Hz
  state stream.
- **Smooth movement** — positions/masses are interpolated toward each server
  snapshot with a time-constant-based lerp every animation frame, so the 20 Hz
  ticks don't look choppy. Dropped food is smoothed the same way.
- **Mass drops** — when a cell dies, `death_mass_drop_percent` (default 40%) of
  the player's total mass is scattered as food; leaving scatters 100%. Each
  chunk is flung at a random angle with a random velocity and drifts outward
  before settling. The dropped food is edible and reports its `value` to the
  client.
- **Dark mode** — a client-only HUD toggle; no server setting involved. The
  "Dark mode" button switches the theme and remembers the choice in
  `localStorage` (light is the default).
- **Diep tanks** — WASD movement, mouse aiming, and click/Space shooting against
  destructible squares, triangles, pentagons, bots, and other players.
- **Slither growth** — snake width grows with score with diminishing returns;
  wider snakes turn more
  slowly and the camera zooms out to keep more of their body visible.

## How the provided libraries are used

- `lib/std/vector/index.ts` — player storage:
  - `GameWorld.players` is a `Vec<Player>` with stable slots for add/remove.
  - Each `Player.cells` is a `Vec<Cell>`.
  - Each `Cell.data` is a `Vec<number>` holding `x, y, mass, vx, vy` (with a
    custom space map so `.map()` exposes named fields).
- `lib/std/ddrm/Events_3.ts` — event flow:
  - `GameWorld.emitter` is the root; `GameWorld.room` is its child.
  - The server ticks with `emitter.emit("children::tick", ...)`, which bubbles
    **down** to the room as `parent::tick`.
  - The room updates the world and emits `state:ready`, which bubbles **up** to
    the root as `child::state:ready`; the root broadcasts it to sockets.
  - Join/leave/death/split events use the same parent-child chain.
  - Every listener logs through `lib/std/ddrm/logger.ts`; `info` covers joins,
    leaves and deaths, `debug` covers the high-frequency tick/state events.
- `lib/std/ddrm/core/utils/common.ts` — `uniqueStore` holds generated 16-char
  IDs; `main.ts` prunes every 16-char entry once a minute.
- `game/slither.ts`, `game/diepio.ts` — the Slither and Diep worlds store players
  in `Vec`s and use `EventEmitter` parent/child ticks and `Logger`.
- `lib/Router.ts` — the `/`, `/agario/*`, `/slitherio/*`, and `/diepio/*` routes are
  declared with `router()` and served through `Deno.serve`; all games' WebSockets
  share the same port.

**On the Agar client** (`client/game.ts`, bundled to `/agario/bundle.js`):
- `Vec` holds smoothed cell/food render state in stable slots; native `Map`s
  handle the hot id→slot lookups.
- `EventEmitter` provides a parent/child bus: socket messages come from a
  `net` child and bubble to the root as `child::message`, then dispatch to
  logged UI/network listeners.
- `Logger` logs every client event listener (`node:util` is replaced with the
  tiny browser shim in `client/shims/util.ts` during bundling).
- `CookieDriver` persists the theme entirely client-side; `mkRandStr2` and
  `randomCeil` from `common.ts` generate the session tag and default name.

The Slither and Diep clients are `client/slither.ts` and `client/diepio.ts`,
bundled to `/slitherio/bundle.js` and `/diepio/bundle.js`. `deno task build`
uses `deno bundle --platform=browser`; generated bundles are imported as text by
`main.ts`, so no runtime file-read permission is needed. The custom map/set
utilities in `lib` are intentionally not used in hot render loops — native `Map`
is much faster.

Because these libraries contain legacy extensionless/bare imports and loose
types, the Deno tasks use `--sloppy-imports` and `--no-check`, and `deno.json`
maps `quick.db` and Node builtins used by `lib/Router.ts`.

## Layout

- `main.ts` — game selector, per-game arena routes and WebSockets, clients, tick
  loops, and minute `uniqueStore` cleanup.
- `config.ts`, `config.toml` — typed TOML config for host/port and named arenas
  for all games, admin password, and mass-drop percentages.
- `game/state.ts` — world simulation, Vec-backed player/cell data, AI bots, and
  mass-drop physics.
- `game/slither.ts` — Vec-backed snake players, food, movement, collisions,
  bots, and snapshots.
- `game/diepio.ts` — Vec-backed tanks and shapes, bullets, bots, collisions,
  score and level progression.
- `client/game.ts` — TypeScript client source (lib-powered), built via
  `deno task build:agario`; includes frame-rate independent interpolation, soft-body
  blob rendering, and theme switching.
- `client/slither.ts` — canvas Slither client, built via `deno task build:slitherio`.
- `client/diepio.ts` — canvas Diep client, built via `deno task build:diepio`.
- `public/home.html` — selector linking to Agar, Slither, and Diep.
- `client/import_map.json`, `client/shims/util.ts` — browser shim for the
  logger's `node:util` dependency.
- `public/` — selector page, game pages/styles, and generated client bundles.
- `main_test.ts`, `game/state_test.ts` — HTTP, Vec storage, event, and
  client-bundle tests.

## Controls

- **Play** joins as a player; **Spectate random** joins as a spectator without
  spawning a player. Both buttons are next to each other on every game screen.
- Mouse — move
- Space / Split button — split your largest cell (needs mass ≥ 40)
- W / Eject button — eject mass (needs mass ≥ 35)
- Chat: `/spectate Player Name` follows a living player; `/spectate @r` picks
  one at random; `/spectate off` returns the camera and controls to you. If the
  target dies, it follows their respawn for up to 10 seconds, then switches to
  another living player. Spectator controls also provide previous/next/exit.
  Available to everyone in the lobby.
- Leaderboard shows the top 10 cells; after death, press Respawn.

## Slither controls

- Mouse — steer your snake
- Space — boost (boosting sheds a little length)
- Eat food and dropped mass to grow; avoid running your head into snake bodies
- After death, press Respawn

## Diep controls

- WASD / arrow keys — move your tank
- Mouse — aim; click or Space — shoot
- Destroy shapes and enemy tanks to earn score and levels
- After death, press Respawn
- Use **Spectate random** before spawning or `/spectate @r` in chat to watch
  another tank.
