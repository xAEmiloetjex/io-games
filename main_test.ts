import { assertEquals, assertStringIncludes } from "@std/assert";
import {
  createChatMessage,
  diepioWorld,
  handleAdminCommand,
  handleDiepioCommand,
  handler,
  handleSlitherCommand,
  lobbies,
  matchPlayerNames,
  pruneUniqueStore,
  slitherWorld,
} from "./main.ts";
import { config } from "./config.ts";
import { uniqueStore } from "./lib/std/ddrm/core/utils/common.ts";
import { EventEmitter } from "./lib/std/ddrm/Events_3.ts";
import { GameWorld } from "./game/state.ts";
import { SlitherWorld } from "./game/slither.ts";
import { DiepWorld } from "./game/diepio.ts";
import { Logger } from "./lib/std/ddrm/logger.ts";
import { Logger as RouterLogger } from "./lib/shared/logger.ts";
import { configureLogging } from "./logging.ts";

Deno.test("silent logging keeps warnings and errors but suppresses routine output", () => {
  const output: unknown[][] = [];
  const routerOutput: unknown[][] = [];
  const logger = new Logger("test", {
    log: (...args: unknown[]) => output.push(args),
  } as unknown as Console);
  const routerLogger = new RouterLogger("test", {
    log: (...args: unknown[]) => routerOutput.push(args),
  } as unknown as Console);
  try {
    configureLogging("silent");
    logger.debug("debug");
    logger.info("info");
    logger.http("http");
    logger.warn("warning");
    logger.error("error");
    routerLogger.debug("debug");
    routerLogger.info("info");
    routerLogger.warn("warning");
    routerLogger.error("error");
    assertEquals(output.length, 2);
    assertEquals(routerOutput.length, 2);
  } finally {
    configureLogging(config.logging.level);
  }
});

Deno.test("serves a game selector at /", async () => {
  const res = handler(new Request("http://localhost/"));
  assertStringIncludes(res.headers.get("content-type") ?? "", "text/html");
  const body = await res.text();
  assertStringIncludes(body, "Arcade");
  assertStringIncludes(body, "/agario");
  assertStringIncludes(body, "/slitherio");
  assertStringIncludes(body, "/diepio");
  assertStringIncludes(body, "/diepio");
});

Deno.test("/agario/admin serves the Agar game with chat-based admin controls", async () => {
  const res = handler(new Request("http://localhost/agario/admin"));
  assertEquals(res.status, 200);
  assertStringIncludes(res.headers.get("content-type") ?? "", "text/html");
  const body = await res.text();
  assertStringIncludes(body, "id=\"game\"");
  assertStringIncludes(body, "id=\"chat-box\"");
  assertStringIncludes(body, "id=\"chat-hide\"");
  assertStringIncludes(body, "id=\"chat-show\"");
  assertStringIncludes(body, "rel=\"manifest\"");
  assertStringIncludes(body, "id=\"chat-input\"");
  assertStringIncludes(body, "id=\"admin-password\"");
  assertStringIncludes(body, "id=\"spectate-random\"");
  assertStringIncludes(body, "href=\"/agario/style.css\"");
  assertStringIncludes(body, "src=\"/agario/bundle.js\"");
  assertStringIncludes(body, "id=\"admin-status\"");
  assertEquals(res.headers.get("cache-control"), "no-store");
  const normalPage = await handler(new Request("http://localhost/agario")).text();
  assertEquals(body, normalPage);
});

Deno.test("/slitherio/admin serves Slither with the same admin/chat controls", async () => {
  const res = handler(new Request("http://localhost/slitherio/admin"));
  const body = await res.text();
  assertEquals(res.status, 200);
  assertStringIncludes(body, "id=\"chat-box\"");
  assertStringIncludes(body, "id=\"chat-hide\"");
  assertStringIncludes(body, "id=\"chat-show\"");
  assertStringIncludes(body, "rel=\"manifest\"");
  assertStringIncludes(body, "id=\"admin-password\"");
  assertStringIncludes(body, "id=\"start\"");
  assertStringIncludes(body, "id=\"arena\"");
  assertStringIncludes(body, "id=\"play\"");
  assertStringIncludes(body, "id=\"spectate-random\"");
  assertStringIncludes(body, "id=\"spectate-controls\"");
  assertStringIncludes(body, "href=\"/slitherio/style.css\"");
  assertStringIncludes(body, "src=\"/slitherio/bundle.js\"");
  assertEquals(body, await handler(new Request("http://localhost/slitherio")).text());
});

Deno.test("/diepio/admin serves the Diep game with shared admin/chat controls", async () => {
  const res = handler(new Request("http://localhost/diepio/admin"));
  const body = await res.text();
  assertEquals(res.status, 200);
  assertStringIncludes(body, "id=\"chat-box\"");
  assertStringIncludes(body, "id=\"chat-hide\"");
  assertStringIncludes(body, "id=\"chat-show\"");
  assertStringIncludes(body, "rel=\"manifest\"");
  assertStringIncludes(body, "id=\"admin-password\"");
  assertStringIncludes(body, "id=\"arena\"");
  assertStringIncludes(body, "id=\"start\"");
  assertStringIncludes(body, "id=\"play\"");
  assertStringIncludes(body, "id=\"spectate-random\"");
  assertStringIncludes(body, "id=\"spectate-controls\"");
  assertEquals(body, await handler(new Request("http://localhost/diepio")).text());
});

Deno.test("chat messages are sanitized, length-limited, and rate-limited", () => {
  const world = new GameWorld(0);
  const player = world.join("chat-user", "Chatter");
  const client = {
    id: "chat-client",
    lobby: world,
    playerId: player.id,
    lastChatAt: 0,
  } as unknown as Parameters<typeof createChatMessage>[0];

  const message = createChatMessage(client, "hello\nworld", 1_000);
  assertEquals(message?.text, "helloworld");
  assertEquals(message?.name, "Chatter");
  assertEquals(createChatMessage(client, "too fast", 1_500), null);
  const next = createChatMessage(client, "x".repeat(220), 1_700);
  assertEquals((next?.text as string).length, 180);
});

Deno.test("command names accept spaces or underscores but preserve exact-name precedence", () => {
  const players = [{ name: "Alpha Beta" }, { name: "Alpha_Beta" }];
  assertEquals(matchPlayerNames(players, "Alpha_Beta").length, 1);
  assertEquals(matchPlayerNames(players, "Alpha_Beta")[0].name, "Alpha_Beta");
  assertEquals(matchPlayerNames(players, "Alpha Beta")[0].name, "Alpha Beta");

  const onePlayer = [{ name: "Wide Name" }];
  assertEquals(matchPlayerNames(onePlayer, "Wide_Name")[0].name, "Wide Name");
  assertEquals(matchPlayerNames([{ name: "Wide_Name" }], "Wide Name")[0].name, "Wide_Name");
  assertEquals(matchPlayerNames(players, "Alpha__Beta").length, 2);
});

Deno.test("admin commands require authorization and set a named player's mass", () => {
  const world = new GameWorld(0);
  const player = world.join("admin-target", "Test Target");
  const sent: Record<string, unknown>[] = [];
  const client = {
    id: "admin-client",
    lobby: world,
    admin: false,
    socket: {
      readyState: WebSocket.OPEN,
      send(data: string) {
        sent.push(JSON.parse(data));
      },
    },
  } as unknown as Parameters<typeof handleAdminCommand>[0];

  handleAdminCommand(client, "/mass set Test_Target 500");
  assertEquals(player.mass, 20);
  assertEquals(sent.at(-1)?.ok, false);
  handleAdminCommand(client, "/b unauthorized");
  assertEquals(sent.at(-1)?.ok, false);

  client.admin = true;
  handleAdminCommand(client, "/b Server maintenance soon");
  assertEquals(sent.at(-1)?.ok, true);
  assertStringIncludes(String(sent.at(-1)?.message), "Broadcast sent");
  handleAdminCommand(client, "/mass set Test_Target 500");
  assertEquals(Math.round(player.mass), 500);
  assertEquals(sent.at(-1)?.ok, true);
  assertStringIncludes(String(sent.at(-1)?.message), "500");
  handleAdminCommand(client, "/kill Test_Target");
  assertEquals(player.alive, false);
  assertEquals(sent.at(-1)?.ok, true);
  assertStringIncludes(String(sent.at(-1)?.message), "Test Target");
});

Deno.test("spectate is a public command and resolves names with spaces", () => {
  const world = new GameWorld(0);
  world.join("spectate-target", "Test Target");
  world.join("spectate-other", "Other Player");
  const sent: Record<string, unknown>[] = [];
  const client = {
    id: "spectate-client",
    lobby: world,
    admin: false,
    playerId: "spectate-target",
    spectating: false,
    socket: {
      readyState: WebSocket.OPEN,
      send(data: string) {
        sent.push(JSON.parse(data));
      },
    },
  } as unknown as Parameters<typeof handleAdminCommand>[0];

  handleAdminCommand(client, "/spec Test_Target");
  assertEquals(sent.at(-1)?.ok, true);
  assertEquals((sent.at(-1)?.spectate as { id: string }).id, "spectate-target");
  assertEquals((sent.at(-1)?.spectate as { name: string }).name, "Test Target");
  assertEquals(client.spectating, true);
  assertEquals(world.getPlayer(client.playerId)?.dirX, 0);
  assertEquals(world.getPlayer(client.playerId)?.dirY, 0);
  assertStringIncludes(String(sent.at(-1)?.message), "Now spectating");

  handleAdminCommand(client, "/spec @r");
  assertEquals((sent.at(-1)?.spectate as { id: string }).id, "spectate-other");

  handleAdminCommand(client, "/spec off");
  assertEquals(client.spectating, false);
  assertEquals(sent.at(-1)?.spectate, null);
});

Deno.test("serves the client assets", async () => {
  for (const [path, type] of [
    ["/pwa.js", "text/javascript"],
    ["/sw.js", "text/javascript"],
    ["/manifest.webmanifest", "application/manifest+json"],
    ["/agario/bundle.js", "text/javascript"],
    ["/agario/style.css", "text/css"],
    ["/slitherio/bundle.js", "text/javascript"],
    ["/slitherio/style.css", "text/css"],
    ["/diepio/bundle.js", "text/javascript"],
    ["/diepio/style.css", "text/css"],
  ] as const) {
    const res = handler(new Request(`http://localhost${path}`));
    assertStringIncludes(res.headers.get("content-type") ?? "", type);
    assertEquals((await res.text()).length > 100, true);
  }
});

Deno.test("PWA manifest and app icons are served with installable metadata", async () => {
  const manifestResponse = handler(new Request("http://localhost/manifest.webmanifest"));
  const manifest = await manifestResponse.json() as {
    name: string;
    start_url: string;
    display: string;
    icons: { src: string; sizes: string }[];
  };
  assertEquals(manifest.name, "Amberkitty Arcade");
  assertEquals(manifest.start_url, "/");
  assertEquals(manifest.display, "standalone");
  assertEquals(manifest.icons.map((icon) => icon.sizes), ["192x192", "512x512"]);

  const iconResponse = handler(new Request("http://localhost/icons/icon-192.png"));
  assertEquals(iconResponse.headers.get("content-type"), "image/png");
  const iconBytes = new Uint8Array(await iconResponse.arrayBuffer());
  assertEquals(Array.from(iconBytes.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
});

Deno.test("client bundle reuses lib utilities", async () => {
  const res = handler(new Request("http://localhost/agario/bundle.js"));
  const js = await res.text();
  assertEquals(res.headers.get("cache-control"), "no-store");
  assertStringIncludes(js, "child::message"); // ddrm event bus bubbling
  assertStringIncludes(js, "Agar/Client"); // ddrm logger
  assertStringIncludes(js, "KVSTORE."); // KVStore CookieDriver
  assertStringIncludes(js, "adminAuth"); // challenge-response from the game page
  assertStringIncludes(js, "/spectate"); // local spectator chat command
});

Deno.test("Slither bundle handles its own state event type", async () => {
  const res = handler(new Request("http://localhost/slitherio/bundle.js"));
  const js = await res.text();
  assertEquals(res.status, 200);
  assertStringIncludes(js, "net:slitherState");
  assertStringIncludes(js, "adminAuth");
  assertStringIncludes(js, "gl_FragColor");
  assertStringIncludes(js, "targetWidth");
});

Deno.test("Diep bundle listens for Diep snapshots and shares client utilities", async () => {
  const res = handler(new Request("http://localhost/diepio/bundle.js"));
  const js = await res.text();
  assertEquals(res.status, 200);
  assertStringIncludes(js, "net:diepState");
  assertStringIncludes(js, "adminAuth");
  assertStringIncludes(js, "shoot: shooting");
});

Deno.test("Slither world moves a Vec-backed player and snapshots game state", () => {
  const world = new SlitherWorld(0, 4);
  const player = world.join("worm-test", "Test Worm");
  assertEquals(player !== null, true);
  const before = world.snapshot();
  const headBefore = before.players[0].segments[0];
  world.setInput(player!.id, headBefore.x + 500, headBefore.y, true);
  for (let i = 0; i < 10; i++) world.update(Date.now() + i * 50, 0.05);
  const after = world.snapshot();
  const headAfter = after.players.find((p) => p.id === player!.id)!.segments[0];
  assertEquals(after.type, "slitherState");
  assertEquals(after.tick, 10);
  assertEquals(after.players[0].segments.length >= 13, true);
  assertEquals(Math.hypot(headAfter.x - headBefore.x, headAfter.y - headBefore.y) > 10, true);
});

Deno.test("larger Slither snakes turn more slowly", () => {
  const smallWorld = new SlitherWorld(0, 4);
  const largeWorld = new SlitherWorld(0, 4);
  const small = smallWorld.join("small-turn", "Small")!;
  const large = largeWorld.join("large-turn", "Large")!;
  small.angle = large.angle = 0;
  large.score = 1000;
  const smallHead = small.segments[0];
  const largeHead = large.segments[0];
  smallWorld.setInput(small.id, smallHead.x, smallHead.y + 300, false);
  largeWorld.setInput(large.id, largeHead.x, largeHead.y + 300, false);
  smallWorld.update(Date.now(), 0.05);
  largeWorld.update(Date.now(), 0.05);

  assertEquals(large.bodyWidth > small.bodyWidth, true);
  assertEquals(large.angle < small.angle, true);
});

Deno.test("Slither body width growth has diminishing returns at higher scores", () => {
  const world = new SlitherWorld(0, 4);
  const player = world.join("width-growth", "Wide")!;
  const widthAtZero = player.bodyWidth;
  player.score = 100;
  const widthAtHundred = player.bodyWidth;
  player.score = 400;
  const widthAtFourHundred = player.bodyWidth;
  assertEquals(widthAtHundred > widthAtZero, true);
  assertEquals(
    widthAtHundred - widthAtZero > widthAtFourHundred - widthAtHundred,
    true,
  );
});

Deno.test("Slither snakes can cross their own body", () => {
  const world = new SlitherWorld(0, 4);
  const player = world.join("self-cross", "Looper")!;
  const head = player.segments[0];
  player.segments[player.segments.length - 1] = { x: head.x, y: head.y };
  (world as unknown as { checkCollisions(): void }).checkCollisions();
  assertEquals(player.alive, true);
});

Deno.test("Slither bots sometimes steer to ambush another snake's path", () => {
  const world = new SlitherWorld(1, 4);
  const bot = world.playerList.find((player) => player.isBot)!;
  const enemy = world.join("ambush-target", "Target")!;
  bot.segments[0].x = 1000;
  bot.segments[0].y = 1000;
  bot.lastThink = 0;
  enemy.segments[0].x = 1500;
  enemy.segments[0].y = 1000;
  enemy.segments[1].x = 1487;
  enemy.segments[1].y = 1000;

  world.update(Date.now() + 1000, 0.016);

  assertEquals(bot.targetX > 1500, true);
  assertEquals(Math.abs(bot.targetY - 1000) > 50, true);
});

Deno.test("Slither mass commands are protected and adjust snake score and length", () => {
  const player = slitherWorld.join("slither-admin-test", "Slither Target");
  assertEquals(player !== null, true);
  const sent: Record<string, unknown>[] = [];
  const client = {
    id: "slither-admin-client",
    arena: config.slitherio.default_arena,
    world: slitherWorld,
    admin: false,
    adminNonce: "",
    adminFailures: 0,
    lastChatAt: 0,
    spectating: false,
    socket: {
      readyState: WebSocket.OPEN,
      send(data: string) {
        sent.push(JSON.parse(data));
      },
    },
  } as unknown as Parameters<typeof handleSlitherCommand>[0];

  handleSlitherCommand(client, "/mass set Slither_Target 99");
  assertEquals(sent.at(-1)?.ok, false);
  assertEquals(player!.score, 0);
  handleSlitherCommand(client, "/b unauthorized");
  assertEquals(sent.at(-1)?.ok, false);

  client.admin = true;
  handleSlitherCommand(client, "/b Arena maintenance");
  assertEquals(sent.at(-1)?.ok, true);
  assertStringIncludes(String(sent.at(-1)?.message), "Broadcast sent");
  handleSlitherCommand(client, "/spec Slither_Target");
  assertEquals(sent.at(-1)?.ok, true);
  assertEquals((sent.at(-1)?.spectate as { id: string }).id, player!.id);
  handleSlitherCommand(client, "/spectate off");
  handleSlitherCommand(client, "/mass set Slither_Target 99");
  assertEquals(player!.score, 99);
  assertEquals(player!.segments.length, 113);
  assertEquals(player!.bodyWidth > 23, true);
  assertEquals(sent.at(-1)?.ok, true);
  handleSlitherCommand(client, "/kill Slither_Target");
  assertEquals(player!.alive, false);
  assertEquals(sent.at(-1)?.ok, true);
  slitherWorld.leave(player!.id);
});

Deno.test("a full Slither arena evicts its highest-score bot for a human", () => {
  const world = new SlitherWorld(2, 2);
  const bots = world.playerList.filter((player) => player.isBot);
  bots[0].score = 10;
  bots[1].score = 80;
  const human = world.join("slither-capacity-human", "Human");
  assertEquals(human !== null, true);
  assertEquals(bots[1].alive, false);
  assertEquals(bots[0].alive, true);
  assertEquals(world.activePlayerCount(), 2);
});

Deno.test("Diep world moves tanks, fires bullets, and snapshots shapes", () => {
  const world = new DiepWorld(0, 4);
  const player = world.join("tank-test", "Test Tank");
  assertEquals(player !== null, true);
  player!.level = 45;
  const before = world.snapshot();
  const initial = before.players[0];
  world.setInput(player!.id, 1, 0, initial.x + 500, initial.y, true);
  for (let i = 0; i < 10; i++) world.update(Date.now() + i * 50, 0.05);
  const after = world.snapshot();
  const moved = after.players.find((tank) => tank.id === player!.id)!;
  assertEquals(after.type, "diepState");
  assertEquals(after.shapes.length > 0, true);
  assertEquals(moved.x > initial.x + 50, true);
});

Deno.test("Diep bots notice and engage nearby enemy tanks", () => {
  const world = new DiepWorld(1, 4);
  const bot = world.playerList.find((player) => player.isBot)!;
  const human = world.join("tank-target-test", "Enemy Tank")!;
  bot.x = 1000;
  bot.y = 1000;
  bot.lastThink = 0;
  human.x = 1400;
  human.y = 1000;

  world.update(Date.now() + 1000, 0.05);

  assertEquals(bot.shoot, true);
  assertEquals(Math.abs(bot.aimX - 1400) < 1, true);
  assertEquals(world.snapshot().bullets.some((bullet) => bullet.ownerId === bot.id), true);
});

Deno.test("Diep bots actively target other bots", () => {
  const world = new DiepWorld(2, 4);
  const [first, second] = world.playerList;
  first.x = 1000;
  first.y = 1000;
  second.x = 1400;
  second.y = 1000;
  first.lastThink = 0;
  second.lastThink = 0;

  world.update(Date.now() + 1000, 0.05);

  assertEquals(first.shoot, true);
  assertEquals(second.shoot, true);
  assertEquals(first.aimX > second.x - 1, true);
  assertEquals(Math.abs(second.aimX - first.x) < 5, true);
});

Deno.test("new bots get a randomized start within the configured admin cap", () => {
  const agar = new GameWorld(1, 4, "bot-start", 40, 400, 4);
  const agarBot = agar.playerList.find((player) => player.isBot)!;
  assertEquals(agarBot.mass >= 20 && agarBot.mass <= 100, true);
  assertEquals(agar.setPlayerMass(agarBot.id, 401), null);
  agarBot.alive = false;
  agar.respawn(agarBot.id);
  assertEquals(agarBot.mass, 20);

  const slither = new SlitherWorld(1, 4, 400, 4);
  const slitherBot = slither.playerList.find((player) => player.isBot)!;
  assertEquals(slitherBot.score >= 0 && slitherBot.score <= 100, true);
  assertEquals(slither.setPlayerMass(slitherBot.id, 401), null);
  slitherBot.alive = false;
  assertEquals(slither.respawn(slitherBot.id), true);
  assertEquals(slitherBot.score, 0);

  const diep = new DiepWorld(1, 4, 400, 4);
  const diepBot = diep.playerList.find((player) => player.isBot)!;
  assertEquals(diepBot.score >= 0 && diepBot.score <= 100, true);
  assertEquals(diep.setPlayerMass(diepBot.id, 401), null);
  diepBot.alive = false;
  assertEquals(diep.respawn(diepBot.id), true);
  assertEquals(diepBot.score, 0);
});

Deno.test("Diep bots move back into the arena when retreating into a corner", () => {
  const world = new DiepWorld(2, 2);
  const bot = world.playerList[0];
  const enemy = world.playerList[1];
  bot.x = bot.radius;
  bot.y = bot.radius;
  bot.lastThink = 0;
  enemy.x = bot.x + 140;
  enemy.y = bot.y + 140;

  const now = Date.now() + 1000;
  world.update(now, 0.05);
  world.update(now + 50, 0.05);

  assertEquals(bot.x > bot.radius, true);
  assertEquals(bot.y > bot.radius, true);
});

Deno.test("Diep bots prioritize shape farming while players are farther away", () => {
  const world = new DiepWorld(1, 4);
  const bot = world.playerList.find((player) => player.isBot)!;
  const human = world.join("far-human", "Far Human")!;
  bot.x = 1000;
  bot.y = 1000;
  bot.lastThink = 0;
  human.x = 1700;
  human.y = 1000;
  for (const shape of world.shapeList) {
    shape.x = 3900;
    shape.y = 3900;
  }
  const foodTarget = world.shapeList[0];
  foodTarget.x = 1150;
  foodTarget.y = 1000;

  world.update(Date.now() + 1000, 0.05);

  assertEquals(bot.aimX, foodTarget.x);
  assertEquals(bot.aimY, foodTarget.y);
  assertEquals(bot.shoot, true);
});

Deno.test("Diep mass command requires admin and sets tank score/level", () => {
  const player = diepioWorld.join("diep-admin-target", "Diep Target");
  assertEquals(player !== null, true);
  const sent: Record<string, unknown>[] = [];
  const client = {
    id: "diep-admin-client",
    arena: config.diepio.default_arena,
    world: diepioWorld,
    admin: false,
    adminNonce: "",
    adminFailures: 0,
    lastChatAt: 0,
    spectating: false,
    socket: {
      readyState: WebSocket.OPEN,
      send(data: string) {
        sent.push(JSON.parse(data));
      },
    },
  } as unknown as Parameters<typeof handleDiepioCommand>[0];

  handleDiepioCommand(client, "/mass set Diep_Target 300");
  assertEquals(sent.at(-1)?.ok, false);
  assertEquals(player!.score, 0);
  handleDiepioCommand(client, "/b unauthorized");
  assertEquals(sent.at(-1)?.ok, false);
  client.admin = true;
  handleDiepioCommand(client, "/b Arena maintenance");
  assertEquals(sent.at(-1)?.ok, true);
  assertStringIncludes(String(sent.at(-1)?.message), "Broadcast sent");
  handleDiepioCommand(client, "/spec Diep_Target");
  assertEquals(sent.at(-1)?.ok, true);
  assertEquals((sent.at(-1)?.spectate as { id: string }).id, player!.id);
  handleDiepioCommand(client, "/spectate off");
  handleDiepioCommand(client, "/mass set Diep_Target 300");
  assertEquals(player!.score, 300);
  assertEquals(player!.level, 4);
  assertEquals(sent.at(-1)?.ok, true);
  handleDiepioCommand(client, "/kill Diep_Target");
  assertEquals(player!.alive, false);
  assertEquals(sent.at(-1)?.ok, true);
  diepioWorld.leave(player!.id);
});

Deno.test("a full Diep arena evicts its highest-score bot for a human", () => {
  const world = new DiepWorld(2, 2);
  const bots = world.playerList.filter((player) => player.isBot);
  bots[0].score = 10;
  bots[1].score = 800;
  const human = world.join("diep-capacity-human", "Human");
  assertEquals(human !== null, true);
  assertEquals(bots[1].alive, false);
  assertEquals(bots[0].alive, true);
  assertEquals(world.activePlayerCount(), 2);
});

Deno.test("api routes registered through lib/Router.ts", async () => {
  const health = handler(new Request("http://localhost/agario/api/health"));
  assertEquals(health.status, 200);
  const stats = await health.json();
  assertEquals(stats.ok, true);
  assertEquals(stats.lobbies, config.lobbies.length);

  const detailedRes = await handler(new Request("http://localhost/agario/api/stats"));
  const detailed = await detailedRes.json();
  assertEquals(typeof detailed.totalPlayers, "number");
  assertEquals(detailed.lobbies.length, config.lobbies.length);

  const root = handler(new Request("http://localhost/agario/api/"));
  assertEquals((await root.json()).message, "Hello, agar!");

  const slitherArenasResponse = await handler(
    new Request("http://localhost/slitherio/api/arenas"),
  );
  const slitherArenas = await slitherArenasResponse.json();
  assertEquals(slitherArenas.length, config.slitherio.arenas.length);
  assertEquals(slitherArenas.some((arena: { default: boolean }) => arena.default), true);
  assertEquals(slitherArenas.every((arena: { occupied: number; max_players: number }) =>
    arena.occupied <= arena.max_players
  ), true);

  const diepioArenasResponse = await handler(new Request("http://localhost/diepio/api/arenas"));
  const diepioArenas = await diepioArenasResponse.json();
  assertEquals(diepioArenas.length, config.diepio.arenas.length);
  assertEquals(diepioArenas.some((arena: { default: boolean }) => arena.default), true);

  assertEquals(handler(new Request("http://localhost/api/health")).status, 404);
  assertEquals(handler(new Request("http://localhost/nope")).status, 404);
});

Deno.test("pruneUniqueStore clears 16-char keys only", () => {
  const emitter = new EventEmitter();
  emitter.on("test", () => {});

  const before = Array.from(uniqueStore).filter((key) => key.length === 16).length;
  assertEquals(before > 0, true);

  uniqueStore.add("short");
  uniqueStore.add("1234567890abcdef");
  const removed = pruneUniqueStore();
  assertEquals(removed >= before, true);
  assertEquals(uniqueStore.has("1234567890abcdef"), false);
  assertEquals(uniqueStore.has("short"), true);
});

Deno.test("config.toml creates multiple lobbies with their own limits", async () => {
  assertEquals(lobbies.size, config.lobbies.length);
  assertEquals(lobbies.size > 1, true);
  assertEquals(config.slitherio.arenas.length > 1, true);
  assertEquals(config.diepio.arenas.length > 1, true);

  const slitherArenasResponse = await handler(
    new Request("http://localhost/slitherio/api/arenas"),
  );
  const slitherArenas = await slitherArenasResponse.json();
  assertEquals(slitherArenas.length, config.slitherio.arenas.length);
  assertEquals(slitherArenas.some((arena: { default: boolean }) => arena.default), true);

  const diepArenasResponse = await handler(new Request("http://localhost/diepio/api/arenas"));
  const diepArenas = await diepArenasResponse.json();
  assertEquals(diepArenas.length, config.diepio.arenas.length);
  assertEquals(diepArenas.some((arena: { default: boolean }) => arena.default), true);
  assertEquals(diepArenas.every((arena: { occupied: number; max_players: number }) =>
    arena.occupied <= arena.max_players
  ), true);

  const res = handler(new Request("http://localhost/agario/api/lobbies"));
  const list = await res.json();
  assertEquals(list.length, config.lobbies.length);
  for (const lobby of config.lobbies) {
    const entry = list.find((l: { name: string }) => l.name === lobby.name);
    assertEquals(entry?.maxPlayers, lobby.max_players_per_lobby);
    assertEquals(
      entry?.bots,
      config.agario.enabled === "dynamic" ? 0 : lobby.bots_per_lobby,
    );
    assertEquals(entry?.deathMassDropPercent, lobby.death_mass_drop_percent);
  }
});

Deno.test("game worlds can remove and restore bots without removing humans", () => {
  const agar = new GameWorld(0, 5);
  const slither = new SlitherWorld(0, 5);
  const diep = new DiepWorld(0, 5);

  const worlds = [
    { world: agar, join: () => agar.join("dynamic-agar-human", "Human") },
    { world: slither, join: () => slither.join("dynamic-slither-human", "Human") },
    { world: diep, join: () => diep.join("dynamic-diep-human", "Human") },
  ];

  for (const { world, join } of worlds) {
    world.setBotCount(2);
    assertEquals(world.playerList.filter((player) => player.isBot).length, 2);
    join();
    world.setBotCount(0);
    assertEquals(world.playerList.filter((player) => player.isBot).length, 0);
    assertEquals(world.playerList.filter((player) => !player.isBot).length, 1);
    world.setBotCount(2);
    assertEquals(world.playerList.filter((player) => player.isBot).length, 2);
  }
});
