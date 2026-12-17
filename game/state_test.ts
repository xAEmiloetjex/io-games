import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import { Cell, GameWorld, fire, unwrap } from "./state.ts";
import { Vec } from "../lib/std/vector/index.ts";
import { EventEmitter } from "../lib/std/ddrm/Events_3.ts";

Deno.test("player and cell data are stored in Vecs", () => {
  const world = new GameWorld(0);
  const player = world.join("u1", "Tester");

  assertInstanceOf(player.cells, Vec);
  assertEquals(player.cellCount, 1);
  assertEquals(player.mass, 20);

  const cell = player.largest;
  assertInstanceOf(cell!.data, Vec);
  assertEquals(cell!.data.toArray().length, 5);
  assertEquals(cell!.data.map().x, cell!.x);
});

Deno.test("movement, split and eject mutate Vec-backed cells", () => {
  const world = new GameWorld(0);
  const player = world.join("u2", "Mover");
  const cell = player.largest!;
  const startX = cell.x;
  const startY = cell.y;

  world.setDirection(player.id, 1, 0);
  for (let i = 0; i < 10; i++) world.update(Date.now(), 0.05);
  assertEquals(cell.x > startX, true);
  assertEquals(cell.y, startY);

  cell.mass = 100;
  world.setDirection(player.id, 1, 0);
  world.action(player.id, "split");
  assertEquals(player.cellCount, 2);
  assertEquals(Math.round(player.mass), 100);

  const beforeEject = player.mass;
  world.action(player.id, "eject");
  assertEquals(world.pellets.length, 1);
  assertEquals(player.mass < beforeEject, true);
});

Deno.test("split cells steer independently toward the cursor target", () => {
  const world = new GameWorld(0);
  const player = world.join("aim1", "Aimer");
  const first = player.largest!;
  first.x = 1000;
  first.y = 1000;
  const second = new Cell(1400, 1000, 20);
  player.addCell(second);

  world.setTarget(player.id, 1200, 1400);
  world.update(Date.now(), 0.05);

  // The left cell approaches from the left and the right cell from the right;
  // both independently turn toward the cursor rather than preserving a group
  // formation under one shared heading.
  assertEquals(first.x > 1000, true);
  assertEquals(second.x < 1400, true);
  assertEquals(first.y > 1000, true);
  assertEquals(second.y > 1000, true);
});

Deno.test("cells can press their centers into arena corners", () => {
  const world = new GameWorld(0);
  const player = world.join("corner1", "Corner");
  const cell = player.largest!;
  cell.x = cell.radius + 10;
  cell.y = cell.radius + 10;

  world.setTarget(player.id, 0, 0);
  for (let i = 0; i < 30; i++) world.update(Date.now(), 0.05);

  assertEquals(cell.x, 0);
  assertEquals(cell.y, 0);
});

Deno.test("Agar bots use a point target for their split cells", () => {
  const world = new GameWorld(1);
  const bot = world.playerList.find((player) => player.isBot)!;
  const prey = world.join("bot-prey", "Prey");
  const botCell = bot.largest!;
  const preyCell = prey.largest!;
  botCell.x = 1000;
  botCell.y = 1000;
  botCell.mass = 200;
  preyCell.x = 1500;
  preyCell.y = 1000;
  preyCell.mass = 50;
  const preyX = preyCell.x;
  const preyY = preyCell.y;

  world.update(Date.now() + 1000, 0.05);

  assertEquals(bot.targetX, preyX);
  assertEquals(bot.targetY, preyY);
});

Deno.test("Agar bots seek the food cluster dropped when another bot dies", () => {
  const world = new GameWorld(2);
  const [hunter, victim] = world.playerList.filter((player) => player.isBot);
  const hunterCell = hunter.largest!;
  const victimCell = victim.largest!;
  hunterCell.x = 1000;
  hunterCell.y = 1000;
  victimCell.x = 1150;
  victimCell.y = 1000;
  victimCell.mass = 100;

  // Keep ordinary food far away so the death drop is the only nearby patch.
  for (const food of world.foods) {
    food.x = 4500;
    food.y = 4500;
  }
  const dropX = victimCell.x;
  const dropY = victimCell.y;
  assertEquals(world.killPlayer(victim.id), true);

  world.update(Date.now() + 1000, 0.016);

  assertEquals(Math.hypot(hunter.targetX! - dropX, hunter.targetY! - dropY) < 30, true);
});

Deno.test("Agar bots risk a nearby food cluster that can overpower a threat", () => {
  const world = new GameWorld(1);
  const bot = world.playerList.find((player) => player.isBot)!;
  const threat = world.join("large-threat", "Threat");
  const botCell = bot.largest!;
  const threatCell = threat.largest!;
  botCell.x = 1000;
  botCell.y = 1000;
  botCell.mass = 50;
  threatCell.x = 1100;
  threatCell.y = 1000;
  threatCell.mass = 100;

  for (const food of world.foods) {
    food.x = 4500;
    food.y = 4500;
  }
  for (let i = 0; i < 10; i++) {
    world.foods[i].x = 1250 + i;
    world.foods[i].y = 1000;
    world.foods[i].value = 8;
  }

  world.update(Date.now() + 1000, 0.016);

  assertEquals(bot.targetX! > botCell.x, true);
  assertEquals(bot.targetY, 1000);
});

Deno.test("admin mass adjustment sets total mass and preserves cell proportions", () => {
  const world = new GameWorld(0);
  const player = world.join("admin-mass", "Target");
  player.largest!.mass = 80;
  const second = new Cell(1200, 1200, 20);
  player.addCell(second);

  const previous = world.setPlayerMass(player.id, 500);
  assertEquals(previous, 100);
  assertEquals(Math.round(player.mass), 500);
  assertEquals(Math.round(player.largest!.mass), 400);
  assertEquals(Math.round(second.mass), 100);
  assertEquals(world.setPlayerMass(player.id, 0), null);
});

Deno.test("children::tick bubbles state back up through the emitter tree", () => {
  const world = new GameWorld(0);
  world.join("u3", "Watcher");

  let received: ReturnType<GameWorld["snapshot"]> | null = null;
  world.emitter.on("child::state:ready", (data: unknown) => {
    received = unwrap<ReturnType<GameWorld["snapshot"]>>(data);
  });

  fire(world.emitter, "children::tick", { now: Date.now(), dt: 0.05 });
  assertEquals(world.tick, 1);
  assertEquals(received?.type, "state");
  assertEquals(received?.players.length, 1);
});

Deno.test("leaving removes a player from the Vec", () => {
  const world = new GameWorld(0);
  world.join("u4", "Leaver");
  assertEquals(world.playerList.length, 1);
  world.leave("u4");
  assertEquals(world.playerList.length, 0);
  assertEquals(world.getPlayer("u4"), null);
});

Deno.test("leaving scatters the full mass as exploding food", () => {
  const world = new GameWorld(0);
  const player = world.join("drop1", "Leaver");
  player.largest!.mass = 120;
  const before = world.foods.length;

  let drop: { percent: number } | null = null;
  world.emitter.on("child::player:drop", (data: unknown) => {
    drop = unwrap<{ percent: number }>(data);
  });

  world.leave("drop1");
  const added = world.foods.slice(before);
  assertEquals(drop?.percent, 100);
  assertEquals(added.length > 1, true);
  assertEquals(Math.round(added.reduce((sum, food) => sum + food.value, 0)), 120);
  assertEquals(added.every((food) => food.vx !== 0 || food.vy !== 0), true);
});

Deno.test("death scatters the configured percentage of total mass", () => {
  const world = new GameWorld(0, 20, "drop-lobby", 25);
  const eater = world.join("pred", "Predator");
  const victim = world.join("prey", "Prey");
  eater.largest!.mass = 400;
  victim.largest!.mass = 100;
  victim.largest!.x = eater.largest!.x;
  victim.largest!.y = eater.largest!.y;
  world.setDirection("pred", 0, 0);
  world.setDirection("prey", 0, 0);

  const before = world.foods.length;
  let died = false;
  let deathData: { victimName: string } | null = null;
  world.emitter.on("child::player:died", (data: unknown) => {
    died = true;
    deathData = unwrap<{ victimName: string }>(data);
  });
  world.update(Date.now(), 0.016);

  assertEquals(died, true);
  assertEquals(deathData?.victimName, "Prey");
  assertEquals(world.getPlayer("prey")!.alive, false);
  const added = world.foods.slice(before);
  assertEquals(Math.round(added.reduce((sum, food) => sum + food.value, 0)), 25);
  assertEquals(added.every((food) => food.vx !== 0 || food.vy !== 0), true);
});

Deno.test("lobby player limit is enforced by isFull()", () => {
  const world = new GameWorld(0, 1, "tiny");
  assertEquals(world.name, "tiny");
  assertEquals(world.maxPlayers, 1);
  assertEquals(world.isFull(), false);
  world.join("u5", "First");
  assertEquals(world.playerCount(), 1);
  assertEquals(world.isFull(), true);
});

Deno.test("a full Agar lobby evicts its highest-mass bot to admit a human", () => {
  const world = new GameWorld(2, 2, "capacity", 0);
  const bots = world.playerList.filter((player) => player.isBot);
  bots[0].largest!.mass = 100;
  bots[1].largest!.mass = 500;
  assertEquals(world.isFull(), true);

  assertEquals(world.makeRoomForHuman(), true);
  assertEquals(bots[1].alive, false);
  assertEquals(bots[0].alive, true);
  const human = world.join("capacity-human", "Human");
  assertEquals(world.isFull(), true);
  world.update(Date.now() + 5000, 0.05);
  assertEquals(bots[1].alive, false);
  assertEquals(human.alive, true);
});

Deno.test("EventEmitter parent/child nesting is wired", () => {
  const world = new GameWorld(0);
  assertInstanceOf(world.emitter, EventEmitter);
  assertInstanceOf(world.room, EventEmitter);
  assertNotEquals(world.emitter.instanceId, world.room.instanceId);
  assertEquals(world.room.parents.includes(world.emitter), true);
  assertEquals(world.emitter.children.includes(world.room), true);
});
