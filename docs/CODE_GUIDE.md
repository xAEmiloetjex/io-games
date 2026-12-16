# Code guide

This guide is a map of the project’s source files and the jobs their main
functions perform. It focuses on the code that runs the current site; older
experiments and backup files are called out separately.

## Start here

| If you want to change… | Start in… |
| --- | --- |
| Server address, port, arenas, bot counts, player limits, admin password | `config.toml` |
| Config defaults, validation, or how TOML settings are interpreted | `config.ts` |
| HTTP routes, WebSocket messages, chat/admin commands, or the game tick | `main.ts` |
| Agar rules, movement, eating, splitting, viruses, or bots | `game/state.ts` |
| Slither rules, steering, food, collisions, or bots | `game/slither.ts` |
| Diep rules, tanks, bullets, shapes, progression, or bots | `game/diepio.ts` |
| What the player sees or browser controls | `client/game.ts`, `client/slither.ts`, or `client/diepio.ts` |
| Page structure or visual styling | `public/*.html` and `public/*.scss` |

This guide intentionally excludes `lib/`; its documentation is maintained
separately.

**Edit the TypeScript client sources, not the generated bundles.** Run
`deno task build` after changing a client; it regenerates
`public/bundle.js`, `public/slither.bundle.js`, and `public/diepio.bundle.js`.
`main.ts` imports those generated files as text and serves them.

## How a game update travels

1. `main.ts` creates a world for every configured arena and starts a shared
   20-ticks-per-second timer.
2. The timer sends each world a `children::tick` event. A world updates its
   simulation and creates a snapshot.
3. The snapshot is sent to connected clients in that arena over its WebSocket.
4. The client smooths/interpolates the snapshot and draws it on a canvas.

The server is authoritative: clients send input; they do not decide collisions,
score, or whether a player is alive.

## Server and configuration

### `main.ts` — server entry point

- **`handler(req)`** handles normal HTTP requests and WebSocket upgrades.
- **Routes** serve the selector, each game page, CSS/JS assets, and JSON APIs.
  Add or change URLs in the route declarations near the bottom of the file.
- **`attachSocket`**, **`attachSlitherSocket`**, **`attachDiepioSocket`** set up
  the Agar, Slither, and Diep WebSocket connections respectively. Each parses
  incoming message types such as `join`, `input`, `chat`, `command`, and
  `respawn`, then calls the relevant world method.
- **`wireLobby`**, **`wireSlitherWorld`**, **`wireDiepioWorld`** forward world
  snapshots to that world’s connected clients and turn join/leave/death events
  into log entries and lobby chat.
- **`handleAdminCommand`**, **`handleSlitherCommand`**, **`handleDiepioCommand`**
  implement `/spectate`, `/help`, `/admin logout`, and the protected
  `/mass set` command.
- **`matchPlayerNames`** resolves names for commands. Exact spelling wins;
  otherwise spaces and underscores are treated as equivalent.
- **`createChatMessage`** and the Slither/Diep equivalents sanitize, limit, and
  rate-limit player chat. `broadcastChat` and game-specific equivalents send
  chat to one arena.
- **`verifyAdminProof`** validates the one-time HMAC proof. The password itself
  is not sent over the WebSocket.
- **`findRoute`** locates a declared GET route. WebSocket paths are handled
  explicitly in `handler`.
- **`pruneUniqueStore`** removes accumulated generated IDs.
- The timer calls each world at 50 ms intervals. Change it only if you intend
  to change the simulation tick rate.

WebSocket endpoints:

- Agar: `/agario/ws?lobby=<name>`
- Slither: `/slitherio/ws?arena=<name>`
- Diep: `/diepio/ws?arena=<name>`

JSON endpoints include `/agario/api/health`, `/agario/api/stats`,
`/agario/api/lobbies`, `/slitherio/api/arenas`, and `/diepio/api/arenas`.

### `config.ts` and `config.toml`

`config.toml` is the settings file you normally edit. `config.ts` parses it,
applies fallbacks and bounds, builds the typed `config` object, and exports
`isDebugLogging`.

- Agar arena settings: `bots_per_lobby`, `max_players_per_lobby`, and
  `death_mass_drop_percent`.
- Slither/Diep arena settings: `bots` and `max_players`.
- `[server]` sets host, port, and default Agar lobby. `HOST` and `PORT`
  environment variables override host and port.
- `[admin].password` enables the shared admin controls. **The checked-in
  `config.toml` currently uses `admin`; change it to a strong private value
  before exposing the server to other people.**
- `[logging].level = "debug"` enables high-frequency debug event logging.

Each arena is independent. A full arena evicts a bot to admit a human when it
can; bot respawning waits for an available slot.

## Game simulations

### `game/state.ts` — Agar

`GameWorld` owns players, cells, food, viruses, and pellets. `update(now, dt)`
runs one simulation step; `snapshot()` creates the network state and
leaderboard; `stats()` supplies API counts.

Main public operations:

- **`join` / `leave` / `respawn`** add, remove, or bring a player back.
- **`setTarget` / `setDirection`** update mouse-target or direction input.
- **`action`** dispatches `split` or `eject`.
- **`setPlayerMass`** changes a living player’s total mass while preserving
  cell proportions.
- **`makeRoomForHuman`** evicts the highest-mass bot when full.

Simulation helpers:

- **`think`** steers bots toward food, prey, or away from larger threats.
- **`move`**, **`moveFoods`**, and **`moveAndEatPellets`** update positions and
  impulses.
- **`eatFood`**, **`eatViruses`**, **`eatPlayers`**, and **`merge`** implement
  the corresponding game interactions.
- **`split`**, **`eject`**, **`popCell`**, and **`dropMass`** implement cell
  actions and death/leave food drops.
- **`makeFood`**, **`makeVirus`**, and **`createPlayer`** create world objects.
- **`Cell`** stores x/y/mass/velocity in a `Vec`; `radius` and `view()` derive
  render data.
- **`Player`** manages a player’s cells and exposes `mass`, `largest`,
  `center`, `respawn()`, and `view()`.
- **`fire` / `unwrap`** are helpers used to send and read world event payloads.

World constants near the top (`WORLD`, `FOOD_COUNT`, `START_MASS`,
`SPLIT_MASS`, etc.) are common balance knobs.

### `game/slither.ts` — Slither

`SlitherWorld` manages snakes, food, player capacity, ticks, and snapshots.
`update()` moves living snakes, replenishes food, and checks collisions;
`snapshot()` builds the client state and leaderboard; `stats()` reports counts.

- **`join` / `leave` / `respawn`** manage players.
- **`setInput`** stores the cursor target and boost state;
  **`setSpectating`** disables boost while spectating.
- **`setPlayerMass`** changes score and adjusts body length.
- **`movePlayer`** turns and moves the head, handles boost shedding, spaces
  body segments, and checks world boundaries.
- **`thinkBot`** targets nearby snakes for occasional interceptions, otherwise
  the nearest food.
- **`eatFood`**, **`checkCollisions`**, and **`kill`** handle growth, snake
  collisions, and dropped food.
- **`makeFood`**, **`createPlayer`**, **`respawnPlayer`**, and **`fire`** are
  construction/event helpers.
- **`SlitherPlayer.bodyWidth`** calculates score-based width with diminishing
  returns.

The world size, food target, steering constants, boost drain, and collision
thresholds are defined near the top or inside these helpers.

### `game/diepio.ts` — Diep

`DiepWorld` manages tanks, shapes, bullets, capacity, ticks, and snapshots.
`update()` advances player and bullet simulation; `snapshot()` creates the
client state and leaderboard; `stats()` supplies counts.

- **`join` / `leave` / `respawn`** manage tanks.
- **`setInput`** stores movement, aim, and firing state;
  **`setSpectating`** disables player control and shooting.
- **`setPlayerMass`** is the admin score setter and recalculates level.
- **`createShape` / `removeShape`** maintain destructible arena targets.
- **`shoot` / `moveBullets`** create bullets, move them, apply damage, and award
  score.
- **`thinkBot`** attacks nearby tanks or farms nearby shapes.
- **`movePlayers`** applies movement, reload, shooting, bot respawn, and
  spectating rules.
- **`kill`** marks a tank dead and emits the death event.
- **`createPlayer`**, **`respawnPlayer`**, **`evictHighestScoreBot`**, and
  **`fire`** support player lifecycle, capacity, and events.
- **`DiepPlayer.radius`** derives tank size from level.

`DIEP_WORLD`, `MAX_SHAPES`, `MAX_BULLETS`, shape stats, movement speed, bullet
damage/speed, and score-per-level are useful balancing locations.

## Browser code and pages

Each game client connects to its corresponding WebSocket, sends input, receives
snapshots, draws a canvas, and manages the start screen, chat, arena selector,
admin panel, and spectator controls.

### Client entry points

- **`client/game.ts`** — Agar client. `connect` and `join` start a session;
  `applyState` accepts server snapshots; `advanceSmoothing` interpolates
  positions; `targetCamera`, `render`, and `draw*` functions handle camera and
  canvas drawing. `loadLobbies` fills the lobby selector; `setTheme` toggles
  light/dark mode; `cycleSpectate` changes the spectator target. The remaining
  helpers handle DOM lookup, chat, local/network events, admin proof, and
  stable render-state storage.
- **`client/slither.ts`** — Slither client. `connect` starts a session;
  `applyState` and `smoothSnake` manage incoming/interpolated snake state;
  `render`, `drawSnake`, and `drawGrid` draw the arena; `loadArenas` fills the
  arena selector; `cycleSpectate` changes targets. Food glow setup/drawing,
  chat, and admin helpers are also here.
- **`client/diepio.ts`** — Diep client. `connect` starts a session;
  `applyState` updates interpolated tank/shape/bullet state; `render`,
  `drawTank`, `drawShape`, and `drawGrid` draw the arena; `loadArenas` fills the
  arena selector; `cycleSpectate` changes targets. Chat and admin helpers are
  also here.

In all three clients, `adminProof` computes the browser side of the challenge
response. `send` sends WebSocket data; `emitLocal` and `emitNet` route events
through the client event system. Search for DOM element IDs near the top of a
client when changing UI behavior; the matching element markup is in its
`public/*.html` page.

### `public/`

- `home.html` — game selector at `/`.
- `index.html`, `slither.html`, `diepio.html` — game UI markup.
- `style.scss`, `slither.scss`, `diepio.scss` — editable game stylesheets.
- The corresponding `.css` files are generated from SCSS during `deno task build`
  and served at the current `/style.css` URLs.
- `bundle.js`, `slither.bundle.js`, `diepio.bundle.js` — generated client
  bundles; rebuild rather than editing by hand.

`client/import_map.json` maps dependencies for browser bundling.
`client/shims/util.ts` provides the small browser-compatible `format()` used by
the logger’s `node:util` import.

## Build, run, and tests

Commands are defined in `deno.json`:

- `deno task build` bundles all three clients.
- `deno task build:css` compiles the three SCSS sources to their served CSS files.
- `deno task start` builds, then starts the server.
- `deno task dev` builds and starts the server in watch mode.
- `deno task test` builds and runs `main_test.ts` and `game/state_test.ts`.

`main_test.ts` covers HTTP routes/assets, commands/chat, arena APIs, and
cross-game behavior. `game/state_test.ts` covers Agar storage, events, movement,
actions, mass drops, and arena capacity. Add or update tests when changing
simulation rules or message handling.

## Safe editing checklist

1. Make gameplay changes in `game/*.ts`; make presentation/input changes in
   `client/*.ts`.
2. If you change a WebSocket message’s name or fields, update both its server
   handler in `main.ts` and the matching client.
3. If you change snapshot fields, update the game’s view/state types, server
   `snapshot()`, and client state handling/rendering.
4. Update tests for behavior changes; run `deno task test`.
5. After client edits, run `deno task build` so the served bundles are current.
