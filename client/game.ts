/**
 * Browser client for the agar clone.
 *
 * Built from this file with `deno task build:agario` and served as /agario/bundle.js.
 * Reuses project lib utilities on the front end:
 *  - lib/std/vector — Vec-backed render state for cells and food
 *  - lib/std/ddrm/Events_3 — parent/child event bus for network + UI messages
 *  - lib/std/ddrm/logger — logging for every event listener
 *  - lib/std/KVStore/CookieDriver — client-only theme persistence
 *  - lib/std/ddrm/core/utils/common — random string helpers
 */
import { Vec } from "../lib/std/vector/index.ts";
import { EventEmitter } from "../lib/std/ddrm/Events_3.ts";
import { Logger } from "../lib/std/ddrm/logger.ts";
import { CookieDriver } from "../lib/std/KVStore/drivers/CookieDriver.ts";
import { mkRandStr2, randomCeil } from "../lib/std/ddrm/core/utils/common.ts";

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const canvas = el<HTMLCanvasElement>("game");
const ctx = canvas.getContext("2d")!;
const startOverlay = el("start");
const deathOverlay = el("death");
const statusEl = el("status");
const nameInput = el<HTMLInputElement>("name");
const massEl = el("mass");
const lbList = el("lb-list");
const deathMsg = el("death-msg");
const themeBtn = el<HTMLButtonElement>("theme-btn");
const debugToggle = el<HTMLButtonElement>("debug-toggle");
const debugPanel = el<HTMLElement>("debug-panel");
const debugFps = el<HTMLElement>("debug-fps");
const debugPing = el<HTMLElement>("debug-ping");
const debugUp = el<HTMLElement>("debug-up");
const debugDown = el<HTMLElement>("debug-down");
const debugConnection = el<HTMLElement>("debug-connection");
const debugQueued = el<HTMLElement>("debug-queued");
const chatBox = el<HTMLElement>("chat-box");
const chatHide = el<HTMLButtonElement>("chat-hide");
const chatShow = el<HTMLButtonElement>("chat-show");
const lobbySelect = el<HTMLSelectElement>("lobby");
const chatMessages = el<HTMLUListElement>("chat-messages");
const chatInput = el<HTMLInputElement>("chat-input");
const chatForm = el<HTMLFormElement>("chat-form");
const adminLogin = el<HTMLFormElement>("admin-login");
const adminPassword = el<HTMLInputElement>("admin-password");
const adminStatus = el<HTMLElement>("admin-status");
const adminLogout = el<HTMLButtonElement>("admin-logout");
const adminHint = el<HTMLElement>("admin-hint");
const spectateControls = el<HTMLElement>("spectate-controls");
const spectateLabel = el<HTMLElement>("spectate-label");
const isAdminPage = location.pathname === "/agario/admin";
adminStatus.hidden = !isAdminPage;
adminHint.hidden = !isAdminPage;
adminLogin.hidden = !isAdminPage;

const SMOOTH_TAU = 0.075;
const sessionId = mkRandStr2(6, "0123456789abcdef");
const logger = new Logger(`Agar/Client:${sessionId}`);

// Event bus: net child emits messages which bubble up to the root as
// `child::message`; the root dispatches them to logged, typed listeners.
const bus = new EventEmitter();
const net = new EventEmitter();
bus.addChild(net, bus);

function unwrap<T>(data: unknown): T {
  return Array.isArray(data) && data.length === 1 ? data[0] as T : data as T;
}
function appendChatMessage(message: {
  name: string;
  text: string;
  color?: string;
  system?: boolean;
  error?: boolean;
}): void {
  const li = document.createElement("li");
  li.textContent = message.system ? message.text : `${message.name}: ${message.text}`;
  if (message.color && !message.system) li.style.color = message.color;
  if (message.system) li.classList.add("system");
  if (message.error) li.classList.add("command-error");
  chatMessages.appendChild(li);
  while (chatMessages.children.length > 60) {
    chatMessages.firstElementChild?.remove();
  }
  chatMessages.scrollTop = chatMessages.scrollHeight;
}
function emitLocal(name: string, payload?: unknown): void {
  bus.emit(name, payload).catch(() => {});
}
function emitNet(name: string, payload?: unknown): void {
  net.emit(name, payload).catch(() => {});
}

interface PlayerRef {
  id: string;
  name: string;
  color: string;
}
interface CellView {
  id: number;
  x: number;
  y: number;
  mass: number;
}
interface PlayerView extends PlayerRef {
  isBot: boolean;
  cells: CellView[];
  mass: number;
}
interface FoodView {
  id: number;
  x: number;
  y: number;
  color: string;
  r: number;
}
interface GameState {
  type: "state";
  tick: number;
  world: { width: number; height: number };
  players: PlayerView[];
  foods: FoodView[];
  viruses: { id: number; x: number; y: number; r: number }[];
  pellets: { id: number; x: number; y: number; r: number; color: string }[];
  leaderboard: { id: string; name: string; mass: number; isBot: boolean }[];
}

interface SmoothCell {
  id: number;
  x: number;
  y: number;
  m: number;
  tx: number;
  ty: number;
  tm: number;
  px: number;
  py: number;
  angle: number;
  wobble: number;
  wobbleV: number;
}
interface SmoothFood {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
}

// Vec-backed render stores with stable slots (unsafe API as on the server).
const cells = new Vec<SmoothCell>().allowUnsafe(true);
const cellSlots = new Map<number, number>();
const freeCellSlots: number[] = [];
const foods = new Vec<SmoothFood>().allowUnsafe(true);
const foodSlots = new Map<number, number>();
const freeFoodSlots: number[] = [];

function cellAt(id: number): SmoothCell | null {
  const slot = cellSlots.get(id);
  return slot === undefined ? null : cells.getIdx(slot);
}
function foodAt(id: number): SmoothFood | null {
  const slot = foodSlots.get(id);
  return slot === undefined ? null : foods.getIdx(slot);
}
function putCell(value: SmoothCell): void {
  const slot = freeCellSlots.pop() ?? cells.length;
  cells.setIdx(slot, value);
  cellSlots.set(value.id, slot);
}
function putFood(value: SmoothFood): void {
  const slot = freeFoodSlots.pop() ?? foods.length;
  foods.setIdx(slot, value);
  foodSlots.set(value.id, slot);
}
function clearStore<T>(
  vec: Vec<T>,
  slots: Map<number, number>,
  free: number[],
): void {
  for (const idx of Array.from(vec.values.keys())) vec.removeIdx(idx);
  slots.clear();
  free.length = 0;
}

let W = 0;
let H = 0;
let dpr = 1;
function resize(): void {
  dpr = window.devicePixelRatio || 1;
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
}
window.addEventListener("resize", resize);
resize();

let state: GameState | null = null;
let me: PlayerRef | null = null;
let pendingName: string | null = null;
let dead = false;
let darkMode = false;
let bgColor = "#eef2f7";
const mouse = { x: W / 2, y: H / 2 };
const camera = { x: 2500, y: 2500 };
let scale = 1;
let pendingSplit = false;
let pendingEject = false;

const protocol = location.protocol === "https:" ? "wss" : "ws";
let ws: WebSocket | null = null;
const networkEncoder = new TextEncoder();
let bytesSent = 0;
let bytesReceived = 0;
let messagesSent = 0;
let messagesReceived = 0;
let networkSampleAt = performance.now();
let frameCount = 0;
let fpsValue = 0;
let fpsSampleAt = performance.now();
let pingSequence = 0;
let pendingPing: { id: number; startedAt: number } | null = null;
let pingMs: number | null = null;
let selectedLobby: string | null = null;
let adminNonce: string | null = null;
let adminActive = false;
let spectateName: string | null = null;
let spectatePlayerId: string | null = null;
let spectateMissingSince: number | null = null;
let spectateFallbackSent = false;

// Client-only settings persistence through lib's KVStore cookie driver.
const settings = new CookieDriver();
settings.Load();
function setTheme(dark: boolean): void {
  darkMode = dark;
  bgColor = dark ? "#10151c" : "#eef2f7";
  document.body.classList.toggle("dark", dark);
  themeBtn.textContent = dark ? "Light mode" : "Dark mode";
  settings.Set("theme", dark ? "dark" : "light");
}
setTheme(settings.Get("theme") === "dark");
themeBtn.addEventListener("click", () => {
  logger.info("ui:theme", !darkMode);
  setTheme(!darkMode);
});
chatHide.addEventListener("click", () => {
  chatBox.hidden = true;
  chatShow.hidden = false;
});
chatShow.addEventListener("click", () => {
  chatBox.hidden = false;
  chatShow.hidden = true;
});

async function loadLobbies(): Promise<void> {
  try {
    const res = await fetch("/agario/api/lobbies");
    const lobbies = await res.json() as {
      name: string;
      players: number;
      occupied: number;
      maxPlayers: number;
      default: boolean;
      dynamic: boolean;
    }[];
    lobbySelect.replaceChildren();
    for (const lobby of lobbies) {
      const option = document.createElement("option");
      option.value = lobby.name;
      option.textContent = `${lobby.name} (${lobby.occupied}/${lobby.maxPlayers})`;
      if (lobby.default) option.selected = true;
      lobbySelect.appendChild(option);
    }
    if (lobbies.length === 0) {
      const option = document.createElement("option");
      option.value = "arena";
      option.textContent = "arena";
      lobbySelect.appendChild(option);
    }
    logger.info("lobbies:loaded", lobbies.length);
    if (isAdminPage || lobbies.some((lobby) => lobby.dynamic)) {
      connect(lobbySelect.value || "arena", "");
    } else {
      statusEl.textContent = "Ready";
    }
  } catch (error) {
    logger.warn("lobbies:failed", error);
    statusEl.textContent = "Could not load lobbies";
  }
}
loadLobbies();

function send(payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const serialized = JSON.stringify(payload);
  ws.send(serialized);
  bytesSent += networkEncoder.encode(serialized).byteLength;
  messagesSent++;
}
async function adminProof(password: string, nonce: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const nonceBytes = new Uint8Array(
    nonce.match(/.{2}/g)!.map((part) => Number.parseInt(part, 16)),
  );
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, nonceBytes));
  return Array.from(signature, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function join(name: string): void {
  pendingName = null;
  send({ type: "join", name });
  statusEl.textContent = "Joining…";
}
function connect(lobbyName: string, name: string, spectateRandom = false): void {
  pendingName = spectateRandom ? "" : name;
  selectedLobby = lobbyName;
  pendingPing = null;
  pingMs = null;
  state = null;
  me = null;
  dead = false;
  spectateName = null;
  spectatePlayerId = null;
  spectateMissingSince = null;
  spectateFallbackSent = false;
  spectateControls.hidden = true;
  document.body.classList.remove("player-dead");
  adminNonce = null;
  adminActive = false;
  adminLogin.hidden = !isAdminPage;
  adminLogout.hidden = true;
  adminStatus.textContent = isAdminPage ? "Admin locked · connecting to lobby." : "";
  clearStore(cells, cellSlots, freeCellSlots);
  clearStore(foods, foodSlots, freeFoodSlots);
  deathOverlay.classList.add("hidden");
  if (ws) {
    ws.onclose = null;
    ws.close();
  }
  ws = new WebSocket(
    `${protocol}://${location.host}/agario/ws?lobby=${encodeURIComponent(lobbyName)}`,
  );
  statusEl.textContent = `Connecting to ${lobbyName}…`;
  ws.onopen = () => {
    logger.info("net:open", lobbyName);
    statusEl.textContent = `Connected to ${lobbyName}`;
    if (isAdminPage) {
      adminStatus.textContent = "Connected. Enter the password above.";
      send({ type: "adminChallengeRequest" });
    }
    if (spectateRandom) {
      send({ type: "command", command: "/spectate @r" });
    } else if (pendingName) {
      join(pendingName);
    }
  };
  ws.onclose = () => {
    pendingPing = null;
    pingMs = null;
    logger.warn("net:close", lobbyName);
    statusEl.textContent = `Disconnected from ${lobbyName}`;
    startOverlay.classList.remove("hidden");
    me = null;
    adminNonce = null;
    adminActive = false;
    adminLogin.hidden = !isAdminPage;
    adminLogout.hidden = true;
    if (isAdminPage) adminStatus.textContent = "Disconnected. Play to reconnect.";
  };
  ws.onmessage = (event) => {
    const raw = String(event.data);
    bytesReceived += networkEncoder.encode(raw).byteLength;
    messagesReceived++;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === "debugPong") {
      if (pendingPing && msg.id === pendingPing.id) {
        pingMs = performance.now() - pendingPing.startedAt;
        pendingPing = null;
      }
      return;
    }
    emitNet("message", msg);
  };
}

function formatTraffic(bytesPerSecond: number, messagesPerSecond: number): string {
  const rate = bytesPerSecond >= 1024
    ? `${(bytesPerSecond / 1024).toFixed(1)} KiB/s`
    : `${Math.round(bytesPerSecond)} B/s`;
  return `${rate} · ${messagesPerSecond.toFixed(1)} msg/s`;
}

debugToggle.addEventListener("click", () => {
  debugPanel.hidden = !debugPanel.hidden;
  debugToggle.setAttribute("aria-expanded", String(!debugPanel.hidden));
});

setInterval(() => {
  const now = performance.now();
  const elapsed = Math.max(1, now - networkSampleAt);
  debugUp.textContent = formatTraffic(
    bytesSent * 1000 / elapsed,
    messagesSent * 1000 / elapsed,
  );
  debugDown.textContent = formatTraffic(
    bytesReceived * 1000 / elapsed,
    messagesReceived * 1000 / elapsed,
  );
  bytesSent = bytesReceived = messagesSent = messagesReceived = 0;
  networkSampleAt = now;

  if (debugPanel.hidden || !ws || ws.readyState !== WebSocket.OPEN) {
    if (!ws || ws.readyState !== WebSocket.OPEN) pendingPing = null;
  } else {
    if (pendingPing && now - pendingPing.startedAt > 3000) pendingPing = null;
    if (!pendingPing) {
      const id = ++pingSequence;
      pendingPing = { id, startedAt: now };
      send({ type: "debugPing", id });
    }
  }

  debugFps.textContent = fpsValue > 0 ? `${fpsValue.toFixed(1)} FPS` : "—";
  debugPing.textContent = pingMs === null ? "—" : `${pingMs.toFixed(0)} ms`;
  debugConnection.textContent = ws?.readyState === WebSocket.OPEN
    ? "Connected"
    : "Disconnected";
  debugQueued.textContent = ws?.readyState === WebSocket.OPEN
    ? `${ws.bufferedAmount} B`
    : "—";
}, 500);

// Parent-root listeners. Every one logs via lib/std/ddrm/logger.ts.
bus.on("child::message", (data: unknown) => {
  const msg = unwrap<Record<string, unknown>>(data);
  if (msg.type === "welcome") return;
  emitLocal(`net:${String(msg.type)}`, msg);
});
bus.on("net:error", (data: unknown) => {
  const msg = unwrap<{ message: string }>(data);
  logger.warn("net:error", msg.message);
  statusEl.textContent = msg.message;
  startOverlay.classList.remove("hidden");
  me = null;
});
bus.on("net:joined", (data: unknown) => {
  const msg = unwrap<{ lobby: string; player: PlayerRef }>(data);
  me = msg.player;
  spectateName = null;
  spectatePlayerId = null;
  spectateMissingSince = null;
  spectateFallbackSent = false;
  spectateControls.hidden = true;
  document.body.classList.remove("player-dead");
  logger.info("net:joined", msg.player.name, msg.lobby);
  statusEl.textContent = `Playing in ${msg.lobby || selectedLobby}`;
  if (isAdminPage && !adminActive) {
    adminStatus.textContent = "Locked · enter the password above.";
  }
  startOverlay.classList.add("hidden");
});
bus.on("net:adminChallenge", (data: unknown) => {
  const msg = unwrap<{ nonce: string }>(data);
  adminNonce = msg.nonce;
  logger.debug("admin:challenge received");
});
bus.on("net:adminAuthResult", (data: unknown) => {
  const msg = unwrap<{ ok: boolean; admin: boolean; message: string }>(data);
  adminActive = msg.admin === true;
  if (isAdminPage) adminStatus.textContent = adminActive ? "Admin unlocked" : "Admin locked";
  adminStatus.style.color = adminActive ? "#2e7d32" : "#c62828";
  adminLogin.hidden = !isAdminPage || adminActive;
  adminLogout.hidden = !adminActive;
  appendChatMessage({ name: "System", text: msg.message, color: "#78909c", system: true });
  logger.info("admin:auth", adminActive ? "accepted" : "rejected");
});
bus.on("net:commandResult", (data: unknown) => {
  const msg = unwrap<{
    ok: boolean;
    admin: boolean;
    message: string;
    spectate?: { id: string; name: string } | null;
  }>(data);
  adminActive = msg.admin === true;
  adminLogin.hidden = !isAdminPage || adminActive;
  adminLogout.hidden = !adminActive;
  if (isAdminPage && !adminActive) adminStatus.textContent = "Admin locked";
  if (msg.ok && "spectate" in msg) {
    spectateName = msg.spectate?.name ?? null;
    spectatePlayerId = msg.spectate?.id ?? null;
    spectateMissingSince = null;
    spectateFallbackSent = false;
    spectateControls.hidden = !spectateName;
    if (spectateName) {
      pendingSplit = false;
      pendingEject = false;
      deathOverlay.classList.add("hidden");
      startOverlay.classList.add("hidden");
      statusEl.textContent = `Spectating ${spectateName}`;
      massEl.textContent = `Spectating: ${spectateName}`;
      spectateLabel.textContent = spectateName;
    } else if (dead) {
      deathOverlay.classList.remove("hidden");
      massEl.textContent = "Mass: —";
    } else {
      const mine = me && state?.players.find((player) => player.id === me!.id);
      massEl.textContent = mine ? `Mass: ${mine.mass}` : "Mass: —";
      if (!me) startOverlay.classList.remove("hidden");
    }
    logger.info("ui:spectate", spectateName ?? "off");
  } else if (!msg.ok && spectateFallbackSent) {
    spectateFallbackSent = false;
    spectateMissingSince = Date.now();
  }
  appendChatMessage({
    name: "System",
    text: msg.message,
    color: "#78909c",
    system: true,
    error: !msg.ok,
  });
  logger.info("admin:command", msg.ok ? "ok" : "rejected", msg.message);
});
bus.on("net:chat", (data: unknown) => {
  const msg = unwrap<{
    name: string;
    text: string;
    color?: string;
    system?: boolean;
  }>(data);
  appendChatMessage(msg);
});
bus.on("net:chatError", (data: unknown) => {
  const msg = unwrap<{ message: string }>(data);
  appendChatMessage({ name: "System", text: msg.message, system: true, error: true });
});
bus.on("net:death", (data: unknown) => {
  const msg = unwrap<{ killer: string }>(data);
  logger.warn("net:death", msg.killer);
  dead = true;
  document.body.classList.add("player-dead");
  deathMsg.textContent = `You were eaten by ${msg.killer || "a bigger cell"}.`;
  deathOverlay.classList.remove("hidden");
});
bus.on("net:state", (data: unknown) => {
  applyState(unwrap<GameState>(data));
});

function applyState(msg: GameState): void {
  state = msg;
  if (spectateName && spectatePlayerId) {
    const target = msg.players.find((player) => player.id === spectatePlayerId);
    if (target) {
      if (spectateMissingSince !== null) {
        appendChatMessage({
          name: "System",
          text: `${spectateName} respawned; resuming spectate.`,
          system: true,
        });
      }
      spectateMissingSince = null;
      spectateFallbackSent = false;
      spectateLabel.textContent = target.name;
    } else {
      if (spectateMissingSince === null) {
        spectateMissingSince = Date.now();
        appendChatMessage({
          name: "System",
          text: `${spectateName} was eliminated. Waiting up to 10 seconds for a respawn.`,
          system: true,
        });
      }
      const elapsed = Date.now() - spectateMissingSince;
      if (elapsed >= 10_000 && !spectateFallbackSent) {
        const otherPlayers = msg.players.filter((player) =>
          player.id !== spectatePlayerId && player.id !== me?.id
        );
        const alternatives = otherPlayers.length > 0
          ? otherPlayers
          : msg.players.filter((player) => player.id !== spectatePlayerId);
        if (alternatives.length > 0) {
          const next = alternatives[Math.floor(Math.random() * alternatives.length)];
          spectateFallbackSent = true;
          appendChatMessage({
            name: "System",
            text: `${spectateName} did not respawn; switching to ${next.name}.`,
            system: true,
          });
          send({ type: "spectate", targetId: next.id });
        } else {
          spectateMissingSince = Date.now();
        }
      }
      const secondsLeft = Math.max(0, 10 - Math.floor(elapsed / 1000));
      spectateLabel.textContent = `Waiting: ${spectateName} (${secondsLeft}s)`;
    }
  }
  const seen = new Set<number>();
  for (const player of msg.players) {
    for (const cell of player.cells) {
      seen.add(cell.id);
      const prev = cellAt(cell.id);
      if (!prev) {
        putCell({
          id: cell.id,
          x: cell.x,
          y: cell.y,
          m: cell.mass,
          tx: cell.x,
          ty: cell.y,
          tm: cell.mass,
          px: cell.x,
          py: cell.y,
          angle: 0,
          wobble: 0,
          wobbleV: 0,
        });
      } else {
        const gain = cell.mass - prev.tm;
        if (gain > 0) prev.wobbleV += Math.min(7, gain * 0.35);
        if (Math.hypot(cell.x - prev.tx, cell.y - prev.ty) > 600) {
          prev.x = prev.px = cell.x;
          prev.y = prev.py = cell.y;
          prev.wobble = prev.wobbleV = 0;
        }
        prev.tx = cell.x;
        prev.ty = cell.y;
        prev.tm = cell.mass;
      }
    }
  }
  for (const [id, slot] of Array.from(cellSlots)) {
    if (!seen.has(id)) {
      cells.removeIdx(slot);
      cellSlots.delete(id);
      freeCellSlots.push(slot);
    }
  }

  const foodSeen = new Set<number>();
  for (const food of msg.foods) {
    foodSeen.add(food.id);
    const prev = foodAt(food.id);
    if (!prev) {
      putFood({ id: food.id, x: food.x, y: food.y, tx: food.x, ty: food.y });
    } else {
      if (Math.hypot(food.x - prev.tx, food.y - prev.ty) > 300) {
        prev.x = food.x;
        prev.y = food.y;
      }
      prev.tx = food.x;
      prev.ty = food.y;
    }
  }
  for (const [id, slot] of Array.from(foodSlots)) {
    if (!foodSeen.has(id)) {
      foods.removeIdx(slot);
      foodSlots.delete(id);
      freeFoodSlots.push(slot);
    }
  }

  const mine = me ? msg.players.find((p) => p.id === me!.id) : null;
  if (mine && mine.cells.length > 0 && dead) {
    dead = false;
    deathOverlay.classList.add("hidden");
    document.body.classList.remove("player-dead");
    if (spectateName) send({ type: "spectate", stop: true });
    spectateName = null;
    spectatePlayerId = null;
    spectateMissingSince = null;
    spectateFallbackSent = false;
    spectateControls.hidden = true;
  }
  if (spectateName && spectatePlayerId) {
    const viewed = msg.players.find((player) => player.id === spectatePlayerId);
    if (viewed) {
      massEl.textContent = `Spectating: ${viewed.name}`;
    } else {
      const secondsLeft = Math.max(
        0,
        10 - Math.floor((Date.now() - (spectateMissingSince ?? Date.now())) / 1000),
      );
      massEl.textContent = `Waiting for ${spectateName} (${secondsLeft}s)`;
    }
  } else {
    massEl.textContent = mine ? `Mass: ${mine.mass}` : "Mass: —";
  }

  lbList.replaceChildren();
  for (const entry of msg.leaderboard) {
    const li = document.createElement("li");
    li.textContent = `${entry.name} · ${entry.mass}`;
    if (me && entry.id === me.id) li.className = "me";
    else if (entry.isBot) li.className = "bot";
    lbList.appendChild(li);
  }
}

let lastFrame = performance.now();
function advanceSmoothing(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  const k = 1 - Math.exp(-dt / SMOOTH_TAU);

  for (const s of cells.toArray()) {
    s.x += (s.tx - s.x) * k;
    s.y += (s.ty - s.y) * k;
    s.m += (s.tm - s.m) * k;
    const vx = (s.x - s.px) / Math.max(dt, 1e-4);
    const vy = (s.y - s.py) / Math.max(dt, 1e-4);
    s.px = s.x;
    s.py = s.y;
    const speed = Math.hypot(vx, vy);
    if (speed > 1) s.angle = Math.atan2(vy, vx);
    const targetStretch = Math.min(0.16, speed / 2400);
    s.wobbleV += ((targetStretch - s.wobble) * 140 - s.wobbleV * 9) * dt;
    s.wobble += s.wobbleV * dt;
  }

  for (const f of foods.toArray()) {
    f.x += (f.tx - f.x) * k;
    f.y += (f.ty - f.y) * k;
  }
}

function targetCamera() {
  if (!state) return null;
  const viewed = spectatePlayerId
    ? state.players.find((p) => p.id === spectatePlayerId)
    : me ? state.players.find((p) => p.id === me!.id) : null;
  if (!viewed || viewed.cells.length === 0) return null;
  let x = 0;
  let y = 0;
  let m = 0;
  for (const cell of viewed.cells) {
    const s = cellAt(cell.id);
    if (!s) continue;
    x += s.x * s.m;
    y += s.y * s.m;
    m += s.m;
  }
  return m > 0 ? { x: x / m, y: y / m, mass: m } : null;
}

function radius(mass: number): number {
  return Math.max(11, Math.sqrt(Math.max(mass, 1)) * 3.6);
}

function drawGrid(left: number, right: number, top: number, bottom: number): void {
  ctx.strokeStyle = "rgba(120, 144, 156, 0.13)";
  ctx.lineWidth = 1 / scale;
  ctx.beginPath();
  for (let x = Math.floor(left / 100) * 100; x < right; x += 100) {
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }
  for (let y = Math.floor(top / 100) * 100; y < bottom; y += 100) {
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
  }
  ctx.stroke();
}

function drawFood(food: FoodView, x: number, y: number): void {
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = food.color;
  ctx.beginPath();
  ctx.arc(x, y, food.r, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawVirus(v: GameState["viruses"][number]): void {
  ctx.fillStyle = "#5ed362";
  ctx.strokeStyle = "#2e9b45";
  ctx.lineWidth = 2 / scale;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const r = i % 2 === 0 ? v.r * 1.25 : v.r * 0.82;
    const x = v.x + Math.cos(a) * r;
    const y = v.y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawPellet(p: GameState["pellets"][number]): void {
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, TAU);
  ctx.fill();
}

function drawSquishedCellPath(
  x: number,
  y: number,
  r: number,
  angle: number,
  stretchX: number,
  stretchY: number,
  world: GameState["world"],
): void {
  const points: { x: number; y: number }[] = [];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const segments = 64;

  for (let i = 0; i < segments; i++) {
    const a = i / segments * TAU;
    const localX = Math.cos(a) * r * stretchX;
    const localY = Math.sin(a) * r * stretchY;
    points.push({
      x: clamp(x + localX * cos - localY * sin, 0, world.width),
      y: clamp(y + localX * sin + localY * cos, 0, world.height),
    });
  }

  const midpoint = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });
  ctx.beginPath();
  const first = midpoint(points[points.length - 1], points[0]);
  ctx.moveTo(first.x, first.y);
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const next = points[(i + 1) % points.length];
    const end = midpoint(point, next);
    ctx.quadraticCurveTo(point.x, point.y, end.x, end.y);
  }
  ctx.closePath();
}

function drawCell(
  cell: CellView,
  player: PlayerView,
  isMine: boolean,
  world: GameState["world"],
): void {
  const s = cellAt(cell.id);
  const x = s ? s.x : cell.x;
  const y = s ? s.y : cell.y;
  const m = s ? s.m : cell.mass;
  const r = radius(m);
  const wobble = s ? clamp(s.wobble, -0.25, 0.25) : 0;
  const angle = s ? s.angle : 0;
  const stretchX = 1 + wobble;
  const stretchY = 1 - wobble * 0.55;
  const extent = r * Math.max(stretchX, stretchY);

  ctx.save();
  ctx.fillStyle = player.color;
  ctx.strokeStyle = isMine ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.65)";
  ctx.lineWidth = (isMine ? 3 : 2) / scale;
  const touchesWall = x - extent < 0 || y - extent < 0 ||
    x + extent > world.width || y + extent > world.height;
  if (touchesWall) {
    drawSquishedCellPath(x, y, r, angle, stretchX, stretchY, world);
  } else {
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(stretchX, stretchY);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (r * scale < 12) return;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const nameSize = clamp(r * 0.42, 11 / scale, 34 / scale);
  ctx.font = `800 ${nameSize}px system-ui, sans-serif`;
  ctx.lineWidth = 3 / scale;
  ctx.strokeStyle = "rgba(0,0,0,.28)";
  ctx.fillStyle = "#fff";
  const nameWidth = ctx.measureText(player.name).width;
  const labelX = clamp(x, nameWidth / 2, world.width - nameWidth / 2);
  const nameY = clamp(y - r * 0.12, nameSize / 2, world.height - nameSize / 2);
  ctx.strokeText(player.name, labelX, nameY);
  ctx.fillText(player.name, labelX, nameY);
  if (r * scale > 34) {
    const mSize = clamp(r * 0.28, 9 / scale, 20 / scale);
    ctx.font = `600 ${mSize}px system-ui, sans-serif`;
    const massY = clamp(y + r * 0.35, mSize / 2, world.height - mSize / 2);
    ctx.strokeText(String(Math.round(m)), labelX, massY);
    ctx.fillText(String(Math.round(m)), labelX, massY);
  }
}

function render(now: number): void {
  frameCount++;
  if (now - fpsSampleAt >= 500) {
    fpsValue = frameCount * 1000 / (now - fpsSampleAt);
    frameCount = 0;
    fpsSampleAt = now;
  }
  advanceSmoothing(now);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);

  const target = targetCamera();
  if (target) {
    camera.x += (target.x - camera.x) * 0.16;
    camera.y += (target.y - camera.y) * 0.16;
    const wanted = clamp(Math.pow(60 / Math.max(target.mass, 20), 0.4), 0.28, 1.5);
    scale += (wanted - scale) * 0.08;
  }

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-camera.x, -camera.y);

  const left = camera.x - W / (2 * scale);
  const right = camera.x + W / (2 * scale);
  const top = camera.y - H / (2 * scale);
  const bottom = camera.y + H / (2 * scale);
  drawGrid(left, right, top, bottom);

  if (state) {
    for (const food of state.foods) {
      const f = foodAt(food.id);
      const fx = f ? f.x : food.x;
      const fy = f ? f.y : food.y;
      if (fx >= left && fx <= right && fy >= top && fy <= bottom) {
        drawFood(food, fx, fy);
      }
    }
    for (const v of state.viruses) drawVirus(v);
    for (const p of state.pellets) drawPellet(p);

    const drawable: { cell: CellView; player: PlayerView; mine: boolean }[] = [];
    for (const player of state.players) {
      for (const cell of player.cells) {
        drawable.push({ cell, player, mine: !!(me && player.id === me.id) });
      }
    }
    drawable.sort((a, b) => a.cell.mass - b.cell.mass);
    for (const item of drawable) {
      drawCell(item.cell, item.player, item.mine, state.world);
    }
  }
  ctx.restore();
  requestAnimationFrame(render);
}
requestAnimationFrame(render);

window.addEventListener("pointermove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});

setInterval(() => {
  if (!me || spectateName || !ws || ws.readyState !== WebSocket.OPEN) return;
  send({
    type: "input",
    // Send the cursor as a world point. The server then steers each cell from
    // its own position rather than applying one shared direction vector.
    targetX: camera.x + (mouse.x - W / 2) / scale,
    targetY: camera.y + (mouse.y - H / 2) / scale,
    split: pendingSplit,
    eject: pendingEject,
  });
  pendingSplit = false;
  pendingEject = false;
}, 33);

// UI events also travel through the lib event bus.
bus.on("ui:split", () => {
  if (spectateName) return;
  logger.debug("ui:split");
  pendingSplit = true;
});
bus.on("ui:eject", () => {
  if (spectateName) return;
  logger.debug("ui:eject");
  pendingEject = true;
});

window.addEventListener("keydown", (e) => {
  const target = e.target;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  ) return;
  if (e.code === "Space") {
    e.preventDefault();
    emitLocal("ui:split");
  } else if (e.key === "w" || e.key === "W") {
    emitLocal("ui:eject");
  }
});
el("split-btn").addEventListener("pointerdown", () => emitLocal("ui:split"));
el("eject-btn").addEventListener("pointerdown", () => emitLocal("ui:eject"));

bus.on("ui:play", (data: unknown) => {
  const { name, lobby } = unwrap<{ name: string; lobby: string }>(data);
  logger.info("ui:play", name, lobby);
  if (!ws || ws.readyState !== WebSocket.OPEN || selectedLobby !== lobby) {
    connect(lobby, name);
  } else {
    join(name);
  }
});
el("play").addEventListener("click", () => {
  emitLocal("ui:play", {
    name: (nameInput.value || "").trim() || "Anon",
    lobby: lobbySelect.value || "arena",
  });
});
el("spectate-random").addEventListener("click", () => {
  const lobby = lobbySelect.value || "arena";
  if (!ws || ws.readyState !== WebSocket.OPEN || selectedLobby !== lobby) {
    connect(lobby, "", true);
  } else {
    send({ type: "command", command: "/spectate @r" });
  }
});
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") el("play").click();
});

bus.on("ui:respawn", () => {
  logger.info("ui:respawn");
  send({ type: "respawn" });
  deathOverlay.classList.add("hidden");
});
el("respawn").addEventListener("click", () => emitLocal("ui:respawn"));

adminLogin.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isAdminPage) return;
  if (!adminNonce || !ws || ws.readyState !== WebSocket.OPEN) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      send({ type: "adminChallengeRequest" });
      adminStatus.textContent = "Refreshing secure sign-in. Click Unlock again in a moment.";
    } else {
      adminStatus.textContent = "Connecting to lobby; try Unlock again shortly.";
    }
    return;
  }
  const password = adminPassword.value;
  adminPassword.value = "";
  try {
    const proof = await adminProof(password, adminNonce);
    send({ type: "adminAuth", proof });
    adminStatus.textContent = "Checking password…";
    logger.info("admin:auth submitted");
  } catch (error) {
    logger.warn("admin:proof failed", error);
    appendChatMessage({
      name: "System",
      text: "Could not create an authentication proof in this browser.",
      system: true,
      error: true,
    });
  }
});

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = "";

  const spectateMatch = text.match(/^\/(?:spectate|spec)(?:\s+(.+))?$/i);
  if (spectateMatch) {
    appendChatMessage({ name: "You", text, system: false, color: "#546e7a" });
    send({ type: "command", command: text });
    return;
  }

  if (/^\/admin\s+logout$/i.test(text)) {
    send({ type: "command", command: text });
    return;
  }
  if (/^\/admin(?:\s|$)/i.test(text)) {
    appendChatMessage({
      name: "System",
      text: isAdminPage
        ? "Use the password field above to unlock admin commands."
        : "Admin sign-in is available on /agario/admin.",
      system: true,
      error: true,
    });
    return;
  }

  if (text.startsWith("/")) {
    logger.info("chat:command", text.split(/\s+/, 1)[0]);
    appendChatMessage({ name: "You", text, system: false, color: "#546e7a" });
    send({ type: "command", command: text });
    return;
  }

  send({ type: "chat", text });
});

adminLogout.addEventListener("click", () => {
  if (adminActive) send({ type: "command", command: "/admin logout" });
});

function cycleSpectate(offset: number): void {
  const players = state?.players ?? [];
  if (players.length === 0) return;
  const current = players.findIndex((player) => player.id === spectatePlayerId);
  const nextIndex = current < 0
    ? (offset > 0 ? 0 : players.length - 1)
    : (current + offset + players.length) % players.length;
  const next = players[nextIndex];
  if (next) send({ type: "spectate", targetId: next.id });
}
el("spectate-prev").addEventListener("click", () => cycleSpectate(-1));
el("spectate-next").addEventListener("click", () => cycleSpectate(1));
el("spectate-exit").addEventListener("click", () =>
  send({ type: "spectate", stop: true })
);

nameInput.value = "Player" + randomCeil(99, 10);
if (isAdminPage) logger.info("client:admin-page");
logger.info("client:ready", sessionId);
