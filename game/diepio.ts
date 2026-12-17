/** Small multiplayer Diep.io-style tank arena using the project's Vec/emitter utilities. */
import { Vec } from "../lib/std/vector/index.ts";
import { EventEmitter } from "../lib/std/ddrm/Events_3.ts";
import { Logger } from "../lib/std/ddrm/logger.ts";

export const DIEP_WORLD = { width: 4200, height: 4200 };
const MAX_SHAPES = 220;
const MAX_BULLETS = 900;
const COLORS = [
  "#45a4ff", "#ff606b", "#48d597", "#f7bd4b", "#c07aff",
  "#ff8d4a", "#42d5d5", "#e7e85a",
];
const random = (min: number, max: number) => min + Math.random() * (max - min);
const randomInt = (min: number, max: number) =>
  Math.floor(random(min, max + 1));
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

interface Point {
  x: number;
  y: number;
}

export interface DiepPlayerView {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  health: number;
  score: number;
  level: number;
}

export interface DiepShapeView extends Point {
  id: number;
  sides: number;
  radius: number;
  health: number;
  maxHealth: number;
  color: string;
  score: number;
}

export interface DiepBulletView extends Point {
  id: number;
  ownerId: string;
  color: string;
  radius: number;
}

export interface DiepState {
  type: "diepState";
  tick: number;
  world: typeof DIEP_WORLD;
  players: DiepPlayerView[];
  shapes: DiepShapeView[];
  bullets: DiepBulletView[];
  leaderboard: { id: string; name: string; score: number; level: number; isBot: boolean }[];
}

class DiepPlayer {
  readonly id: string;
  readonly isBot: boolean;
  name: string;
  color: string;
  alive = true;
  x = 0;
  y = 0;
  moveX = 0;
  moveY = 0;
  aimX = 0;
  aimY = 0;
  angle = 0;
  shoot = false;
  health = 100;
  score = 0;
  level = 1;
  reload = 0;
  lastThink = 0;
  respawnAt = 0;

  constructor(id: string, name: string, color: string, isBot: boolean) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.isBot = isBot;
  }

  get radius(): number {
    return 22 + Math.min(7, Math.floor((this.level - 1) / 5));
  }
}

interface DiepShape extends DiepShapeView {}
interface Bullet extends DiepBulletView {
  vx: number;
  vy: number;
  damage: number;
  life: number;
}

export class DiepWorld {
  readonly emitter = new EventEmitter();
  readonly room = new EventEmitter();
  readonly players = new Vec<DiepPlayer>().allowUnsafe(true);
  readonly shapes = new Vec<DiepShape>().allowUnsafe(true);
  readonly bullets: Bullet[] = [];
  readonly maxPlayers: number;
  readonly maxAdminScore: number;
  readonly botStartingSizeDivisor: number;

  tick = 0;
  private readonly logger = new Logger("Diep/World");
  private playerSlots = new Map<string, number>();
  private freePlayerSlots: number[] = [];
  private nextPlayerSlot = 0;
  private shapeSlots = new Map<number, number>();
  private freeShapeSlots: number[] = [];
  private nextShapeSlot = 0;
  private nextShapeId = 1;
  private nextBulletId = 1;
  private nextBotId = 1;

  constructor(
    botCount = 6,
    maxPlayers = 50,
    maxAdminScore = 1_000_000,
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
    for (let i = 0; i < MAX_SHAPES; i++) this.createShape(this.randomSides());
    this.setBotCount(botCount);
  }

  private randomSides(): number {
    const r = Math.random();
    return r < 0.65 ? 4 : r < 0.9 ? 3 : 5;
  }

  get playerList(): DiepPlayer[] {
    const list: DiepPlayer[] = [];
    this.players.values.forEach((player) => list.push(player));
    return list;
  }

  get shapeList(): DiepShape[] {
    const list: DiepShape[] = [];
    this.shapes.values.forEach((shape) => list.push(shape));
    return list;
  }

  getPlayer(id: string | undefined): DiepPlayer | null {
    if (!id) return null;
    const slot = this.playerSlots.get(id);
    return slot === undefined ? null : this.players.getIdx(slot) as DiepPlayer;
  }

  private createPlayer(id: string, name: string, color: string, isBot: boolean): DiepPlayer {
    const player = new DiepPlayer(id, name, color, isBot);
    const slot = this.freePlayerSlots.pop() ?? this.nextPlayerSlot++;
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
      this.freePlayerSlots.push(slot);
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        if (this.bullets[i].ownerId === bot.id) this.bullets.splice(i, 1);
      }
    }
    while (bots.length < target) {
      const id = this.nextBotId++;
      const bot = this.createPlayer(
        `db${id}`,
        `Tank ${id}`,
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
    bot.shoot = false;
    bot.respawnAt = Date.now();
    this.fire("player:bot:evicted", { id: bot.id, name: bot.name, score: bot.score });
    this.logger.info("player:bot:evicted", bot.name, bot.score);
    return true;
  }

  makeRoomForHuman(): boolean {
    if (this.activePlayerCount() < this.maxPlayers) return true;
    return this.evictHighestScoreBot() && this.activePlayerCount() < this.maxPlayers;
  }

  join(id: string, rawName: string): DiepPlayer | null {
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
    const player = this.createPlayer(
      id,
      name,
      COLORS[Math.floor(Math.random() * COLORS.length)],
      false,
    );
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
    this.freePlayerSlots.push(slot);
    this.fire("player:leave", { id, name: player.name });
    this.logger.info("player:leave", player.name);
  }

  setInput(id: string, moveX: number, moveY: number, aimX: number, aimY: number, shoot: boolean): void {
    const player = this.getPlayer(id);
    if (
      !player?.alive || ![moveX, moveY, aimX, aimY].every(Number.isFinite)
    ) return;
    const magnitude = Math.hypot(moveX, moveY);
    player.moveX = magnitude > 1 ? moveX / magnitude : moveX;
    player.moveY = magnitude > 1 ? moveY / magnitude : moveY;
    player.aimX = clamp(aimX, 0, DIEP_WORLD.width);
    player.aimY = clamp(aimY, 0, DIEP_WORLD.height);
    player.shoot = shoot;
  }

  setSpectating(id: string, spectating: boolean): void {
    const player = this.getPlayer(id);
    if (!player) return;
    player.spectating = spectating;
    if (spectating) {
      player.moveX = 0;
      player.moveY = 0;
      player.shoot = false;
    }
  }

  setPlayerMass(id: string, mass: number): number | null {
    if (!Number.isFinite(mass) || mass < 0 || mass > this.maxAdminScore) return null;
    const player = this.getPlayer(id);
    if (!player?.alive) return null;
    const previous = player.score;
    player.score = Math.round(mass);
    player.level = clamp(1 + Math.floor(player.score / 100), 1, 45);
    return previous;
  }

  killPlayer(id: string, killerName = "an admin"): boolean {
    const player = this.getPlayer(id);
    if (!player?.alive) return false;
    this.kill(player, null, killerName);
    return true;
  }

  respawn(id: string): boolean {
    const player = this.getPlayer(id);
    if (!player || player.alive) return false;
    this.respawnPlayer(player);
    this.fire("player:respawn", { id });
    return true;
  }

  private respawnPlayer(player: DiepPlayer): void {
    player.alive = true;
    player.respawnAt = 0;
    player.spectating = false;
    player.x = random(250, DIEP_WORLD.width - 250);
    player.y = random(250, DIEP_WORLD.height - 250);
    player.moveX = 0;
    player.moveY = 0;
    player.aimX = player.x + 100;
    player.aimY = player.y;
    player.angle = 0;
    player.health = 100;
    player.score = 0;
    player.level = 1;
    player.reload = 0;
    player.shoot = false;
  }

  private createShape(sides: number): DiepShape {
    const radius = sides === 3 ? 27 : sides === 5 ? 35 : 22;
    const health = sides === 3 ? 65 : sides === 5 ? 140 : 32;
    const score = sides === 3 ? 25 : sides === 5 ? 60 : 10;
    const shape: DiepShape = {
      id: this.nextShapeId++,
      x: random(80, DIEP_WORLD.width - 80),
      y: random(80, DIEP_WORLD.height - 80),
      sides,
      radius,
      health,
      maxHealth: health,
      color: sides === 3 ? "#f5d65b" : sides === 5 ? "#e68cff" : "#7ce6b2",
      score,
    };
    const slot = this.freeShapeSlots.pop() ?? this.nextShapeSlot++;
    this.shapes.setIdx(slot, shape);
    this.shapeSlots.set(shape.id, slot);
    return shape;
  }

  private removeShape(id: number): void {
    const slot = this.shapeSlots.get(id);
    if (slot === undefined) return;
    this.shapes.removeIdx(slot);
    this.shapeSlots.delete(id);
    this.freeShapeSlots.push(slot);
  }

  private shoot(player: DiepPlayer): void {
    if (this.bullets.length >= MAX_BULLETS) return;
    const angle = Math.atan2(player.aimY - player.y, player.aimX - player.x);
    player.angle = angle;
    const barrel = player.radius + 13;
    const bulletSpeed = 690;
    this.bullets.push({
      id: this.nextBulletId++,
      ownerId: player.id,
      x: player.x + Math.cos(angle) * barrel,
      y: player.y + Math.sin(angle) * barrel,
      vx: Math.cos(angle) * bulletSpeed,
      vy: Math.sin(angle) * bulletSpeed,
      damage: 18 + Math.floor(player.level / 4) * 2,
      life: 1.5,
      radius: 7,
      color: player.color,
    });
    player.reload = Math.max(0.13, 0.38 - player.level * 0.003);
  }

  private thinkBot(player: DiepPlayer, now: number): void {
    if (now - player.lastThink < 350) return;
    player.lastThink = now;
    const enemy = this.playerList.reduce<DiepPlayer | null>((best, candidate) => {
      if (!candidate.alive || candidate.id === player.id) return best;
      const d = distance(player, candidate);
      // Only break from farming for an immediate nearby threat.
      if (d > 520) return best;
      return !best || d < distance(player, best) ? candidate : best;
    }, null);
    if (enemy) {
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      const leadTime = Math.min(0.7, d / 690);
      const enemySpeed = 250;
      player.aimX = enemy.x + enemy.moveX * enemySpeed * leadTime;
      player.aimY = enemy.y + enemy.moveY * enemySpeed * leadTime;
      player.shoot = d < 1350;
      if (d < 260) {
        if (d < 1) {
          const seed = [...player.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
          const side = player.id < enemy.id ? -1 : 1;
          const angle = seed % 628 / 100;
          player.moveX = Math.cos(angle) * side;
          player.moveY = Math.sin(angle) * side;
        } else {
          player.moveX = -dx / d;
          player.moveY = -dy / d;
        }
      } else if (d > 560) {
        player.moveX = dx / d;
        player.moveY = dy / d;
      } else {
        const side = player.id.charCodeAt(player.id.length - 1) % 2 ? 1 : -1;
        player.moveX = -dy / d * side;
        player.moveY = dx / d * side;
      }
      return;
    }

    const target = this.shapeList.reduce<DiepShape | null>((best, shape) => {
      if (!best || distance(player, shape) < distance(player, best)) return shape;
      return best;
    }, null);
    if (!target) return;
    player.aimX = target.x;
    player.aimY = target.y;
    const d = distance(player, target);
    player.moveX = d > 320 ? (target.x - player.x) / d : 0;
    player.moveY = d > 320 ? (target.y - player.y) / d : 0;
    player.shoot = d < 850;
  }

  private movePlayers(now: number, dt: number): void {
    for (const player of this.playerList) {
      if (!player.alive) {
        if (
          player.isBot && now >= player.respawnAt &&
          this.activePlayerCount() < this.maxPlayers
        ) this.respawnPlayer(player);
        continue;
      }
      if (player.isBot) this.thinkBot(player, now);
      if (!player.spectating) {
        // Tank progression increases firepower/size, not at the cost of
        // becoming nearly immobile at high levels.
        const speed = 250;
        const nextX = player.x + player.moveX * speed * dt;
        const nextY = player.y + player.moveY * speed * dt;
        const min = player.radius;
        const maxX = DIEP_WORLD.width - player.radius;
        const maxY = DIEP_WORLD.height - player.radius;
        player.x = clamp(nextX, min, maxX);
        player.y = clamp(nextY, min, maxY);
        if (player.isBot) {
          // A bot retreating from an enemy at a corner can aim out of bounds
          // on both axes. Clamping then cancels all movement; bounce those
          // components back into the arena so the bot can escape the corner.
          if (nextX < min || nextX > maxX) player.moveX *= -1;
          if (nextY < min || nextY > maxY) player.moveY *= -1;
        }
        const dx = player.aimX - player.x;
        const dy = player.aimY - player.y;
        if (Math.hypot(dx, dy) > 0.1) player.angle = Math.atan2(dy, dx);
        player.reload = Math.max(0, player.reload - dt);
        if (player.shoot && player.reload === 0) this.shoot(player);
      }
    }
  }

  private moveBullets(dt: number): void {
    const shapes = this.shapeList;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const bullet = this.bullets[i];
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (
        bullet.life <= 0 || bullet.x < 0 || bullet.y < 0 ||
        bullet.x > DIEP_WORLD.width || bullet.y > DIEP_WORLD.height
      ) {
        this.bullets.splice(i, 1);
        continue;
      }
      let hit = false;
      for (const shape of shapes) {
        if (distance(bullet, shape) > bullet.radius + shape.radius) continue;
        shape.health -= bullet.damage;
        this.bullets.splice(i, 1);
        hit = true;
        if (shape.health <= 0) {
          this.removeShape(shape.id);
          const owner = this.getPlayer(bullet.ownerId);
          if (owner?.alive) {
            owner.score += shape.score;
            owner.level = clamp(1 + Math.floor(owner.score / 100), 1, 45);
          }
          this.createShape(shape.sides);
        }
        break;
      }
      if (hit) continue;
      for (const player of this.playerList) {
        if (!player.alive || player.id === bullet.ownerId) continue;
        if (distance(bullet, player) > bullet.radius + player.radius) continue;
        player.health -= bullet.damage;
        this.bullets.splice(i, 1);
        if (player.health <= 0) {
          const killer = this.getPlayer(bullet.ownerId);
          this.kill(player, killer);
          if (killer?.alive) {
            killer.score += 50;
            killer.level = clamp(1 + Math.floor(killer.score / 100), 1, 45);
          }
        }
        break;
      }
    }
  }

  private kill(
    player: DiepPlayer,
    killer: DiepPlayer | null,
    killerNameOverride?: string,
  ): void {
    if (!player.alive) return;
    player.alive = false;
    player.respawnAt = player.isBot ? Date.now() + 3000 : Infinity;
    player.shoot = false;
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
    this.movePlayers(now, safeDt);
    this.moveBullets(safeDt);
  }

  private fire(name: string, payload: unknown): void {
    this.room.emit(name, payload).catch(() => {});
  }

  snapshot(): DiepState {
    const players = this.playerList.filter((player) => player.alive).map((player) => ({
      id: player.id,
      name: player.name,
      color: player.color,
      isBot: player.isBot,
      x: Math.round(player.x),
      y: Math.round(player.y),
      angle: player.angle,
      radius: player.radius,
      health: Math.max(0, Math.round(player.health)),
      score: player.score,
      level: player.level,
    }));
    return {
      type: "diepState",
      tick: this.tick,
      world: DIEP_WORLD,
      players,
      shapes: this.shapeList.map((shape) => ({ ...shape })),
      bullets: this.bullets.map(({ id, ownerId, x, y, radius, color }) => ({
        id,
        ownerId,
        x: Math.round(x),
        y: Math.round(y),
        radius,
        color,
      })),
      leaderboard: players
        .map(({ id, name, score, level, isBot }) => ({ id, name, score, level, isBot }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10),
    };
  }

  stats() {
    return {
      players: this.playerList.filter((player) => player.alive && !player.isBot).length,
      bots: this.playerList.filter((player) => player.alive && player.isBot).length,
      shapes: this.shapes.length,
      bullets: this.bullets.length,
      tick: this.tick,
    };
  }
}
