/** Small multiplayer slither-style simulation using the project's Vec/emitter utilities. */
import { Vec } from "../lib/std/vector/index.ts";
import { EventEmitter } from "../lib/std/ddrm/Events_3.ts";
import { Logger } from "../lib/std/ddrm/logger.ts";

export const SLITHER_WORLD = { width: 4000, height: 4000 };
const FOOD_TARGET = 450;

const COLORS = [
  "#ff5252", "#ff9d00", "#ffd740", "#69f0ae", "#40c4ff",
  "#7c4dff", "#f50057", "#00e5ff", "#76ff03", "#e040fb",
  "#ff6e40", "#18ffff", "#d500f9", "#eeff41", "#1de9b6",
];
const random = (min: number, max: number) => min + Math.random() * (max - min);
const randomInt = (min: number, max: number) =>
  Math.floor(random(min, max + 1));
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const segmentSpacing = (player: SlitherPlayer) => player.bodyWidth * 0.56;
const angleDelta = (from: number, to: number) =>
  ((to - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

interface Point {
  x: number;
  y: number;
}

export interface SlitherFoodView extends Point {
  id: number;
  color: string;
  r: number;
  value: number;
}

export interface SlitherPlayerView {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  score: number;
  bodyWidth: number;
  segments: Point[];
}

export interface SlitherState {
  type: "slitherState";
  tick: number;
  world: typeof SLITHER_WORLD;
  players: SlitherPlayerView[];
  foods: SlitherFoodView[];
  leaderboard: { id: string; name: string; score: number; isBot: boolean }[];
}

class SlitherPlayer {
  readonly id: string;
  readonly isBot: boolean;
  name: string;
  color: string;
  alive = true;
  spectating = false;
  angle = 0;
  targetX = 0;
  targetY = 0;
  boost = false;
  score = 0;
  lastThink = 0;
  botThinkCount = 0;
  respawnAt = 0;
  boostElapsed = 0;
  segments: Point[] = [];

  /** Logarithmic growth gives higher scores diminishing width returns. */
  get bodyWidth(): number {
    return 23 + Math.min(34, 5 * Math.log1p(this.score / 20));
  }

  constructor(id: string, name: string, color: string, isBot: boolean) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.isBot = isBot;
  }
}

interface Food extends SlitherFoodView {}

export class SlitherWorld {
  readonly emitter = new EventEmitter();
  readonly room = new EventEmitter();
  readonly players = new Vec<SlitherPlayer>().allowUnsafe(true);
  readonly foods: Food[] = [];

  tick = 0;
  readonly maxPlayers: number;
  readonly maxAdminScore: number;
  readonly botStartingSizeDivisor: number;
  private readonly logger = new Logger("Slither/World");
  private playerSlots = new Map<string, number>();
  private freeSlots: number[] = [];
  private nextSlot = 0;
  private nextFoodId = 1;
  private nextBotId = 1;

  constructor(
    botCount = 8,
    maxPlayers = 50,
    maxAdminScore = 1_000,
    botStartingSizeDivisor = 8,
  ) {
    this.maxPlayers = maxPlayers;
    this.maxAdminScore = Math.max(0, maxAdminScore);
    this.botStartingSizeDivisor = Math.max(1, botStartingSizeDivisor);
    this.emitter.addChild(this.room, this.emitter);
    this.room.on("parent::tick", (data: unknown) => {
      const payload = Array.isArray(data) && data.length === 1 ? data[0] : data;
      const { now, dt } = payload as { now: number; dt: number };
      this.update(now, dt);
      this.room.emit("state:ready", this.snapshot()).catch(() => {});
    });

    for (let i = 0; i < FOOD_TARGET; i++) this.foods.push(this.makeFood());
    this.setBotCount(botCount);
  }

  get playerList(): SlitherPlayer[] {
    const list: SlitherPlayer[] = [];
    this.players.values.forEach((player) => list.push(player));
    return list;
  }

  getPlayer(id: string | undefined): SlitherPlayer | null {
    if (!id) return null;
    const slot = this.playerSlots.get(id);
    return slot === undefined ? null : this.players.getIdx(slot) as SlitherPlayer;
  }

  private createPlayer(id: string, name: string, color: string, isBot: boolean): SlitherPlayer {
    const player = new SlitherPlayer(id, name, color, isBot);
    const slot = this.freeSlots.pop() ?? this.nextSlot++;
    this.players.setIdx(slot, player);
    this.playerSlots.set(id, slot);
    return player;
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
      this.players.removeIdx(slot);
      this.playerSlots.delete(bot.id);
      this.freeSlots.push(slot);
    }
    while (bots.length < target) {
      const id = this.nextBotId++;
      const bot = this.createPlayer(
        `sb${id}`,
        `Worm ${id}`,
        COLORS[(id - 1) % COLORS.length],
        true,
      );
      this.respawnPlayer(bot);
      this.setPlayerMass(
        bot.id,
        randomInt(
          0,
          Math.floor(this.maxAdminScore / this.botStartingSizeDivisor),
        ),
      );
      bots.push(bot);
    }
  }

  private evictHighestScoreBot(): boolean {
    const bot = this.playerList
      .filter((player) => player.alive && player.isBot)
      .sort((a, b) => b.score - a.score)[0];
    if (!bot) return false;
    bot.alive = false;
    bot.boost = false;
    bot.respawnAt = Date.now();
    for (let i = 0; i < bot.segments.length; i += 2) {
      const segment = bot.segments[i];
      this.foods.push(this.makeFood(segment.x, segment.y, 2));
    }
    this.fire("player:bot:evicted", { id: bot.id, name: bot.name, score: bot.score });
    this.logger.info("player:bot:evicted", bot.name, bot.score);
    return true;
  }

  makeRoomForHuman(): boolean {
    if (this.activePlayerCount() < this.maxPlayers) return true;
    return this.evictHighestScoreBot() && this.activePlayerCount() < this.maxPlayers;
  }

  setPlayerMass(id: string, mass: number): number | null {
    if (!Number.isFinite(mass) || mass < 0 || mass > this.maxAdminScore) return null;
    const player = this.getPlayer(id);
    if (!player?.alive) return null;
    const previous = player.score;
    player.score = Math.round(mass);
    const desiredLength = 14 + Math.round(mass);
    while (player.segments.length < desiredLength) {
      const tail = player.segments.at(-1) ?? player.segments[0];
      player.segments.push({
        x: tail.x - Math.cos(player.angle) * segmentSpacing(player),
        y: tail.y - Math.sin(player.angle) * segmentSpacing(player),
      });
    }
    if (player.segments.length > desiredLength) {
      player.segments.length = desiredLength;
    }
    return previous;
  }

  killPlayer(id: string, killerName = "an admin"): boolean {
    const player = this.getPlayer(id);
    if (!player?.alive) return false;
    this.kill(player, null, killerName);
    return true;
  }

  join(id: string, rawName: string): SlitherPlayer | null {
    const existing = this.getPlayer(id);
    if (existing) {
      if (!existing.alive) {
        if (!this.makeRoomForHuman()) return null;
        this.respawnPlayer(existing);
      }
      return existing;
    }
    if (!this.makeRoomForHuman()) return null;
    const name = (rawName || "Anon").trim().slice(0, 16) || "Anon";
    const player = this.createPlayer(id, name, COLORS[Math.floor(Math.random() * COLORS.length)], false);
    this.respawnPlayer(player);
    this.fire("player:join", { id, name });
    this.logger.info("player:join", name);
    return player;
  }

  leave(id: string): void {
    const player = this.getPlayer(id);
    const slot = this.playerSlots.get(id);
    if (!player || slot === undefined) return;
    this.players.removeIdx(slot);
    this.playerSlots.delete(id);
    this.freeSlots.push(slot);
    this.fire("player:leave", { id, name: player.name });
    this.logger.info("player:leave", player.name);
  }

  respawn(id: string): boolean {
    const player = this.getPlayer(id);
    if (!player || player.alive) return false;
    this.respawnPlayer(player);
    this.fire("player:respawn", { id });
    return true;
  }

  setInput(id: string, targetX: number, targetY: number, boost: boolean): void {
    const player = this.getPlayer(id);
    if (!player?.alive || !Number.isFinite(targetX) || !Number.isFinite(targetY)) return;
    player.targetX = clamp(targetX, 0, SLITHER_WORLD.width);
    player.targetY = clamp(targetY, 0, SLITHER_WORLD.height);
    player.boost = boost;
  }

  setSpectating(id: string, spectating: boolean): void {
    const player = this.getPlayer(id);
    if (!player) return;
    player.spectating = spectating;
    if (spectating) player.boost = false;
  }

  private resetPlayer(player: SlitherPlayer): void {
    player.alive = true;
    player.spectating = false;
    player.respawnAt = 0;
    player.score = 0;
    player.angle = random(0, Math.PI * 2);
    player.targetX = random(500, SLITHER_WORLD.width - 500);
    player.targetY = random(500, SLITHER_WORLD.height - 500);
    player.boost = false;
    player.boostElapsed = 0;
    const head = {
      x: random(500, SLITHER_WORLD.width - 500),
      y: random(500, SLITHER_WORLD.height - 500),
    };
    player.segments = Array.from({ length: 14 }, (_, i) => ({
      x: head.x - Math.cos(player.angle) * i * segmentSpacing(player),
      y: head.y - Math.sin(player.angle) * i * segmentSpacing(player),
    }));
  }

  private respawnPlayer(player: SlitherPlayer): void {
    this.resetPlayer(player);
  }

  private makeFood(x = random(20, SLITHER_WORLD.width - 20), y = random(20, SLITHER_WORLD.height - 20), value = 1): Food {
    return {
      id: this.nextFoodId++,
      x,
      y,
      value,
      r: value > 1 ? clamp(Math.sqrt(value) * 2.4, 4, 9) : random(3, 5),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    };
  }

  private fire(name: string, payload: unknown): void {
    this.room.emit(name, payload).catch(() => {});
  }

  private thinkBot(player: SlitherPlayer, now: number): void {
    if (now - player.lastThink < 500) return;
    player.lastThink = now;
    const head = player.segments[0];

    // Every few decisions, attempt an interception against a nearby snake.
    // Steering to a point ahead of its head lays the bot's body across its path.
    player.botThinkCount++;
    const nearbySnake = this.playerList.reduce<SlitherPlayer | null>((best, other) => {
      if (!other.alive || other.id === player.id) return best;
      const d = distance(head, other.segments[0]);
      if (d > 950) return best;
      return !best || d < distance(head, best.segments[0]) ? other : best;
    }, null);
    if (nearbySnake && player.botThinkCount % 3 === 1) {
      const enemyHead = nearbySnake.segments[0];
      const enemyNeck = nearbySnake.segments[1] ?? enemyHead;
      const heading = Math.atan2(enemyHead.y - enemyNeck.y, enemyHead.x - enemyNeck.x);
      const side = player.id.charCodeAt(player.id.length - 1) % 2 ? 1 : -1;
      const interceptAngle = heading + side * Math.PI / 2;
      player.targetX = clamp(
        enemyHead.x + Math.cos(heading) * 220 + Math.cos(interceptAngle) * 105,
        100,
        SLITHER_WORLD.width - 100,
      );
      player.targetY = clamp(
        enemyHead.y + Math.sin(heading) * 220 + Math.sin(interceptAngle) * 105,
        100,
        SLITHER_WORLD.height - 100,
      );
      return;
    }

    let best: Food | null = null;
    let bestD = Infinity;
    for (const food of this.foods) {
      const d = distance(head, food);
      if (d < bestD) {
        bestD = d;
        best = food;
      }
    }
    if (best) {
      player.targetX = best.x;
      player.targetY = best.y;
    }
  }

  private movePlayer(player: SlitherPlayer, dt: number, now: number): void {
    if (player.isBot) this.thinkBot(player, now);
    const head = player.segments[0];
    const desired = Math.atan2(player.targetY - head.y, player.targetX - head.x);
    const turnRate = clamp(2.8 * 23 / player.bodyWidth, 0.65, 2.8);
    const turn = clamp(angleDelta(player.angle, desired), -turnRate * dt, turnRate * dt);
    player.angle += turn;
    const sizeSlowdown = (player.bodyWidth - 23) * 1.15;
    const speed = Math.max(
      105,
      155 - sizeSlowdown + (player.boost && player.segments.length > 10 ? 80 : 0),
    );
    head.x += Math.cos(player.angle) * speed * dt;
    head.y += Math.sin(player.angle) * speed * dt;

    if (player.boost && player.segments.length > 10) {
      player.boostElapsed += dt;
      if (player.boostElapsed >= 0.35) {
        player.boostElapsed = 0;
        const tail = player.segments.pop();
        if (tail) this.foods.push(this.makeFood(tail.x, tail.y, 2));
      }
    } else {
      player.boostElapsed = 0;
    }

    for (let i = 1; i < player.segments.length; i++) {
      const previous = player.segments[i - 1];
      const segment = player.segments[i];
      const dx = previous.x - segment.x;
      const dy = previous.y - segment.y;
      const d = Math.hypot(dx, dy);
      const spacing = segmentSpacing(player);
      if (d > spacing) {
        const amount = (d - spacing) / d;
        segment.x += dx * amount;
        segment.y += dy * amount;
      }
    }

    if (
      head.x < player.bodyWidth / 2 || head.y < player.bodyWidth / 2 ||
      head.x > SLITHER_WORLD.width - player.bodyWidth / 2 ||
      head.y > SLITHER_WORLD.height - player.bodyWidth / 2
    ) {
      this.kill(player, null);
    }
  }

  private eatFood(): void {
    for (const player of this.playerList) {
      if (!player.alive) continue;
      const head = player.segments[0];
      for (let i = this.foods.length - 1; i >= 0; i--) {
        const food = this.foods[i];
      if (distance(head, food) <= player.bodyWidth / 2 + food.r) {
          player.score += food.value;
          const tail = player.segments[player.segments.length - 1];
          for (let j = 0; j < food.value; j++) player.segments.push({ ...tail });
          this.foods.splice(i, 1);
        }
      }
    }
    while (this.foods.length < FOOD_TARGET) this.foods.push(this.makeFood());
  }

  private checkCollisions(): void {
    const living = this.playerList.filter((player) => player.alive);
    for (const snake of living) {
      if (!snake.alive) continue;
      const head = snake.segments[0];
      for (const other of living) {
        if (!other.alive) continue;
        // Slither-style snakes can safely cross their own body, but collide
        // with another snake's body after its first few head segments.
        if (other.id === snake.id) continue;
        const start = 4;
        for (let i = start; i < other.segments.length; i++) {
        if (distance(head, other.segments[i]) < (snake.bodyWidth + other.bodyWidth) * 0.38) {
            this.kill(snake, other);
            break;
          }
        }
        if (!snake.alive) break;
      }
    }
  }

  private kill(
    player: SlitherPlayer,
    killer: SlitherPlayer | null,
    killerNameOverride?: string,
  ): void {
    if (!player.alive) return;
    player.alive = false;
    player.respawnAt = player.isBot ? Date.now() + 3000 : Infinity;
    player.boost = false;
    for (let i = 0; i < player.segments.length; i += 2) {
      const segment = player.segments[i];
      this.foods.push(this.makeFood(segment.x, segment.y, 2));
    }
    while (this.foods.length > FOOD_TARGET + 250) this.foods.shift();
    this.fire("player:died", {
      id: player.id,
      name: player.name,
      killerName: killerNameOverride ?? killer?.name ?? "the arena",
    });
    this.logger.info(
      "player:died",
      player.name,
      killerNameOverride ?? killer?.name ?? "the arena",
    );
  }

  update(now: number, dt: number): void {
    this.tick++;
    const safeDt = Math.min(0.1, Math.max(0, dt));
    for (const player of this.playerList) {
      if (player.alive && !player.spectating) this.movePlayer(player, safeDt, now);
      else if (
        player.isBot && now >= player.respawnAt &&
        this.activePlayerCount() < this.maxPlayers
      ) this.respawnPlayer(player);
    }
    this.eatFood();
    this.checkCollisions();
  }

  snapshot(): SlitherState {
    const players = this.playerList
      .filter((player) => player.alive)
      .map((player) => ({
        id: player.id,
        name: player.name,
        color: player.color,
        isBot: player.isBot,
        score: player.score,
        bodyWidth: player.bodyWidth,
        segments: player.segments.map((point) => ({
          x: Math.round(point.x),
          y: Math.round(point.y),
        })),
      }));
    return {
      type: "slitherState",
      tick: this.tick,
      world: SLITHER_WORLD,
      players,
      foods: this.foods.map((food) => ({ ...food })),
      leaderboard: players
        .map(({ id, name, score, isBot }) => ({ id, name, score, isBot }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10),
    };
  }

  stats() {
    return {
      players: this.playerList.filter((player) => player.alive && !player.isBot).length,
      bots: this.playerList.filter((player) => player.alive && player.isBot).length,
      foods: this.foods.length,
      tick: this.tick,
    };
  }
}
