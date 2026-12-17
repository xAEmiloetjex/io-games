/** Typed view of config.toml (parsed from the bundled text import). */
import { parse } from "@std/toml";
import configText from "./config.toml" with { type: "text" };

export interface LobbyConfig {
  name: string;
  bots_per_lobby: number;
  max_players_per_lobby: number;
  death_mass_drop_percent: number;
}

export interface GameArenaConfig {
  name: string;
  bots: number;
  max_players: number;
}

export type GameEnabled = boolean | "dynamic";

export interface Config {
  bots: { starting_size_divisor: number };
  server: { host: string; port: number; default_lobby: string };
  admin: { password: string };
  agario: {
    enabled: GameEnabled;
    default_arena: string;
    max_admin_mass: number;
    arenas: LobbyConfig[];
  };
  slitherio: {
    enabled: GameEnabled;
    default_arena: string;
    max_admin_score: number;
    arenas: GameArenaConfig[];
  };
  diepio: {
    enabled: GameEnabled;
    default_arena: string;
    max_admin_score: number;
    arenas: GameArenaConfig[];
  };
  logging: { level: string };
  lobbies: LobbyConfig[];
}

const raw = parse(configText) as {
  bots?: { starting_size_divisor?: number };
  server?: { host?: string; port?: number; default_lobby?: string };
  admin?: { password?: string };
  agario?: {
    enabled?: GameEnabled;
    default_arena?: string;
    max_admin_mass?: number;
    arenas?: {
      name?: string;
      bots_per_lobby?: number;
      max_players_per_lobby?: number;
      death_mass_drop_percent?: number;
    }[];
  };
  slitherio?: {
    enabled?: GameEnabled;
    default_arena?: string;
    max_admin_score?: number;
    bots?: number;
    max_players?: number;
    arenas?: { name?: string; bots?: number; max_players?: number }[];
  };
  diepio?: {
    enabled?: GameEnabled;
    default_arena?: string;
    max_admin_score?: number;
    bots?: number;
    max_players?: number;
    arenas?: { name?: string; bots?: number; max_players?: number }[];
  };
  lobby_defaults?: {
    bots_per_lobby?: number;
    max_players_per_lobby?: number;
    death_mass_drop_percent?: number;
  };
  lobbies?: {
    name?: string;
    bots_per_lobby?: number;
    max_players_per_lobby?: number;
    death_mass_drop_percent?: number;
  }[];
  logging?: { level?: string };
};

const defaults = raw.lobby_defaults ?? {};
const defaultBots = Number(defaults.bots_per_lobby ?? 8);
const defaultMax = Number(defaults.max_players_per_lobby ?? 20);
const defaultDrop = Math.max(
  0,
  Math.min(100, Number(defaults.death_mass_drop_percent ?? 40)),
);
const configuredLimit = (
  value: number | undefined,
  fallback: number,
  minimum: number,
): number => {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? Math.max(minimum, parsed) : fallback;
};
const botStartingSizeDivisor = Math.max(
  1,
  Math.floor(configuredLimit(raw.bots?.starting_size_divisor, 8, 1)),
);

const lobbySource = raw.agario?.arenas ?? raw.lobbies ?? [];
const lobbies: LobbyConfig[] = lobbySource.map((lobby) => ({
  name: String(lobby.name ?? "lobby"),
  bots_per_lobby: Number(lobby.bots_per_lobby ?? defaultBots),
  max_players_per_lobby: Number(lobby.max_players_per_lobby ?? defaultMax),
  death_mass_drop_percent: Math.max(
    0,
    Math.min(100, Number(lobby.death_mass_drop_percent ?? defaultDrop)),
  ),
}));

if (lobbies.length === 0) {
  lobbies.push({
    name: "arena",
    bots_per_lobby: defaultBots,
    max_players_per_lobby: defaultMax,
    death_mass_drop_percent: defaultDrop,
  });
}

const requestedDefault = String(
  raw.agario?.default_arena ?? raw.server?.default_lobby ?? lobbies[0].name,
);
const defaultLobby = lobbies.some((l) => l.name === requestedDefault)
  ? requestedDefault
  : lobbies[0].name;

function gameArenas(
  rawGame: {
    default_arena?: string;
    bots?: number;
    max_players?: number;
    arenas?: { name?: string; bots?: number; max_players?: number }[];
  } | undefined,
  defaultBots: number,
  defaultMaxPlayers: number,
  defaultName: string,
): { default_arena: string; arenas: GameArenaConfig[] } {
  const arenas = (rawGame?.arenas ?? []).map((arena) => ({
    name: String(arena.name ?? defaultName),
    bots: Math.max(0, Number(arena.bots ?? rawGame?.bots ?? defaultBots)),
    max_players: Math.max(1, Number(arena.max_players ?? rawGame?.max_players ?? defaultMaxPlayers)),
  }));
  if (!arenas.length) {
    arenas.push({
      name: defaultName,
      bots: Math.max(0, Number(rawGame?.bots ?? defaultBots)),
      max_players: Math.max(1, Number(rawGame?.max_players ?? defaultMaxPlayers)),
    });
  }
  const requestedDefault = String(rawGame?.default_arena ?? arenas[0].name);
  const defaultArena = arenas.some((arena) => arena.name === requestedDefault)
    ? requestedDefault
    : arenas[0].name;
  return { default_arena: defaultArena, arenas };
}

const agario = {
  enabled: raw.agario?.enabled ?? true,
  default_arena: defaultLobby,
  max_admin_mass: configuredLimit(raw.agario?.max_admin_mass, 1_000_000, 1),
  arenas: lobbies,
};
const slitherio = {
  enabled: raw.slitherio?.enabled ?? true,
  max_admin_score: configuredLimit(raw.slitherio?.max_admin_score, 1_000, 0),
  ...gameArenas(raw.slitherio, 8, 50, "classic"),
};
const diepio = {
  enabled: raw.diepio?.enabled ?? true,
  max_admin_score: configuredLimit(raw.diepio?.max_admin_score, 1_000_000, 0),
  ...gameArenas(raw.diepio, 6, 50, "classic"),
};

export const config: Config = {
  bots: { starting_size_divisor: botStartingSizeDivisor },
  server: {
    host: String(raw.server?.host ?? "0.0.0.0"),
    port: Number(raw.server?.port ?? 8000),
    default_lobby: defaultLobby,
  },
  admin: { password: String(raw.admin?.password ?? "") },
  agario,
  slitherio,
  diepio,
  logging: { level: String(raw.logging?.level ?? "info") },
  lobbies,
};

export const isDebugLogging = config.logging.level.toLowerCase() === "debug";
