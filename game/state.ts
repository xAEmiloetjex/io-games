/**
 * Server-side game state for the agar.io clone.
 *
 * Player storage uses `lib/std/vector/index.ts`:
 *  - every `Player` keeps its cells in a `Vec<Cell>`
 *  - every cell's numeric data (x, y, mass, vx, vy) lives in a `Vec<number>`
 *
 * Game events use `lib/std/ddrm/Events_3.ts`:
 *  - `emitter` is the root and `room` is its child
 *  - the tick is broadcast down with `children::tick`
 *  - the room bubbles state/events up with plain emits (`child::...`)
 */
import { Vec, Spaces } from "../lib/std/vector/index.ts";
import { EventEmitter } from "../lib/std/ddrm/Events_3.ts";
import { Logger } from "../lib/std/ddrm/logger.ts";
import { isDebugLogging } from "../config.ts";

export const WORLD = { width: 5000, height: 5000 };
export const FOOD_COUNT = 700;
export const MAX_CELLS = 16;
export const START_MASS = 20;
export const SPLIT_MASS = 40;
export const EJECT_MASS = 35;
export const PELLET_MASS = 13;

const IDX = { X: 0, Y: 1, MASS: 2, VX: 3, VY: 4 } as const;
const CELL_SPACE: { [key: number]: string } = {
  0: "x", 1: "y", 2: "mass", 3: "vx", 4: "vy",
};

export const COLORS = [
  "#ff5252", "#ff9d00", "#ffd740", "#69f0ae", "#40c4ff",
  "#7c4dff", "#f50057", "#00e5ff", "#76ff03", "#e040fb",
  "#ff6e40", "#18ffff", "#d500f9", "#eeff41", "#1de9b6",
];

export interface CellView {
  id: number;
  x: number;
  y: number;
  mass: number;
}

export interface PlayerView {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  cells: CellView[];
  mass: number;
}

export interface FoodView {
  id: number;
  x: number;
  y: number;
  color: string;
  r: number;
  value: number;
  vx?: number;
  vy?: number;
}

export interface VirusView {
  id: number;
  x: number;
  y: number;
  r: number;
}

export interface PelletView {
  id: number;
  x: number;
  y: number;
  mass: number;
  color: string;
  r: number;
}

export interface GameState {
  type: "state";
  tick: number;
  world: typeof WORLD;
  players: PlayerView[];
  foods: FoodView[];
  viruses: VirusView[];
  pellets: PelletView[];
  leaderboard: { id: string; name: string; mass: number; isBot: boolean }[];
}

export interface TickPayload {
  now: number;
  dt: number;
}

/** The emitter API wraps payloads in arrays when bubbling. */
export function unwrap<T>(data: unknown): T {
  if (Array.isArray(data) && data.length === 1) return data[0] as T;
  return data as T;
}

/** Emit without ever creating an unhandled rejection (no handlers => reject). */
export function fire(emitter: EventEmitter, name: string, payload?: unknown): void {
  emitter.emit(name, payload).catch(() => {});
}

const rnd = (min: number, max: number) => min + Math.random() * (max - min);
const randomInt = (min: number, max: number) =>
  Math.floor(rnd(min, max + 1));
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
const d2 = (ax: number, ay: number, bx: number, by: number) =>
  (ax - bx) ** 2 + (ay - by) ** 2;
const pickColor = () => COLORS[Math.floor(Math.random() * COLORS.length)];

/** A cell's whole numeric state is a Vec. */
export class Cell {
  static nextId = 1;
  readonly id = Cell.nextId++;
  readonly data: Vec<number>;
  mergeAt: number;

  constructor(x: number, y: number, mass: number, vx = 0, vy = 0) {
    this.data = new Vec<number>(x, y, mass, vx, vy)
      .allowUnsafe(true)
      .setSpace(Spaces.CUSTOM)
      .setCustomMap(CELL_SPACE);
    this.mergeAt = 0;
  }

  get x(): number {
    return this.data.getIdx(IDX.X) as number;
  }
  set x(v: number) {
    this.data.setIdx(IDX.X, v);
  }
  get y(): number {
    return this.data.getIdx(IDX.Y) as number;
  }
  set y(v: number) {
    this.data.setIdx(IDX.Y, v);
  }
  get mass(): number {
    return this.data.getIdx(IDX.MASS) as number;
  }
  set mass(v: number) {
    this.data.setIdx(IDX.MASS, Math.max(1, v));
  }
  get vx(): number {
    return this.data.getIdx(IDX.VX) as number;
  }
  set vx(v: number) {
    this.data.setIdx(IDX.VX, v);
  }
  get vy(): number {
    return this.data.getIdx(IDX.VY) as number;
  }
  set vy(v: number) {
    this.data.setIdx(IDX.VY, v);
  }
  get radius(): number {
    return Math.max(11, Math.sqrt(this.mass) * 3.6);
  }
  view(): CellView {
    return { id: this.id, x: this.x, y: this.y, mass: Math.round(this.mass) };
  }
}

/** A player's cells are stored in a Vec, with stable slots for fast removal. */
export class Player {
  readonly id: string;
  readonly isBot: boolean;
  readonly cells: Vec<Cell>;
  name: string;
  color: string;
  alive = false;
  dirX = 0;
  dirY = 0;
  targetX: number | null = null;
  targetY: number | null = null;
  lastBotThink = 0;
  respawnAt = 0;

  private slots = new Map<number, number>();
  private freeSlots: number[] = [];
  private nextSlot = 0;

  constructor(id: string, name: string, color: string, isBot = false) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.isBot = isBot;
    this.cells = new Vec<Cell>().allowUnsafe(true);
  }

  get cellList(): Cell[] {
    const list: Cell[] = [];
    this.cells.values.forEach((cell) => list.push(cell));
    return list;
  }
  get cellCount(): number {
    return this.slots.size;
  }
  get mass(): number {
    return this.cellList.reduce((sum, cell) => sum + cell.mass, 0);
  }
  get largest(): Cell | null {
    let best: Cell | null = null;
    this.cells.values.forEach((cell) => {
      if (best === null || cell.mass > best.mass) best = cell;
    });
    return best;
  }
  get center(): { x: number; y: number } {
    let x = 0, y = 0, m = 0;
    this.cells.values.forEach((cell) => {
      x += cell.x * cell.mass;
      y += cell.y * cell.mass;
      m += cell.mass;
    });
    return m > 0 ? { x: x / m, y: y / m } : { x: WORLD.width / 2, y: WORLD.height / 2 };
  }

  addCell(cell: Cell): void {
    const slot = this.freeSlots.pop() ?? this.nextSlot++;
    this.cells.setIdx(slot, cell);
    this.slots.set(cell.id, slot);
  }

  removeCell(id: number): void {
    const slot = this.slots.get(id);
    if (slot === undefined) return;
    this.cells.removeIdx(slot);
    this.slots.delete(id);
    this.freeSlots.push(slot);
  }

  respawn(now: number): void {
    for (const cell of this.cellList) this.removeCell(cell.id);
    this.alive = true;
    this.respawnAt = 0;
    this.dirX = rnd(-1, 1);
    this.dirY = rnd(-1, 1);
    this.targetX = null;
    this.targetY = null;
    this.addCell(
      new Cell(rnd(200, WORLD.width - 200), rnd(200, WORLD.height - 200), START_MASS),
    );
  }

  view(): PlayerView {
    return {
      id: this.id,
      name: this.name,
      color: this.color,
      isBot: this.isBot,
      cells: this.cellList.map((cell) => cell.view()),
      mass: Math.round(this.mass),
    };
  }
}

interface Food {
  id: number;
  x: number;
  y: number;
  color: string;
  r: number;
  value: number;
  vx: number;
  vy: number;
}

interface Virus {
  id: number;
  x: number;
  y: number;
  r: number;
  mass: number;
}

interface Pellet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  color: string;
  ownerId: string;
  spawnAt: number;
  r: number;
}

export class GameWorld {
  /** Root emitter: ticks go down, state/events bubble up. */
  readonly emitter = new EventEmitter();
  readonly room = new EventEmitter();

  /** All players live in a Vec as well. */
  readonly players = new Vec<Player>().allowUnsafe(true);
  readonly foods: Food[] = [];
  readonly viruses: Virus[] = [];
  readonly pellets: Pellet[] = [];

  tick = 0;
  readonly startedAt = Date.now();
  readonly name: string;
  readonly maxPlayers: number;
  readonly deathMassDropPercent: number;
  readonly maxAdminMass: number;
  readonly botStartingSizeDivisor: number;

  private readonly logger: Logger;
  private playerSlots = new Map<string, number>();
  private freePlayerSlots: number[] = [];
  private nextPlayerSlot = 0;
  private nextFoodId = 1;
  private nextVirusId = 1;
  private nextPelletId = 1;
  private nextPlayerId = 1;

  constructor(
    botCount = 8,
    maxPlayers = 20,
    name = "lobby",
    deathMassDropPercent = 40,
    maxAdminMass = 1_000_000,
    botStartingSizeDivisor = 8,
  ) {
    this.name = name;
    this.maxPlayers = maxPlayers;
    this.deathMassDropPercent = Math.max(
      0,
      Math.min(100, deathMassDropPercent),
    );
    this.maxAdminMass = Math.max(1, maxAdminMass);
    this.botStartingSizeDivisor = Math.max(1, botStartingSizeDivisor);
    this.logger = new Logger(`Agar/${name}`);
    this.emitter.addChild(this.room, this.emitter);

    // Downward: root -> room
    this.room.on("parent::tick", (data: unknown) => {
      const { now, dt } = unwrap<TickPayload>(data);
      if (isDebugLogging) this.logger.debug("parent::tick", { now, dt });
      this.update(now, dt);
      fire(this.room, "state:ready", this.snapshot());
    });

    for (let i = 0; i < FOOD_COUNT; i++) this.foods.push(this.makeFood());
    for (let i = 0; i < 5; i++) this.viruses.push(this.makeVirus());

    this.setBotCount(botCount);
  }

  private makeFood(value = 1, color = pickColor()): Food {
    return {
      id: this.nextFoodId++,
      x: rnd(10, WORLD.width - 10),
      y: rnd(10, WORLD.height - 10),
      color,
      r: value > 1 ? clamp(Math.sqrt(value) * 2.6, 5, 14) : rnd(4, 6),
      value,
      vx: 0,
      vy: 0,
    };
  }

  /** Scatter part of a player's mass as moving food ("blob explosion"). */
  private dropMass(
    origin: { x: number; y: number },
    mass: number,
    color: string,
    percent: number,
    playerId: string,
  ): void {
    const total = mass * (percent / 100);
    if (total <= 0) return;
    const chunks = Math.max(1, Math.ceil(total / 6));
    const value = total / chunks;
    for (let i = 0; i < chunks; i++) {
      const angle = rnd(0, Math.PI * 2);
      const speed = rnd(130, 430);
      const food = this.makeFood(value, color);
      food.x = clamp(origin.x + Math.cos(angle) * 12, 10, WORLD.width - 10);
      food.y = clamp(origin.y + Math.sin(angle) * 12, 10, WORLD.height - 10);
      food.vx = Math.cos(angle) * speed;
      food.vy = Math.sin(angle) * speed;
      this.foods.push(food);
    }
    if (this.foods.length > FOOD_COUNT + 300) {
      this.foods.splice(0, this.foods.length - (FOOD_COUNT + 300));
    }
    fire(this.room, "player:drop", {
      id: playerId,
      mass: Math.round(total),
      chunks,
      percent,
    });
  }

  /** Dropped food drifts outward briefly before settling. */
  private moveFoods(dt: number): void {
    const damp = Math.pow(0.015, dt);
    for (const food of this.foods) {
      if (food.vx === 0 && food.vy === 0) continue;
      food.x += food.vx * dt;
      food.y += food.vy * dt;
      food.vx *= damp;
      food.vy *= damp;
      if (Math.abs(food.vx) < 2 && Math.abs(food.vy) < 2) {
        food.vx = 0;
        food.vy = 0;
      }
      food.x = clamp(food.x, 5, WORLD.width - 5);
      food.y = clamp(food.y, 5, WORLD.height - 5);
    }
  }

  private makeVirus(): Virus {
    return {
      id: this.nextVirusId++,
      x: rnd(150, WORLD.width - 150),
      y: rnd(150, WORLD.height - 150),
      r: 30,
      mass: 100,
    };
  }

  private createPlayer(id: string, name: string, color: string, isBot: boolean): Player {
    const player = new Player(id, name, color, isBot);
    const slot = this.freePlayerSlots.pop() ?? this.nextPlayerSlot++;
    this.players.setIdx(slot, player);
    this.playerSlots.set(player.id, slot);
    return player;
  }

  get playerList(): Player[] {
    const list: Player[] = [];
    this.players.values.forEach((player) => list.push(player));
    return list;
  }

  getPlayer(id: string | undefined): Player | null {
    if (!id) return null;
    const slot = this.playerSlots.get(id);
    return slot === undefined ? null : (this.players.getIdx(slot) as Player);
  }

  playerCount(): number {
    return this.playerList.filter((player) => player.alive && !player.isBot).length;
  }

  activePlayerCount(): number {
    return this.playerList.filter((player) => player.alive).length;
  }

  /** Resize the bot roster, removing bots and freeing their player slots. */
  setBotCount(count: number): void {
    const target = Math.min(this.maxPlayers, Math.max(0, Math.floor(count)));
    const bots = this.playerList.filter((player) => player.isBot);
    while (bots.length > target) {
      const bot = bots.pop()!;
      const slot = this.playerSlots.get(bot.id);
      if (slot === undefined) continue;
      for (const cell of bot.cellList) bot.removeCell(cell.id);
      this.players.removeIdx(slot);
      this.playerSlots.delete(bot.id);
      this.freePlayerSlots.push(slot);
    }
    while (bots.length < target) {
      const id = this.nextPlayerId++;
      const bot = this.createPlayer(`p${id}`, `Bot ${id}`, pickColor(), true);
      bot.respawn(Date.now());
      const cell = bot.largest!;
      cell.mass = randomInt(
        START_MASS,
        Math.max(
          START_MASS,
          Math.floor(this.maxAdminMass / this.botStartingSizeDivisor),
        ),
      );
      bots.push(bot);
    }
  }

  isFull(): boolean {
    return this.activePlayerCount() >= this.maxPlayers;
  }

  /** Free one occupied bot slot for an incoming human, preferring the biggest bot. */
  makeRoomForHuman(): boolean {
    if (!this.isFull()) return true;
    const bot = this.playerList
      .filter((player) => player.alive && player.isBot)
      .sort((a, b) => b.mass - a.mass)[0];
    if (!bot) return false;
    const mass = bot.mass;
    this.dropMass(bot.center, mass, bot.color, this.deathMassDropPercent, bot.id);
    for (const cell of bot.cellList) bot.removeCell(cell.id);
    bot.alive = false;
    bot.respawnAt = Date.now();
    fire(this.room, "player:bot:evicted", { id: bot.id, name: bot.name, mass });
    this.logger.info("player:bot:evicted", bot.name, Math.round(mass));
    return true;
  }

  join(id: string, rawName: string): Player {
    const existing = this.getPlayer(id);
    if (existing) {
      if (!existing.alive) existing.respawn(Date.now());
      return existing;
    }
    const name = (rawName || "Anon").trim().slice(0, 16) || "Anon";
    const player = this.createPlayer(id, name, pickColor(), false);
    player.respawn(Date.now());
    fire(this.room, "player:join", { id: player.id, name: player.name });
    return player;
  }

  leave(id: string): void {
    const player = this.getPlayer(id);
    if (!player) return;
    if (player.alive && player.mass > 0) {
      this.dropMass(player.center, player.mass, player.color, 100, player.id);
    }
    const slot = this.playerSlots.get(id) as number;
    this.players.removeIdx(slot);
    this.playerSlots.delete(id);
    this.freePlayerSlots.push(slot);
    fire(this.room, "player:leave", { id, name: player.name });
  }

  setDirection(id: string, dx: number, dy: number): void {
    const player = this.getPlayer(id);
    if (!player || !player.alive) return;
    player.targetX = null;
    player.targetY = null;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) {
      player.dirX = 0;
      player.dirY = 0;
      return;
    }
    player.dirX = dx / len;
    player.dirY = dy / len;
  }

  /** Aim every cell independently at a world-space cursor position. */
  setTarget(id: string, x: number, y: number): void {
    const player = this.getPlayer(id);
    if (!player || !player.alive) return;
    player.targetX = clamp(x, 0, WORLD.width);
    player.targetY = clamp(y, 0, WORLD.height);

    // Keep split/eject aimed from the player's largest cell toward the cursor.
    const largest = player.largest;
    if (largest) {
      const dx = player.targetX - largest.x;
      const dy = player.targetY - largest.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.001) {
        player.dirX = dx / len;
        player.dirY = dy / len;
      } else {
        player.dirX = 0;
        player.dirY = 0;
      }
    }
  }

  /** Set a living player's total mass while preserving their cell proportions. */
  setPlayerMass(id: string, totalMass: number): number | null {
    if (
      !Number.isFinite(totalMass) || totalMass < 1 ||
      totalMass > this.maxAdminMass
    ) {
      return null;
    }
    const player = this.getPlayer(id);
    if (
      !player || !player.alive || player.cellCount === 0 ||
      totalMass < player.cellCount
    ) return null;
    const previousMass = player.mass;
    const cells = player.cellList;
    const scale = totalMass / previousMass;
    for (const cell of cells) cell.mass *= scale;
    fire(this.room, "player:admin:mass", {
      id: player.id,
      name: player.name,
      previousMass: Math.round(previousMass),
      mass: Math.round(player.mass),
    });
    return previousMass;
  }

  killPlayer(id: string, killerName = "an admin"): boolean {
    const player = this.getPlayer(id);
    if (!player?.alive || player.cellCount === 0) return false;
    this.dropMass(player.center, player.mass, player.color, this.deathMassDropPercent, player.id);
    for (const cell of player.cellList) player.removeCell(cell.id);
    player.alive = false;
    player.respawnAt = player.isBot ? Date.now() + 2500 : Infinity;
    fire(this.room, "player:died", {
      victim: player.id,
      victimName: player.name,
      killer: "admin",
      killerName,
    });
    this.logger.info("player:died", player.name, killerName);
    return true;
  }

  action(id: string, kind: "split" | "eject"): void {
    const player = this.getPlayer(id);
    if (!player || !player.alive) return;
    const now = Date.now();
    let dx = player.dirX;
    let dy = player.dirY;
    if (Math.abs(dx) + Math.abs(dy) < 0.001) {
      dx = 1;
      dy = 0;
    }
    if (kind === "split") this.split(player, dx, dy, now);
    else this.eject(player, dx, dy, now);
  }

  respawn(id: string): void {
    const player = this.getPlayer(id);
    if (!player || player.alive) return;
    player.respawn(Date.now());
    fire(this.room, "player:respawn", { id: player.id });
  }

  private split(player: Player, dx: number, dy: number, now: number): void {
    if (player.cellCount >= MAX_CELLS) return;
    const cell = player.largest;
    if (!cell || cell.mass < SPLIT_MASS) return;
    const half = cell.mass / 2;
    cell.mass = half;
    cell.x = clamp(cell.x + dx * 4, 0, WORLD.width);
    cell.y = clamp(cell.y + dy * 4, 0, WORLD.height);
    cell.vx = dx * 220;
    cell.vy = dy * 220;
    cell.mergeAt = now + 15000;
    const child = new Cell(cell.x, cell.y, half, dx * 680, dy * 680);
    child.mergeAt = now + 15000;
    player.addCell(child);
    fire(this.room, "player:split", { id: player.id });
  }

  private eject(player: Player, dx: number, dy: number, now: number): void {
    const cell = player.largest;
    if (!cell || cell.mass < EJECT_MASS) return;
    cell.mass -= PELLET_MASS;
    this.pellets.push({
      id: this.nextPelletId++,
      x: cell.x + dx * (cell.radius + 8),
      y: cell.y + dy * (cell.radius + 8),
      vx: dx * 620,
      vy: dy * 620,
      mass: PELLET_MASS,
      color: player.color,
      ownerId: player.id,
      spawnAt: now,
      r: 7,
    });
    fire(this.room, "player:eject", { id: player.id });
  }

  private think(player: Player, now: number): void {
    if (!player.alive) {
      if (
        player.isBot && now >= player.respawnAt &&
        this.activePlayerCount() < this.maxPlayers
      ) player.respawn(now);
      return;
    }
    if (now - player.lastBotThink < 350) return;
    player.lastBotThink = now;

    const mine = player.largest;
    if (!mine) return;
    const others: { player: Player; cell: Cell }[] = [];
    for (const other of this.playerList) {
      if (!other.alive || other.id === player.id) continue;
      for (const cell of other.cellList) others.push({ player: other, cell });
    }

    let threat: Cell | null = null;
    let threatD = Infinity;
    let prey: Cell | null = null;
    let preyD = Infinity;
    for (const { cell } of others) {
      const d = d2(mine.x, mine.y, cell.x, cell.y);
      if (cell.mass > mine.mass * 1.18 && d < threatD && d < 800 ** 2) {
        threat = cell;
        threatD = d;
      } else if (mine.mass > cell.mass * 1.18 && d < preyD && d < 900 ** 2) {
        prey = cell;
        preyD = d;
      }
    }

    let food = this.foods[0];
    let foodClusterValue = 0;
    let foodDistance = Infinity;
    let foodScore = -Infinity;
    for (const candidate of this.foods) {
      const distance = Math.sqrt(d2(mine.x, mine.y, candidate.x, candidate.y));
      // Death drops contain several high-value foods close together. Score
      // the food around each candidate as a cluster so bots head for those
      // richer patches instead of always chasing the nearest single pellet.
      let clusterValue = 0;
      for (const nearby of this.foods) {
        if (d2(candidate.x, candidate.y, nearby.x, nearby.y) <= 140 ** 2) {
          clusterValue += nearby.value;
        }
      }
      const score = clusterValue / (distance + 100);
      if (score > foodScore) {
        foodScore = score;
        food = candidate;
        foodClusterValue = clusterValue;
        foodDistance = distance;
      }
    }

    if (threat) {
      // Take a calculated risk if a nearby food patch could let the bot grow
      // enough to eat the threat; otherwise keep prioritizing escape.
      if (foodDistance <= 800 && mine.mass + foodClusterValue > threat.mass * 1.12) {
        player.dirX = (food.x - mine.x) / (foodDistance || 1);
        player.dirY = (food.y - mine.y) / (foodDistance || 1);
        player.targetX = food.x;
        player.targetY = food.y;
      } else {
        player.dirX = (mine.x - threat.x) / Math.sqrt(threatD || 1);
        player.dirY = (mine.y - threat.y) / Math.sqrt(threatD || 1);
        player.targetX = clamp(mine.x + player.dirX * 1000, 0, WORLD.width);
        player.targetY = clamp(mine.y + player.dirY * 1000, 0, WORLD.height);
      }
    } else if (prey) {
      player.dirX = (prey.x - mine.x) / Math.sqrt(preyD || 1);
      player.dirY = (prey.y - mine.y) / Math.sqrt(preyD || 1);
      player.targetX = prey.x;
      player.targetY = prey.y;
      if (mine.mass > 150 && Math.random() < 0.012) {
        this.split(player, player.dirX, player.dirY, now);
      }
    } else {
      const len = foodDistance || 1;
      player.dirX = (food.x - mine.x) / len;
      player.dirY = (food.y - mine.y) / len;
      player.targetX = food.x;
      player.targetY = food.y;
    }

    if (player.dirX === 0 && player.dirY === 0) {
      player.dirX = rnd(-1, 1);
      player.dirY = rnd(-1, 1);
      player.targetX = clamp(mine.x + player.dirX * 700, 0, WORLD.width);
      player.targetY = clamp(mine.y + player.dirY * 700, 0, WORLD.height);
    }
  }

  private move(player: Player, dt: number): void {
    for (const cell of player.cellList) {
      const mass = cell.mass;
      const speed = Math.max(38, 250 / Math.pow(mass, 0.22));
      let dx = player.dirX;
      let dy = player.dirY;
      if (player.targetX !== null && player.targetY !== null) {
        dx = player.targetX - cell.x;
        dy = player.targetY - cell.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 1) {
          dx /= distance;
          dy /= distance;
        } else {
          dx = 0;
          dy = 0;
        }
      }

      // Cell steering is always independent. Split/eject momentum is an
      // additional decaying impulse, not a replacement for cursor movement.
      const vx = cell.vx;
      const vy = cell.vy;
      cell.x += (dx * speed + vx) * dt;
      cell.y += (dy * speed + vy) * dt;
      const damp = Math.pow(0.015, dt);
      cell.vx = vx * damp;
      cell.vy = vy * damp;
      if (Math.abs(cell.vx) + Math.abs(cell.vy) <= 1) {
        cell.vx = 0;
        cell.vy = 0;
      }

      // Let cells press into the arena edges; the client clips their shape to
      // the world bounds so they can visibly squish into walls and corners.
    cell.x = clamp(cell.x, 0, WORLD.width);
    cell.y = clamp(cell.y, 0, WORLD.height);
      if (mass > 80) cell.mass = Math.max(20, mass - (mass - 80) * 0.0015 * dt);
    }
  }

  private eatFood(): void {
    for (const food of this.foods) {
      outer: for (const player of this.playerList) {
        if (!player.alive) continue;
        for (const cell of player.cellList) {
          const rr = cell.radius + food.r;
          if (d2(cell.x, cell.y, food.x, food.y) < rr * rr) {
            cell.mass += food.value;
            Object.assign(food, this.makeFood());
            break outer;
          }
        }
      }
    }
  }

  private moveAndEatPellets(now: number, dt: number): void {
    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const pellet = this.pellets[i];
      pellet.x += pellet.vx * dt;
      pellet.y += pellet.vy * dt;
      const damp = Math.pow(0.03, dt);
      pellet.vx *= damp;
      pellet.vy *= damp;
      if (
        pellet.x < 0 || pellet.y < 0 ||
        pellet.x > WORLD.width || pellet.y > WORLD.height
      ) {
        this.pellets.splice(i, 1);
        continue;
      }
      for (const player of this.playerList) {
        if (!player.alive) continue;
        for (const cell of player.cellList) {
          if (player.id === pellet.ownerId && now - pellet.spawnAt < 800) continue;
          const rr = cell.radius + pellet.r;
          if (d2(cell.x, cell.y, pellet.x, pellet.y) < rr * rr) {
            cell.mass += pellet.mass;
            this.pellets.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private popCell(player: Player, cell: Cell, now: number): void {
    const parts = Math.min(16 - (player.cellCount - 1), 16);
    if (parts < 2) return;
    player.removeCell(cell.id);
    const mass = cell.mass / parts;
    for (let i = 0; i < parts; i++) {
      const angle = (i / parts) * Math.PI * 2;
      const child = new Cell(
        clamp(cell.x + Math.cos(angle) * 20, 0, WORLD.width),
        clamp(cell.y + Math.sin(angle) * 20, 0, WORLD.height),
        mass,
        Math.cos(angle) * 420,
        Math.sin(angle) * 420,
      );
      child.mergeAt = now + 15000;
      player.addCell(child);
    }
    fire(this.room, "player:pop", { id: player.id });
  }

  private eatViruses(now: number): void {
    for (const virus of this.viruses) {
      outer: for (const player of this.playerList) {
        if (!player.alive || player.cellCount >= MAX_CELLS) continue;
        for (const cell of player.cellList) {
          const rr = cell.radius + virus.r;
          if (
            cell.mass > virus.mass * 1.15 &&
            d2(cell.x, cell.y, virus.x, virus.y) < rr * rr
          ) {
            this.popCell(player, cell, now);
            Object.assign(virus, this.makeVirus());
            fire(this.room, "player:eat", {
              id: player.id,
              kind: "virus",
              amount: Math.round(cell.mass),
            });
            break outer;
          }
        }
      }
    }
  }

  private eatPlayers(now: number): void {
    const entries: { player: Player; cell: Cell }[] = [];
    const massAtStart = new Map<string, number>();
    for (const player of this.playerList) {
      if (!player.alive) continue;
      massAtStart.set(player.id, player.mass);
      for (const cell of player.cellList) entries.push({ player, cell });
    }

    const eaten = new Set<number>();
    for (let i = 0; i < entries.length; i++) {
      const a = entries[i];
      if (eaten.has(a.cell.id) || !a.player.alive || a.player.cellCount === 0) continue;
      for (let j = i + 1; j < entries.length; j++) {
        const b = entries[j];
        if (
          eaten.has(b.cell.id) || a.player.id === b.player.id ||
          !b.player.alive || b.player.cellCount === 0
        ) continue;
        let eater = a;
        let victim = b;
        if (b.cell.mass > a.cell.mass) {
          eater = b;
          victim = a;
        }
        if (eater.cell.mass <= victim.cell.mass * 1.12) continue;
        const rr = eater.cell.radius - victim.cell.radius * 0.2;
        if (rr <= 0 || d2(eater.cell.x, eater.cell.y, victim.cell.x, victim.cell.y) > rr * rr) continue;

        const gained = victim.cell.mass * 0.9;
        eater.cell.mass += gained;
        const victimMass = victim.cell.mass;
        eaten.add(victim.cell.id);
        victim.player.removeCell(victim.cell.id);
        fire(this.room, "player:eat", {
          id: eater.player.id,
          kind: "player",
          amount: Math.round(victimMass),
        });
        if (victim.player.cellCount === 0) {
          this.dropMass(
            { x: victim.cell.x, y: victim.cell.y },
            massAtStart.get(victim.player.id) ?? victimMass,
            victim.player.color,
            this.deathMassDropPercent,
            victim.player.id,
          );
          victim.player.alive = false;
          victim.player.respawnAt = victim.player.isBot ? now + 2500 : Infinity;
          fire(this.room, "player:died", {
            victim: victim.player.id,
            victimName: victim.player.name,
            killer: eater.player.id,
            killerName: eater.player.name,
          });
          break;
        }
      }
    }
  }

  private merge(now: number): void {
    for (const player of this.playerList) {
      if (!player.alive) continue;
      let cells = player.cellList;
      let merged = true;
      while (merged && cells.length > 1) {
        merged = false;
        search: for (let i = 0; i < cells.length; i++) {
          for (let j = i + 1; j < cells.length; j++) {
            const a = cells[i];
            const b = cells[j];
            if (now < a.mergeAt || now < b.mergeAt) continue;
            const rr = (a.radius + b.radius) * 0.55;
            if (d2(a.x, a.y, b.x, b.y) > rr * rr) continue;
            const total = a.mass + b.mass;
            a.x = (a.x * a.mass + b.x * b.mass) / total;
            a.y = (a.y * a.mass + b.y * b.mass) / total;
            a.mass = total;
            a.vx = 0;
            a.vy = 0;
            a.mergeAt = 0;
            player.removeCell(b.id);
            merged = true;
            break search;
          }
        }
        if (merged) cells = player.cellList;
      }
    }
  }

  update(now: number, dt: number): void {
    this.tick++;
    for (const player of this.playerList) {
      if (player.isBot) this.think(player, now);
      if (player.alive) this.move(player, dt);
    }
    this.moveFoods(dt);
    this.eatFood();
    this.moveAndEatPellets(now, dt);
    this.eatViruses(now);
    this.eatPlayers(now);
    this.merge(now);
  }

  snapshot(): GameState {
    const players = this.playerList
      .filter((player) => player.alive)
      .map((player) => player.view());

    return {
      type: "state",
      tick: this.tick,
      world: WORLD,
      players,
      foods: this.foods.map((food) => ({
        id: food.id,
        x: Math.round(food.x),
        y: Math.round(food.y),
        color: food.color,
        r: food.r,
        value: food.value,
        ...(food.vx !== 0 || food.vy !== 0
          ? { vx: Math.round(food.vx), vy: Math.round(food.vy) }
          : {}),
      })),
      viruses: this.viruses.map((virus) => ({
        id: virus.id,
        x: Math.round(virus.x),
        y: Math.round(virus.y),
        r: virus.r,
      })),
      pellets: this.pellets.map((p) => ({
        id: p.id,
        x: Math.round(p.x),
        y: Math.round(p.y),
        mass: p.mass,
        color: p.color,
        r: p.r,
      })),
      leaderboard: this.playerList
        .filter((player) => player.alive)
        .map((player) => ({
          id: player.id,
          name: player.name,
          mass: Math.round(player.mass),
          isBot: player.isBot,
        }))
        .sort((a, b) => b.mass - a.mass)
        .slice(0, 10),
    };
  }

  stats() {
    return {
      players: this.playerCount(),
      bots: this.playerList.filter((p) => p.alive && p.isBot).length,
      foods: this.foods.length,
      tick: this.tick,
      uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
    };
  }
}
