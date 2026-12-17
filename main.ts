/**
 * Arcade server — Agar.io and Slither.io over Deno HTTP + WebSockets.
 *
 * HTTP routes are declared with lib/Router.ts (served through Deno.serve so
 * the same endpoint can do WebSocket upgrades).
 * Game state/events use the project's vector and ddrm libraries. Settings
 * come from config.toml.
 */
import { router, type IRouter } from "./lib/Router.ts";
import { GameWorld, fire, unwrap } from "./game/state.ts";
import { SlitherWorld } from "./game/slither.ts";
import { DiepWorld } from "./game/diepio.ts";
import { config, isDebugLogging } from "./config.ts";
import { Logger } from "./lib/std/ddrm/logger.ts";
import { uniqueStore } from "./lib/std/ddrm/core/utils/common.ts";
import { configureLogging } from "./logging.ts";

import homeHtml from "./public/home.html" with { type: "text" };
import indexHtml from "./public/index.html" with { type: "text" };
import bundleJs from "./public/bundle.js" with { type: "text" };
import styleCss from "./public/style.css" with { type: "text" };
import slitherHtml from "./public/slither.html" with { type: "text" };
import slitherBundleJs from "./public/slither.bundle.js" with { type: "text" };
import slitherStyleCss from "./public/slither.css" with { type: "text" };
import diepioHtml from "./public/diepio.html" with { type: "text" };
import diepioBundleJs from "./public/diepio.bundle.js" with { type: "text" };
import diepioStyleCss from "./public/diepio.css" with { type: "text" };
import manifestText from "./public/manifest.webmanifest" with { type: "text" };
import pwaJs from "./public/pwa.js" with { type: "text" };
import serviceWorkerJs from "./public/sw.js" with { type: "text" };
import appIcon192Base64 from "./public/icons/icon-192.png.base64" with { type: "text" };
import appIcon512Base64 from "./public/icons/icon-512.png.base64" with { type: "text" };

configureLogging(config.logging.level);
const logger = new Logger("Server");
const eventLogger = new Logger("Events");
const appIcon192 = Uint8Array.from(atob(appIcon192Base64), (char) => char.charCodeAt(0));
const appIcon512 = Uint8Array.from(atob(appIcon512Base64), (char) => char.charCodeAt(0));

interface Client {
  id: string;
  socket: WebSocket;
  lobby: GameWorld;
  playerId?: string;
  admin: boolean;
  adminNonce: string;
  adminFailures: number;
  lastChatAt: number;
  lastDebugPingAt: number;
  spectating: boolean;
}

const clients = new Map<string, Client>();
let clientCounter = 0;

export const lobbies = new Map<string, GameWorld>();

function send(client: Client, message: unknown): void {
  if (client.socket.readyState === WebSocket.OPEN) {
    client.socket.send(JSON.stringify(message));
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function createAdminNonce(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

async function verifyAdminProof(nonce: string, proof: string): Promise<boolean> {
  if (!config.admin.password) return false;
  const signature = hexToBytes(proof);
  const nonceBytes = hexToBytes(nonce);
  if (!signature || !nonceBytes) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(config.admin.password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return await crypto.subtle.verify("HMAC", key, signature, nonceBytes);
}

function commandResult(
  client: Client,
  ok: boolean,
  message: string,
  spectate?: { id: string; name: string } | null,
): void {
  send(client, {
    type: "commandResult",
    ok,
    message,
    admin: client.admin,
    ...(spectate !== undefined ? { spectate } : {}),
  });
}

function canonicalCommandName(name: string): string {
  return name.trim().replace(/_/g, " ").replace(/\s+/g, " ").toLowerCase();
}

/** Match literal names first, then treat underscores and spaces as equivalent separators. */
export function matchPlayerNames<T extends { name: string }>(
  players: T[],
  requestedName: string,
): T[] {
  const requested = requestedName.trim().toLowerCase();
  const exact = players.filter((player) => player.name.toLowerCase() === requested);
  if (exact.length > 0) return exact;
  const canonical = canonicalCommandName(requestedName);
  return players.filter((player) => canonicalCommandName(player.name) === canonical);
}

function setSpectating(
  client: Client,
  target: { id: string; name: string } | null,
): void {
  client.spectating = target !== null;
  if (client.playerId) client.lobby.setDirection(client.playerId, 0, 0);
  commandResult(
    client,
    true,
    target ? `Now spectating ${target.name}.` : "Spectating stopped.",
    target,
  );
  logger.info("spectate", {
    clientId: client.id,
    lobby: client.lobby.name,
    target: target?.name ?? "off",
  });
}

function broadcastChat(world: GameWorld, message: Record<string, unknown>): void {
  for (const client of clients.values()) {
    if (client.lobby === world) send(client, message);
  }
}

export function createChatMessage(
  client: Client,
  rawText: string,
  now = Date.now(),
): Record<string, unknown> | null {
  if (!client.playerId || now - client.lastChatAt < 650) return null;
  const player = client.lobby.getPlayer(client.playerId);
  if (!player) return null;
  const text = rawText.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180);
  if (!text) return null;
  client.lastChatAt = now;
  return {
    type: "chat",
    id: player.id,
    name: player.name,
    color: player.color,
    text,
    time: now,
  };
}

function systemChat(world: GameWorld, text: string): void {
  broadcastChat(world, {
    type: "chat",
    id: "system",
    name: "Lobby",
    color: "#78909c",
    text,
    system: true,
    time: Date.now(),
  });
}

export function handleAdminCommand(client: Client, raw: string): void {
  const command = raw.trim();
  const spectateMatch = command.match(/^\/?(?:spectate|spec)(?:\s+(.+))?$/i);
  if (spectateMatch) {
    const requestedName = spectateMatch[1]?.trim();
    if (!requestedName || /^(off|stop|me)$/i.test(requestedName)) {
      setSpectating(client, null);
      return;
    }
    if (requestedName.toLowerCase() === "@r") {
      const living = client.lobby.playerList.filter((player) => player.alive);
      const others = living.filter((player) => player.id !== client.playerId);
      const candidates = others.length > 0 ? others : living;
      if (candidates.length === 0) {
        commandResult(client, false, "No living players to spectate.");
        return;
      }
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      setSpectating(client, { id: target.id, name: target.name });
      return;
    }
    const matches = matchPlayerNames(
      client.lobby.playerList.filter((player) => player.alive),
      requestedName,
    );
    if (matches.length === 0) {
      commandResult(
        client,
        false,
        `No living player named '${requestedName}' in this lobby.`,
      );
      return;
    }
    if (matches.length > 1) {
      commandResult(
        client,
        false,
        `More than one living player is named '${requestedName}'.`,
      );
      return;
    }
    const target = matches[0];
    setSpectating(client, { id: target.id, name: target.name });
    return;
  }
  if (/^\/?admin\s+logout$/i.test(command)) {
    if (!client.admin) {
      commandResult(client, false, "Admin mode is not active.");
      return;
    }
    client.admin = false;
    logger.info("admin logout", { clientId: client.id, lobby: client.lobby.name });
    commandResult(client, true, "Admin mode disabled.");
    return;
  }
  const broadcastMatch = command.match(/^\/?(?:broadcast|b)(?:\s+([\s\S]*))?$/i);
  if (broadcastMatch) {
    if (!client.admin) {
      commandResult(client, false, "Authenticate first in /admin.");
      return;
    }
    const text = (broadcastMatch[1] ?? "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 180);
    if (!text) {
      commandResult(client, false, "Usage: /broadcast <message> (alias: /b <message>)");
      return;
    }
    systemChat(client.lobby, `📢 Broadcast: ${text}`);
    commandResult(client, true, "Broadcast sent to this lobby.");
    logger.info("admin broadcast", { clientId: client.id, lobby: client.lobby.name });
    return;
  }
  if (/^\/?help$/i.test(command)) {
    commandResult(
      client,
      true,
      client.admin
        ? "Commands: /mass set <player name> <total mass>, /kill <name|@r>, /spectate (/spec) <name|@r>, /broadcast (/b) <message>, /admin logout"
        : "Public command: /spectate (/spec) <name|@r>. Authenticate using the admin panel at /admin.",
    );
    return;
  }
  if (!client.admin) {
    commandResult(client, false, "Authenticate first in /admin.");
    return;
  }

  const killMatch = command.match(/^\/?kill(?:\s+([\s\S]*))?$/i);
  if (killMatch) {
    const requested = (killMatch[1] ?? "").trim();
    if (!requested) {
      commandResult(client, false, "Usage: /kill <player name|@r>");
      return;
    }
    const living = client.lobby.playerList.filter((player) => player.alive);
    const others = living.filter((player) => player.id !== client.playerId);
    const matches = requested.toLowerCase() === "@r"
      ? (others.length ? others : living)
      : matchPlayerNames(living, requested);
    if (!matches.length) {
      commandResult(client, false, requested.toLowerCase() === "@r"
        ? "No living players to kill."
        : `No living player named '${requested}' in this lobby.`);
      return;
    }
    if (matches.length > 1 && requested.toLowerCase() !== "@r") {
      commandResult(client, false, `More than one living player is named '${requested}'.`);
      return;
    }
    const target = requested.toLowerCase() === "@r"
      ? matches[Math.floor(Math.random() * matches.length)]
      : matches[0];
    const killerName = client.playerId
      ? client.lobby.getPlayer(client.playerId)?.name ?? "Admin"
      : "Admin";
    if (!client.lobby.killPlayer(target.id, killerName)) {
      commandResult(client, false, `Could not kill ${target.name}.`);
      return;
    }
    commandResult(client, true, `💀 ${target.name} was eliminated.`);
    logger.info("admin kill", { clientId: client.id, lobby: client.lobby.name, target: target.name });
    return;
  }

  const match = command.match(/^\/?mass\s+set\s+(.+)\s+([0-9]+(?:\.[0-9]+)?)$/i);
  if (!match) {
    commandResult(client, false, "Usage: /mass set <player name> <number>");
    return;
  }

  const playerName = match[1].trim();
  const mass = Number(match[2]);
  if (!Number.isFinite(mass) || mass < 1 || mass > config.agario.max_admin_mass) {
    commandResult(
      client,
      false,
      `Mass must be between 1 and ${config.agario.max_admin_mass.toLocaleString("en-US")}.`,
    );
    return;
  }
  const matches = matchPlayerNames(
    client.lobby.playerList.filter((player) => player.alive),
    playerName,
  );
  if (matches.length === 0) {
    commandResult(client, false, `No living player named '${playerName}' in this lobby.`);
    return;
  }
  if (matches.length > 1) {
    commandResult(client, false, `More than one living player is named '${playerName}'.`);
    return;
  }

  const player = matches[0];
  if (mass < player.cellCount) {
    commandResult(
      client,
      false,
      `Mass must be at least ${player.cellCount} for this player's current cells.`,
    );
    return;
  }
  const previousMass = client.lobby.setPlayerMass(player.id, mass);
  if (previousMass === null) {
    commandResult(client, false, "Could not change mass for that player.");
    return;
  }
  logger.info("admin mass set", {
    clientId: client.id,
    lobby: client.lobby.name,
    player: player.name,
    from: Math.round(previousMass),
    to: Math.round(player.mass),
  });
  commandResult(
    client,
    true,
    `Set ${player.name}'s total mass to ${Math.round(player.mass)}.`,
  );
}

/** Every listener gets logging through lib/std/ddrm/logger.ts. */
function wireLobby(world: GameWorld): void {
  const emitter = world.emitter;
  const tag = world.name;
  const debug = (event: string, data: unknown): void => {
    if (isDebugLogging) eventLogger.debug(`[${tag}] ${event}`, data);
  };

  emitter.on("child::state:ready", (data: unknown) => {
    const state = unwrap<{ tick?: number }>(data);
    debug("state:ready", { tick: state?.tick });
    const text = typeof state === "string" ? state : JSON.stringify(state);
    for (const client of clients.values()) {
      if (client.lobby === world && client.socket.readyState === WebSocket.OPEN) {
        client.socket.send(text);
      }
    }
  });

  emitter.on("child::player:join", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string }>(data);
    if (config.agario.enabled === "dynamic") {
      const botCount = config.lobbies.find((lobby) => lobby.name === tag)?.bots_per_lobby ?? 0;
      world.setBotCount(botCount);
    }
    eventLogger.info(`[${tag}] player:join`, name);
    systemChat(world, `${name} joined the lobby.`);
  });

  emitter.on("child::player:leave", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string }>(data);
    if (
      config.agario.enabled === "dynamic" &&
      ![...clients.values()].some((client) => client.lobby === world)
    ) {
      world.setBotCount(0);
    }
    eventLogger.info(`[${tag}] player:leave`, name);
    systemChat(world, `${name} left the lobby.`);
  });

  emitter.on("child::player:bot:evicted", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string; mass: number }>(data);
    eventLogger.info(`[${tag}] bot:evicted`, name);
    systemChat(world, `${name} was removed to make room for a player.`);
  });

  emitter.on("child::player:died", (data: unknown) => {
    const { victim, victimName, killerName } = unwrap<{
      victim: string;
      victimName: string;
      killer: string;
      killerName: string;
    }>(data);
    eventLogger.info(`[${tag}] player:died`, `${victim} <- ${killerName}`);
    systemChat(world, `${victimName} was eaten by ${killerName}.`);
    for (const client of clients.values()) {
      if (client.lobby === world && client.playerId === victim) {
        send(client, { type: "death", killer: killerName });
      }
    }
  });

  for (
    const event of [
      "player:respawn",
      "player:split",
      "player:eject",
      "player:pop",
      "player:eat",
      "player:drop",
      "player:admin:mass",
      "player:bot:evicted",
    ]
  ) {
    emitter.on(`child::${event}`, (data: unknown) => debug(event, data));
  }
}

if (config.agario.enabled !== false) {
  for (const lobbyConfig of config.lobbies) {
    const world = new GameWorld(
      config.agario.enabled === "dynamic" ? 0 : lobbyConfig.bots_per_lobby,
      lobbyConfig.max_players_per_lobby,
      lobbyConfig.name,
      lobbyConfig.death_mass_drop_percent,
      config.agario.max_admin_mass,
      config.bots.starting_size_divisor,
    );
    lobbies.set(world.name, world);
    wireLobby(world);
  }
}

export interface SlitherClient {
  id: string;
  socket: WebSocket;
  arena: string;
  world: SlitherWorld;
  playerId?: string;
  admin: boolean;
  adminNonce: string;
  adminFailures: number;
  lastChatAt: number;
  lastDebugPingAt: number;
  spectating: boolean;
}
const slitherClients = new Map<string, SlitherClient>();
let slitherClientCounter = 0;
export const slitherArenas = new Map<string, SlitherWorld>();

function wireSlitherWorld(arenaName: string, world: SlitherWorld): void {
  world.emitter.on("child::state:ready", (data: unknown) => {
    const state = unwrap(data);
    for (const client of slitherClients.values()) {
      if (client.world === world) sendSlither(client, state);
    }
  });
  world.emitter.on("child::player:join", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string }>(data);
    if (config.slitherio.enabled === "dynamic") {
      const botCount = config.slitherio.arenas.find((arena) => arena.name === arenaName)?.bots ?? 0;
      world.setBotCount(botCount);
    }
    eventLogger.info(`[slitherio/${arenaName}] player:join`, name);
    broadcastSlitherChat(world, `${name} joined the lobby.`);
  });
  world.emitter.on("child::player:leave", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string }>(data);
    if (
      config.slitherio.enabled === "dynamic" &&
      ![...slitherClients.values()].some((client) => client.world === world)
    ) {
      world.setBotCount(0);
    }
    eventLogger.info(`[slitherio/${arenaName}] player:leave`, name);
    broadcastSlitherChat(world, `${name} left the lobby.`);
  });
  world.emitter.on("child::player:bot:evicted", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string; score: number }>(data);
    eventLogger.info(`[slitherio/${arenaName}] bot:evicted`, name);
    broadcastSlitherChat(world, `${name} was removed to make room for a player.`);
  });
  world.emitter.on("child::player:died", (data: unknown) => {
    const { id, name, killerName } = unwrap<{
      id: string;
      name: string;
      killerName: string;
    }>(data);
    eventLogger.info(`[slitherio/${arenaName}] player:died`, `${id} <- ${killerName}`);
    const client = slitherClients.get(id);
    if (client?.world === world) sendSlither(client, { type: "death", killer: killerName });
    broadcastSlitherChat(world, `${name} was eaten by ${killerName}.`);
  });
}

if (config.slitherio.enabled !== false) {
  for (const arena of config.slitherio.arenas) {
    const world = new SlitherWorld(
      config.slitherio.enabled === "dynamic" ? 0 : arena.bots,
      arena.max_players,
      config.slitherio.max_admin_score,
      config.bots.starting_size_divisor,
    );
    slitherArenas.set(arena.name, world);
    wireSlitherWorld(arena.name, world);
  }
}
export const slitherWorld = slitherArenas.get(config.slitherio.default_arena)!;

function sendSlither(client: SlitherClient, message: unknown): void {
  if (client.socket.readyState === WebSocket.OPEN) {
    client.socket.send(JSON.stringify(message));
  }
}

function broadcastSlitherChat(world: SlitherWorld, text: string): void {
  const message = {
    type: "chat",
    id: "system",
    name: "Lobby",
    text,
    system: true,
    color: "#78909c",
    time: Date.now(),
  };
  for (const client of slitherClients.values()) {
    if (client.world === world) sendSlither(client, message);
  }
}

function slitherCommandResult(
  client: SlitherClient,
  ok: boolean,
  message: string,
  spectate?: { id: string; name: string } | null,
): void {
  sendSlither(client, {
    type: "commandResult",
    ok,
    message,
    admin: client.admin,
    ...(spectate !== undefined ? { spectate } : {}),
  });
}

function setSlitherSpectating(
  client: SlitherClient,
  target: { id: string; name: string } | null,
): void {
  client.spectating = target !== null;
  if (client.playerId) client.world.setSpectating(client.playerId, client.spectating);
  slitherCommandResult(
    client,
    true,
    target ? `Now spectating ${target.name}.` : "Spectating stopped.",
    target,
  );
  logger.info("Slither/spectate", client.id, target?.name ?? "off");
}

export function handleSlitherCommand(client: SlitherClient, raw: string): void {
  const command = raw.trim();
  const world = client.world;
  const spectateMatch = command.match(/^\/?(?:spectate|spec)(?:\s+(.+))?$/i);
  if (spectateMatch) {
    const requested = spectateMatch[1]?.trim();
    if (!requested || /^(off|stop|me)$/i.test(requested)) {
      setSlitherSpectating(client, null);
      return;
    }
    let candidates = world.playerList.filter((player) => player.alive);
    if (requested.toLowerCase() === "@r") {
      const others = candidates.filter((player) => player.id !== client.playerId);
      if (others.length) candidates = others;
    } else {
      candidates = matchPlayerNames(candidates, requested);
    }
    if (!candidates.length) {
      slitherCommandResult(
        client,
        false,
        requested.toLowerCase() === "@r"
          ? "No living players to spectate."
          : `No living player named '${requested}' in this lobby.`,
      );
      return;
    }
    if (requested.toLowerCase() !== "@r" && candidates.length > 1) {
      slitherCommandResult(client, false, `More than one living player is named '${requested}'.`);
      return;
    }
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    setSlitherSpectating(client, { id: target.id, name: target.name });
    return;
  }
  if (/^\/?admin\s+logout$/i.test(command)) {
    if (!client.admin) {
      slitherCommandResult(client, false, "Admin mode is not active.");
      return;
    }
    client.admin = false;
    slitherCommandResult(client, true, "Admin mode disabled.");
    logger.info("Slither/admin logout", client.id);
    return;
  }
  const broadcastMatch = command.match(/^\/?(?:broadcast|b)(?:\s+([\s\S]*))?$/i);
  if (broadcastMatch) {
    if (!client.admin) {
      slitherCommandResult(client, false, "Authenticate first at /slitherio/admin.");
      return;
    }
    const text = (broadcastMatch[1] ?? "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 180);
    if (!text) {
      slitherCommandResult(client, false, "Usage: /broadcast <message> (alias: /b <message>)");
      return;
    }
    broadcastSlitherChat(world, `📢 Broadcast: ${text}`);
    slitherCommandResult(client, true, "Broadcast sent to this arena.");
    logger.info("Slither/admin broadcast", client.id, client.arena);
    return;
  }
  if (/^\/?help$/i.test(command)) {
    slitherCommandResult(
      client,
      true,
      client.admin
        ? "Commands: /mass set <player name> <score>, /kill <name|@r>, /spectate (/spec) <name|@r>, /broadcast (/b) <message>, /admin logout"
        : "Public command: /spectate (/spec) <name|@r>. Authenticate at /slitherio/admin.",
    );
    return;
  }
  if (!client.admin) {
    slitherCommandResult(client, false, "Authenticate first at /slitherio/admin.");
    return;
  }
  const killMatch = command.match(/^\/?kill(?:\s+([\s\S]*))?$/i);
  if (killMatch) {
    const requested = (killMatch[1] ?? "").trim();
    if (!requested) {
      slitherCommandResult(client, false, "Usage: /kill <player name|@r>");
      return;
    }
    const living = world.playerList.filter((player) => player.alive);
    const others = living.filter((player) => player.id !== client.playerId);
    const matches = requested.toLowerCase() === "@r"
      ? (others.length ? others : living)
      : matchPlayerNames(living, requested);
    if (!matches.length) {
      slitherCommandResult(client, false, requested.toLowerCase() === "@r"
        ? "No living players to kill."
        : `No living player named '${requested}' in this arena.`);
      return;
    }
    if (matches.length > 1 && requested.toLowerCase() !== "@r") {
      slitherCommandResult(client, false, `More than one living player is named '${requested}'.`);
      return;
    }
    const target = requested.toLowerCase() === "@r"
      ? matches[Math.floor(Math.random() * matches.length)]
      : matches[0];
    const killerName = client.playerId
      ? world.getPlayer(client.playerId)?.name ?? "Admin"
      : "Admin";
    if (!world.killPlayer(target.id, killerName)) {
      slitherCommandResult(client, false, `Could not kill ${target.name}.`);
      return;
    }
    slitherCommandResult(client, true, `💀 ${target.name} was eliminated.`);
    logger.info("Slither/admin kill", client.id, client.arena, target.name);
    return;
  }
  const match = command.match(/^\/?mass\s+set\s+(.+)\s+([0-9]+(?:\.[0-9]+)?)$/i);
  if (!match) {
    slitherCommandResult(client, false, "Usage: /mass set <player name> <score>");
    return;
  }
  const name = match[1].trim();
  const score = Number(match[2]);
  if (!Number.isFinite(score) || score < 0 || score > config.slitherio.max_admin_score) {
    slitherCommandResult(
      client,
      false,
      `Score must be between 0 and ${config.slitherio.max_admin_score.toLocaleString("en-US")}.`,
    );
    return;
  }
  const matches = matchPlayerNames(
    world.playerList.filter((player) => player.alive),
    name,
  );
  if (!matches.length) {
    slitherCommandResult(client, false, `No living snake named '${name}'.`);
    return;
  }
  if (matches.length > 1) {
    slitherCommandResult(client, false, `More than one living snake is named '${name}'.`);
    return;
  }
  const player = matches[0];
  const previous = world.setPlayerMass(player.id, score);
  if (previous === null) {
    slitherCommandResult(client, false, "Could not change that snake's score.");
    return;
  }
  logger.info("Slither/admin mass set", client.id, player.name, previous, score);
  slitherCommandResult(client, true, `Set ${player.name}'s score to ${Math.round(score)}.`);
}

function createSlitherChatMessage(client: SlitherClient, raw: string): Record<string, unknown> | null {
  if (!client.playerId || Date.now() - client.lastChatAt < 650) return null;
  const player = client.world.getPlayer(client.playerId);
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180);
  if (!player?.alive || !text) return null;
  client.lastChatAt = Date.now();
  return {
    type: "chat",
    id: player.id,
    name: player.name,
    color: player.color,
    text,
    time: client.lastChatAt,
  };
}

function attachSlitherSocket(socket: WebSocket, arenaName: string): void {
  const world = slitherArenas.get(arenaName) ??
    slitherArenas.get(config.slitherio.default_arena)!;
  const client: SlitherClient = {
    id: `s${++slitherClientCounter}`,
    socket,
    arena: world === slitherArenas.get(arenaName) ? arenaName : config.slitherio.default_arena,
    world,
    admin: false,
    adminNonce: createAdminNonce(),
    adminFailures: 0,
    lastChatAt: 0,
    lastDebugPingAt: 0,
    spectating: false,
  };
  slitherClients.set(client.id, client);
  if (config.slitherio.enabled === "dynamic") {
    const botCount = config.slitherio.arenas.find((entry) => entry.name === client.arena)?.bots ?? 0;
    world.setBotCount(botCount);
  }
  sendSlither(client, { type: "welcome", id: client.id, arena: client.arena });
  sendSlither(client, { type: "adminChallenge", nonce: client.adminNonce });

  socket.onmessage = async (event) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (msg.type === "debugPing") {
      const id = Number(msg.id);
      const now = Date.now();
      if (Number.isSafeInteger(id) && now - client.lastDebugPingAt >= 250) {
        client.lastDebugPingAt = now;
        sendSlither(client, { type: "debugPong", id });
      }
      return;
    }
    if (msg.type === "join") {
      const player = world.join(client.id, String(msg.name ?? "Anon"));
      if (!player) {
        sendSlither(client, {
          type: "error",
          message: `Slither arena '${client.arena}' is full (${world.maxPlayers} players).`,
        });
        return;
      }
      client.playerId = player.id;
      client.spectating = false;
      sendSlither(client, {
        type: "joined",
        player: { id: player.id, name: player.name, color: player.color },
      });
    } else if (msg.type === "adminAuth") {
      const nonce = client.adminNonce;
      client.adminNonce = createAdminNonce();
      sendSlither(client, { type: "adminChallenge", nonce: client.adminNonce });
      client.admin = false;
      if (!config.admin.password) {
        sendSlither(client, {
          type: "adminAuthResult",
          ok: false,
          admin: false,
          message: "Admin mode is disabled; configure [admin].password.",
        });
        return;
      }
      let verified = false;
      try {
        verified = await verifyAdminProof(nonce, String(msg.proof ?? ""));
      } catch {
        verified = false;
      }
      if (!verified) {
        client.adminFailures++;
        sendSlither(client, {
          type: "adminAuthResult",
          ok: false,
          admin: false,
          message: "Incorrect password.",
        });
        logger.warn("Slither/admin auth failed", client.id, client.adminFailures);
        if (client.adminFailures >= 5) socket.close(1008, "Too many admin auth failures");
        return;
      }
      client.admin = true;
      client.adminFailures = 0;
      sendSlither(client, {
        type: "adminAuthResult",
        ok: true,
        admin: true,
        message: "Admin mode enabled for Slither.",
      });
      logger.info("Slither/admin auth succeeded", client.id);
    } else if (msg.type === "adminChallengeRequest") {
      client.adminNonce = createAdminNonce();
      sendSlither(client, { type: "adminChallenge", nonce: client.adminNonce });
    } else if (msg.type === "command") {
      handleSlitherCommand(client, String(msg.command ?? ""));
    } else if (msg.type === "spectate") {
      if (msg.stop === true) {
        setSlitherSpectating(client, null);
      } else {
        const target = world.getPlayer(String(msg.targetId ?? ""));
        if (!target?.alive) {
          slitherCommandResult(client, false, "That player is no longer available to spectate.");
        } else {
          setSlitherSpectating(client, { id: target.id, name: target.name });
        }
      }
    } else if (msg.type === "chat") {
      const message = createSlitherChatMessage(client, String(msg.text ?? ""));
      if (message) {
        for (const recipient of slitherClients.values()) sendSlither(recipient, message);
      } else {
        sendSlither(client, {
          type: "chatError",
          message: client.playerId
            ? "Join with a living snake and wait briefly between messages."
            : "Join the lobby before chatting.",
        });
      }
    } else if (msg.type === "input" && client.playerId && !client.spectating) {
      world.setInput(
        client.playerId,
        Number(msg.targetX),
        Number(msg.targetY),
        msg.boost === true,
      );
    } else if (msg.type === "respawn" && client.playerId) {
      if (!world.respawn(client.playerId)) {
        sendSlither(client, { type: "error", message: "Your snake is already alive." });
      }
    }
  };
  socket.onclose = () => {
    slitherClients.delete(client.id);
    if (client.playerId) world.leave(client.playerId);
    if (
      config.slitherio.enabled === "dynamic" &&
      ![...slitherClients.values()].some((other) => other.world === world)
    ) {
      world.setBotCount(0);
    }
  };
}

export interface DiepioClient {
  id: string;
  socket: WebSocket;
  arena: string;
  world: DiepWorld;
  playerId?: string;
  admin: boolean;
  adminNonce: string;
  adminFailures: number;
  lastChatAt: number;
  lastDebugPingAt: number;
  spectating: boolean;
}
const diepioClients = new Map<string, DiepioClient>();
let diepioClientCounter = 0;
export const diepioArenas = new Map<string, DiepWorld>();

function sendDiepio(client: DiepioClient, message: unknown): void {
  if (client.socket.readyState === WebSocket.OPEN) {
    client.socket.send(JSON.stringify(message));
  }
}

function broadcastDiepioChat(world: DiepWorld, text: string): void {
  const message = {
    type: "chat",
    id: "system",
    name: "Lobby",
    text,
    system: true,
    color: "#78909c",
    time: Date.now(),
  };
  for (const client of diepioClients.values()) {
    if (client.world === world) sendDiepio(client, message);
  }
}

function wireDiepioWorld(arenaName: string, world: DiepWorld): void {
  world.emitter.on("child::state:ready", (data: unknown) => {
    const state = unwrap(data);
    for (const client of diepioClients.values()) {
      if (client.world === world) sendDiepio(client, state);
    }
  });
  world.emitter.on("child::player:join", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string }>(data);
    if (config.diepio.enabled === "dynamic") {
      const botCount = config.diepio.arenas.find((arena) => arena.name === arenaName)?.bots ?? 0;
      world.setBotCount(botCount);
    }
    eventLogger.info(`[diepio/${arenaName}] player:join`, name);
    broadcastDiepioChat(world, `${name} joined the lobby.`);
  });
  world.emitter.on("child::player:leave", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string }>(data);
    if (
      config.diepio.enabled === "dynamic" &&
      ![...diepioClients.values()].some((client) => client.world === world)
    ) {
      world.setBotCount(0);
    }
    eventLogger.info(`[diepio/${arenaName}] player:leave`, name);
    broadcastDiepioChat(world, `${name} left the lobby.`);
  });
  world.emitter.on("child::player:bot:evicted", (data: unknown) => {
    const { name } = unwrap<{ id: string; name: string; score: number }>(data);
    eventLogger.info(`[diepio/${arenaName}] bot:evicted`, name);
    broadcastDiepioChat(world, `${name} was removed to make room for a player.`);
  });
  world.emitter.on("child::player:died", (data: unknown) => {
    const { id, name, killerName } = unwrap<{
      id: string;
      name: string;
      killerName: string;
    }>(data);
    eventLogger.info(`[diepio/${arenaName}] player:died`, `${id} <- ${killerName}`);
    const client = diepioClients.get(id);
    if (client?.world === world) sendDiepio(client, { type: "death", killer: killerName });
    broadcastDiepioChat(world, `${name} was destroyed by ${killerName}.`);
  });
}

if (config.diepio.enabled !== false) {
  for (const arena of config.diepio.arenas) {
    const world = new DiepWorld(
      config.diepio.enabled === "dynamic" ? 0 : arena.bots,
      arena.max_players,
      config.diepio.max_admin_score,
      config.bots.starting_size_divisor,
    );
    diepioArenas.set(arena.name, world);
    wireDiepioWorld(arena.name, world);
  }
}
export const diepioWorld = diepioArenas.get(config.diepio.default_arena)!;

function diepioCommandResult(
  client: DiepioClient,
  ok: boolean,
  message: string,
  spectate?: { id: string; name: string } | null,
): void {
  sendDiepio(client, {
    type: "commandResult",
    ok,
    message,
    admin: client.admin,
    ...(spectate !== undefined ? { spectate } : {}),
  });
}

function setDiepioSpectating(
  client: DiepioClient,
  target: { id: string; name: string } | null,
): void {
  client.spectating = target !== null;
  if (client.playerId) client.world.setSpectating(client.playerId, client.spectating);
  diepioCommandResult(
    client,
    true,
    target ? `Now spectating ${target.name}.` : "Spectating stopped.",
    target,
  );
  logger.info("Diep/spectate", client.id, target?.name ?? "off");
}

export function handleDiepioCommand(client: DiepioClient, raw: string): void {
  const command = raw.trim();
  const world = client.world;
  const spectateMatch = command.match(/^\/?(?:spectate|spec)(?:\s+(.+))?$/i);
  if (spectateMatch) {
    const requested = spectateMatch[1]?.trim();
    if (!requested || /^(off|stop|me)$/i.test(requested)) {
      setDiepioSpectating(client, null);
      return;
    }
    let candidates = world.playerList.filter((player) => player.alive);
    if (requested.toLowerCase() === "@r") {
      const others = candidates.filter((player) => player.id !== client.playerId);
      if (others.length) candidates = others;
    } else {
      candidates = matchPlayerNames(candidates, requested);
    }
    if (!candidates.length) {
      diepioCommandResult(
        client,
        false,
        requested.toLowerCase() === "@r"
          ? "No living tanks to spectate."
          : `No living player named '${requested}' in this lobby.`,
      );
      return;
    }
    if (requested.toLowerCase() !== "@r" && candidates.length > 1) {
      diepioCommandResult(client, false, `More than one living player is named '${requested}'.`);
      return;
    }
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    setDiepioSpectating(client, { id: target.id, name: target.name });
    return;
  }
  if (/^\/?admin\s+logout$/i.test(command)) {
    if (!client.admin) {
      diepioCommandResult(client, false, "Admin mode is not active.");
      return;
    }
    client.admin = false;
    diepioCommandResult(client, true, "Admin mode disabled.");
    logger.info("Diep/admin logout", client.id);
    return;
  }
  const broadcastMatch = command.match(/^\/?(?:broadcast|b)(?:\s+([\s\S]*))?$/i);
  if (broadcastMatch) {
    if (!client.admin) {
      diepioCommandResult(client, false, "Authenticate first at /diepio/admin.");
      return;
    }
    const text = (broadcastMatch[1] ?? "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 180);
    if (!text) {
      diepioCommandResult(client, false, "Usage: /broadcast <message> (alias: /b <message>)");
      return;
    }
    broadcastDiepioChat(world, `📢 Broadcast: ${text}`);
    diepioCommandResult(client, true, "Broadcast sent to this arena.");
    logger.info("Diep/admin broadcast", client.id, client.arena);
    return;
  }
  if (/^\/?help$/i.test(command)) {
    diepioCommandResult(
      client,
      true,
      client.admin
        ? "Commands: /mass set <player name> <score>, /kill <name|@r>, /spectate (/spec) <name|@r>, /broadcast (/b) <message>, /admin logout"
        : "Public command: /spectate (/spec) <name|@r>. Authenticate at /diepio/admin.",
    );
    return;
  }
  if (!client.admin) {
    diepioCommandResult(client, false, "Authenticate first at /diepio/admin.");
    return;
  }
  const killMatch = command.match(/^\/?kill(?:\s+([\s\S]*))?$/i);
  if (killMatch) {
    const requested = (killMatch[1] ?? "").trim();
    if (!requested) {
      diepioCommandResult(client, false, "Usage: /kill <player name|@r>");
      return;
    }
    const living = world.playerList.filter((player) => player.alive);
    const others = living.filter((player) => player.id !== client.playerId);
    const matches = requested.toLowerCase() === "@r"
      ? (others.length ? others : living)
      : matchPlayerNames(living, requested);
    if (!matches.length) {
      diepioCommandResult(client, false, requested.toLowerCase() === "@r"
        ? "No living players to kill."
        : `No living player named '${requested}' in this arena.`);
      return;
    }
    if (matches.length > 1 && requested.toLowerCase() !== "@r") {
      diepioCommandResult(client, false, `More than one living player is named '${requested}'.`);
      return;
    }
    const target = requested.toLowerCase() === "@r"
      ? matches[Math.floor(Math.random() * matches.length)]
      : matches[0];
    const killerName = client.playerId
      ? world.getPlayer(client.playerId)?.name ?? "Admin"
      : "Admin";
    if (!world.killPlayer(target.id, killerName)) {
      diepioCommandResult(client, false, `Could not kill ${target.name}.`);
      return;
    }
    diepioCommandResult(client, true, `💀 ${target.name} was eliminated.`);
    logger.info("Diep/admin kill", client.id, client.arena, target.name);
    return;
  }
  const match = command.match(/^\/?mass\s+set\s+(.+)\s+([0-9]+(?:\.[0-9]+)?)$/i);
  if (!match) {
    diepioCommandResult(client, false, "Usage: /mass set <player name> <score>");
    return;
  }
  const name = match[1].trim();
  const score = Number(match[2]);
  if (!Number.isFinite(score) || score < 0 || score > config.diepio.max_admin_score) {
    diepioCommandResult(
      client,
      false,
      `Score must be between 0 and ${config.diepio.max_admin_score.toLocaleString("en-US")}.`,
    );
    return;
  }
  const matches = matchPlayerNames(
    world.playerList.filter((player) => player.alive),
    name,
  );
  if (!matches.length) {
    diepioCommandResult(client, false, `No living tank named '${name}'.`);
    return;
  }
  if (matches.length > 1) {
    diepioCommandResult(client, false, `More than one living tank is named '${name}'.`);
    return;
  }
  const player = matches[0];
  const previous = world.setPlayerMass(player.id, score);
  if (previous === null) {
    diepioCommandResult(client, false, "Could not change that tank's score.");
    return;
  }
  logger.info("Diep/admin mass set", client.id, player.name, previous, score);
  diepioCommandResult(client, true, `Set ${player.name}'s score to ${Math.round(score)}.`);
}

function createDiepioChatMessage(client: DiepioClient, raw: string): Record<string, unknown> | null {
  if (!client.playerId || Date.now() - client.lastChatAt < 650) return null;
  const player = client.world.getPlayer(client.playerId);
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180);
  if (!player?.alive || !text) return null;
  client.lastChatAt = Date.now();
  return {
    type: "chat",
    id: player.id,
    name: player.name,
    color: player.color,
    text,
    time: client.lastChatAt,
  };
}

function attachDiepioSocket(socket: WebSocket, arenaName: string): void {
  const world = diepioArenas.get(arenaName) ?? diepioWorld;
  const activeArena = diepioArenas.get(arenaName) ? arenaName : config.diepio.default_arena;
  const client: DiepioClient = {
    id: `d${++diepioClientCounter}`,
    socket,
    arena: activeArena,
    world,
    admin: false,
    adminNonce: createAdminNonce(),
    adminFailures: 0,
    lastChatAt: 0,
    lastDebugPingAt: 0,
    spectating: false,
  };
  diepioClients.set(client.id, client);
  if (config.diepio.enabled === "dynamic") {
    const botCount = config.diepio.arenas.find((entry) => entry.name === client.arena)?.bots ?? 0;
    world.setBotCount(botCount);
  }
  sendDiepio(client, { type: "welcome", id: client.id, arena: client.arena });
  sendDiepio(client, { type: "adminChallenge", nonce: client.adminNonce });

  socket.onmessage = async (event) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (msg.type === "debugPing") {
      const id = Number(msg.id);
      const now = Date.now();
      if (Number.isSafeInteger(id) && now - client.lastDebugPingAt >= 250) {
        client.lastDebugPingAt = now;
        sendDiepio(client, { type: "debugPong", id });
      }
      return;
    }
    if (msg.type === "join") {
      const player = world.join(client.id, String(msg.name ?? "Anon"));
      if (!player) {
        sendDiepio(client, {
          type: "error",
          message: `Diep arena '${client.arena}' is full (${world.maxPlayers} players).`,
        });
        return;
      }
      client.playerId = player.id;
      client.spectating = false;
      sendDiepio(client, {
        type: "joined",
        player: { id: player.id, name: player.name, color: player.color },
      });
    } else if (msg.type === "adminAuth") {
      const nonce = client.adminNonce;
      client.adminNonce = createAdminNonce();
      sendDiepio(client, { type: "adminChallenge", nonce: client.adminNonce });
      client.admin = false;
      if (!config.admin.password) {
        sendDiepio(client, {
          type: "adminAuthResult",
          ok: false,
          admin: false,
          message: "Admin mode is disabled; configure [admin].password.",
        });
        return;
      }
      let verified = false;
      try {
        verified = await verifyAdminProof(nonce, String(msg.proof ?? ""));
      } catch {
        verified = false;
      }
      if (!verified) {
        client.adminFailures++;
        sendDiepio(client, {
          type: "adminAuthResult",
          ok: false,
          admin: false,
          message: "Incorrect password.",
        });
        logger.warn("Diep/admin auth failed", client.id, client.adminFailures);
        if (client.adminFailures >= 5) socket.close(1008, "Too many admin auth failures");
        return;
      }
      client.admin = true;
      client.adminFailures = 0;
      sendDiepio(client, {
        type: "adminAuthResult",
        ok: true,
        admin: true,
        message: "Admin mode enabled for Diep.",
      });
      logger.info("Diep/admin auth succeeded", client.id);
    } else if (msg.type === "adminChallengeRequest") {
      client.adminNonce = createAdminNonce();
      sendDiepio(client, { type: "adminChallenge", nonce: client.adminNonce });
    } else if (msg.type === "command") {
      handleDiepioCommand(client, String(msg.command ?? ""));
    } else if (msg.type === "spectate") {
      if (msg.stop === true) {
        setDiepioSpectating(client, null);
      } else {
        const target = world.getPlayer(String(msg.targetId ?? ""));
        if (!target?.alive) {
          diepioCommandResult(client, false, "That player is no longer available to spectate.");
        } else {
          setDiepioSpectating(client, { id: target.id, name: target.name });
        }
      }
    } else if (msg.type === "chat") {
      const message = createDiepioChatMessage(client, String(msg.text ?? ""));
      if (message) {
        for (const recipient of diepioClients.values()) {
          if (recipient.world === world) sendDiepio(recipient, message);
        }
      } else {
        sendDiepio(client, {
          type: "chatError",
          message: client.playerId
            ? "Join with a living tank and wait briefly between messages."
            : "Join the lobby before chatting.",
        });
      }
    } else if (msg.type === "input" && client.playerId && !client.spectating) {
      world.setInput(
        client.playerId,
        Number(msg.moveX),
        Number(msg.moveY),
        Number(msg.aimX),
        Number(msg.aimY),
        msg.shoot === true,
      );
    } else if (msg.type === "respawn" && client.playerId) {
      if (!world.respawn(client.playerId)) {
        sendDiepio(client, { type: "error", message: "Your tank is already alive." });
      }
    }
  };
  socket.onclose = () => {
    diepioClients.delete(client.id);
    if (client.playerId) world.leave(client.playerId);
    if (
      config.diepio.enabled === "dynamic" &&
      ![...diepioClients.values()].some((other) => other.world === world)
    ) {
      world.setBotCount(0);
    }
  };
}

function attachSocket(socket: WebSocket, lobbyName: string): void {
  const lobby = lobbies.get(lobbyName) ?? lobbies.get(config.server.default_lobby)!;
  const client: Client = {
    id: `c${++clientCounter}`,
    socket,
    lobby,
    admin: false,
    adminNonce: createAdminNonce(),
    adminFailures: 0,
    lastChatAt: 0,
    lastDebugPingAt: 0,
    spectating: false,
  };
  clients.set(client.id, client);
  if (config.agario.enabled === "dynamic") {
    const botCount = config.lobbies.find((entry) => entry.name === lobby.name)?.bots_per_lobby ?? 0;
    lobby.setBotCount(botCount);
  }

  send(client, { type: "welcome", id: client.id, lobby: lobby.name });
  send(client, { type: "adminChallenge", nonce: client.adminNonce });

  socket.onmessage = async (event) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (msg.type === "debugPing") {
      const id = Number(msg.id);
      const now = Date.now();
      if (Number.isSafeInteger(id) && now - client.lastDebugPingAt >= 250) {
        client.lastDebugPingAt = now;
        send(client, { type: "debugPong", id });
      }
      return;
    }
    if (msg.type === "join") {
      const existing = lobby.getPlayer(client.id);
      if ((!existing || !existing.alive) && !lobby.makeRoomForHuman()) {
        send(client, {
          type: "error",
          message: `Lobby '${lobby.name}' is full (${lobby.maxPlayers} players).`,
        });
        return;
      }
      const player = lobby.join(client.id, String(msg.name ?? "Anon"));
      client.playerId = player.id;
      client.spectating = false;
      send(client, {
        type: "joined",
        lobby: lobby.name,
        player: { id: player.id, name: player.name, color: player.color },
      });
      return;
    }
    if (msg.type === "adminAuth") {
      const nonce = client.adminNonce;
      // Rotate before awaiting verification so each challenge is single-use.
      client.adminNonce = createAdminNonce();
      send(client, { type: "adminChallenge", nonce: client.adminNonce });
      client.admin = false;
      if (!config.admin.password) {
        logger.warn("admin auth attempted while disabled", { clientId: client.id });
        send(client, {
          type: "adminAuthResult",
          ok: false,
          admin: false,
          message: "Admin mode is disabled; configure [admin].password on the server.",
        });
        return;
      }
      let verified = false;
      try {
        verified = await verifyAdminProof(nonce, String(msg.proof ?? ""));
      } catch {
        verified = false;
      }
      if (!verified) {
        client.adminFailures++;
        logger.warn("admin auth failed", {
          clientId: client.id,
          failures: client.adminFailures,
        });
        send(client, {
          type: "adminAuthResult",
          ok: false,
          admin: false,
          message: "Incorrect password.",
        });
        if (client.adminFailures >= 5) socket.close(1008, "Too many admin auth failures");
        return;
      }
      client.admin = true;
      client.adminFailures = 0;
      logger.info("admin auth succeeded", { clientId: client.id, lobby: lobby.name });
      send(client, {
        type: "adminAuthResult",
        ok: true,
        admin: true,
        message: `Admin mode enabled for lobby '${lobby.name}'.`,
      });
      return;
    }
    if (msg.type === "spectate") {
      if (msg.stop === true) {
        setSpectating(client, null);
      } else {
        const target = lobby.getPlayer(String(msg.targetId ?? ""));
        if (!target || !target.alive) {
          commandResult(client, false, "That player is no longer available to spectate.");
        } else {
          setSpectating(client, { id: target.id, name: target.name });
        }
      }
      return;
    }
    if (msg.type === "adminChallengeRequest") {
      client.adminNonce = createAdminNonce();
      send(client, { type: "adminChallenge", nonce: client.adminNonce });
      return;
    }
    if (msg.type === "command") {
      handleAdminCommand(client, String(msg.command ?? ""));
      return;
    }
    if (msg.type === "chat") {
      const message = createChatMessage(client, String(msg.text ?? ""));
      if (message) {
        broadcastChat(lobby, message);
      } else {
        send(client, {
          type: "chatError",
          message: client.playerId
            ? "Please wait a moment before sending another message."
            : "Join the lobby before chatting.",
        });
      }
      return;
    }
    if (!client.playerId) return;
    if (msg.type === "input") {
      if (client.spectating) return;
      const targetX = Number(msg.targetX);
      const targetY = Number(msg.targetY);
      if (Number.isFinite(targetX) && Number.isFinite(targetY)) {
        lobby.setTarget(client.playerId, targetX, targetY);
      } else {
        // Backward compatibility for clients sending a direction vector.
        lobby.setDirection(client.playerId, Number(msg.dx) || 0, Number(msg.dy) || 0);
      }
      if (msg.split === true) lobby.action(client.playerId, "split");
      if (msg.eject === true) lobby.action(client.playerId, "eject");
    } else if (msg.type === "respawn") {
      lobby.respawn(client.playerId);
    }
  };

  socket.onclose = () => {
    clients.delete(client.id);
    if (client.playerId) {
      lobby.leave(client.playerId);
      client.playerId = undefined;
    }
    if (
      config.agario.enabled === "dynamic" &&
      ![...clients.values()].some((other) => other.lobby === lobby)
    ) {
      lobby.setBotCount(0);
    }
  };
  socket.onerror = () => { /* ignored; onclose cleans up */ };
}

/** Routes are declared through lib/Router.ts and consumed by Deno.serve. */
const site: IRouter = router("/");
site.get("/", () => {
  const enabledGames: Record<string, boolean> = {
    agario: config.agario.enabled !== false,
    slitherio: config.slitherio.enabled !== false,
    diepio: config.diepio.enabled !== false,
  };
  const body = homeHtml.replace(
    /<a\b[^>]*data-game="([^"]+)"[^>]*>[\s\S]*?<\/a>/g,
    (card, game: string) => enabledGames[game] ? card : "",
  );
  return new Response(body, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
});
site.get("/manifest.webmanifest", () =>
  new Response(manifestText, {
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      "cache-control": "no-cache",
    },
  }));
site.get("/pwa.js", () =>
  new Response(pwaJs, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-cache",
    },
  }));
site.get("/sw.js", () =>
  new Response(serviceWorkerJs, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-cache",
      "service-worker-allowed": "/",
    },
  }));
site.get("/icons/icon-192.png", () =>
  new Response(appIcon192, {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=604800",
    },
  }));
site.get("/icons/icon-512.png", () =>
  new Response(appIcon512, {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=604800",
    },
  }));
site.get("/agario", () =>
  new Response(indexHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/agario/admin", () =>
  new Response(indexHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/agario/bundle.js", () =>
  new Response(bundleJs, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/agario/style.css", () =>
  new Response(styleCss, {
    headers: {
      "content-type": "text/css; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/slitherio", () =>
  new Response(slitherHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/slitherio/admin", () =>
  new Response(slitherHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/slitherio/bundle.js", () =>
  new Response(slitherBundleJs, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/slitherio/style.css", () =>
  new Response(slitherStyleCss, {
    headers: {
      "content-type": "text/css; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/diepio", () =>
  new Response(diepioHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/diepio/admin", () =>
  new Response(diepioHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/diepio/bundle.js", () =>
  new Response(diepioBundleJs, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/diepio/style.css", () =>
  new Response(diepioStyleCss, {
    headers: {
      "content-type": "text/css; charset=utf-8",
      "cache-control": "no-store",
    },
  }));
site.get("/favicon.ico", () => new Response(null, { status: 204 }));

const api: IRouter = router("/agario/api");
const slitherApi: IRouter = router("/slitherio/api");
slitherApi.get("/arenas", () =>
  Response.json(config.slitherio.arenas.map((arena) => ({
    ...arena,
    players: slitherArenas.get(arena.name)?.playerCount() ?? 0,
    bots: slitherArenas.get(arena.name)?.stats().bots ?? 0,
    occupied: slitherArenas.get(arena.name)?.activePlayerCount() ?? 0,
    default: arena.name === config.slitherio.default_arena,
    dynamic: config.slitherio.enabled === "dynamic",
  }))));
const diepioApi: IRouter = router("/diepio/api");
diepioApi.get("/arenas", () =>
  Response.json(config.diepio.arenas.map((arena) => ({
    ...arena,
    players: diepioArenas.get(arena.name)?.playerCount() ?? 0,
    bots: diepioArenas.get(arena.name)?.stats().bots ?? 0,
    occupied: diepioArenas.get(arena.name)?.activePlayerCount() ?? 0,
    default: arena.name === config.diepio.default_arena,
    dynamic: config.diepio.enabled === "dynamic",
  }))));
api.get("/health", () =>
  Response.json({
    ok: true,
    host: config.server.host,
    port: config.server.port,
    lobbies: lobbies.size,
  }));
api.get("/lobbies", () =>
  Response.json([...lobbies.values()].map((world) => ({
    name: world.name,
    players: world.playerCount(),
    maxPlayers: world.maxPlayers,
    bots: world.stats().bots,
    occupied: world.activePlayerCount(),
    deathMassDropPercent: world.deathMassDropPercent,
    default: world.name === config.server.default_lobby,
    dynamic: config.agario.enabled === "dynamic",
  }))));
api.get("/stats", () => {
  const summary = [...lobbies.values()].map((world) => ({
    name: world.name,
    ...world.stats(),
    maxPlayers: world.maxPlayers,
  }));
  return Response.json({
    lobbies: summary,
    totalPlayers: summary.reduce((sum, s) => sum + s.players, 0),
    totalBots: summary.reduce((sum, s) => sum + s.bots, 0),
  });
});
api.get("/", () =>
  Response.json({ message: "Hello, agar!", time: new Date().toISOString() }));

const declaredRoutes = [...site.routes, ...api.routes, ...slitherApi.routes, ...diepioApi.routes];

function findRoute(pathname: string) {
  return declaredRoutes.find((route) =>
    route.method === "GET" && (route.route === pathname || route.route === "*")
  );
}

export function handler(req: Request): Response | Promise<Response> {
  const url = new URL(req.url);
  const disabledGame = ([
    ["/agario", config.agario.enabled],
    ["/slitherio", config.slitherio.enabled],
    ["/diepio", config.diepio.enabled],
  ] as const).find(([prefix, enabled]) =>
    enabled === false &&
    (url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))
  );
  if (disabledGame) return new Response("Not found", { status: 404 });

  if (
    url.pathname === "/agario/ws" &&
    req.headers.get("upgrade")?.toLowerCase() === "websocket"
  ) {
    const lobbyName = url.searchParams.get("lobby") ?? config.server.default_lobby;
    const { socket, response } = Deno.upgradeWebSocket(req);
    attachSocket(socket, lobbyName);
    return response;
  }
  if (
    url.pathname === "/slitherio/ws" &&
    req.headers.get("upgrade")?.toLowerCase() === "websocket"
  ) {
    const arenaName = url.searchParams.get("arena") ?? config.slitherio.default_arena;
    const { socket, response } = Deno.upgradeWebSocket(req);
    attachSlitherSocket(socket, arenaName);
    return response;
  }
  if (
    url.pathname === "/diepio/ws" &&
    req.headers.get("upgrade")?.toLowerCase() === "websocket"
  ) {
    const arenaName = url.searchParams.get("arena") ?? config.diepio.default_arena;
    const { socket, response } = Deno.upgradeWebSocket(req);
    attachDiepioSocket(socket, arenaName);
    return response;
  }

  const route = findRoute(url.pathname);
  if (!route) return new Response("Not found", { status: 404 });
  const result = route.handler(req as never, {} as never);
  return result instanceof Response ? result : new Response(String(result));
}

/** 20 tick/s for every lobby: root broadcasts down, room publishes state up. */
let lastTick = performance.now();
Deno.unrefTimer(setInterval(() => {
  const now = performance.now();
  const dt = Math.min(0.1, Math.max(0, (now - lastTick) / 1000));
  lastTick = now;
  for (const world of lobbies.values()) {
    fire(world.emitter, "children::tick", { now: Date.now(), dt });
  }
  if (config.slitherio.enabled !== false) {
    for (const world of slitherArenas.values()) {
      fire(world.emitter, "children::tick", { now: Date.now(), dt });
    }
  }
  if (config.diepio.enabled !== false) {
    for (const world of diepioArenas.values()) {
      fire(world.emitter, "children::tick", { now: Date.now(), dt });
    }
  }
}, 50));

/** Drop accumulated 16-char unique IDs (emit IDs / listener IDs). */
export function pruneUniqueStore(): number {
  let removed = 0;
  for (const value of Array.from(uniqueStore)) {
    if (value.length === 16) {
      uniqueStore.delete(value);
      removed++;
    }
  }
  return removed;
}

Deno.unrefTimer(setInterval(() => {
  const removed = pruneUniqueStore();
  // logger.info(`uniqueStore cleanup: removed ${removed} 16-char key(s)`);
}, 100));

if (import.meta.main) {
  const host = Deno.env.get("HOST") ?? config.server.host;
  const port = Number(Deno.env.get("PORT") ?? config.server.port);
  logger.info(`starting ${lobbies.size} lobby(ies) on ${host}:${port}`);
  Deno.serve({ hostname: host, port }, handler);
}
