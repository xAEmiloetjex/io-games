/** Diep-style browser client, bundled separately from Agar and Slither. */
import { Vec } from "../lib/std/vector/index.ts";
import { EventEmitter } from "../lib/std/ddrm/Events_3.ts";
import { Logger } from "../lib/std/ddrm/logger.ts";
import { mkRandStr2, randomCeil } from "../lib/std/ddrm/core/utils/common.ts";

const TAU = Math.PI * 2;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const canvas = el<HTMLCanvasElement>("game");
const ctx = canvas.getContext("2d")!;
const startOverlay = el("start");
const deathOverlay = el("death");
const statusEl = el("status");
const nameInput = el<HTMLInputElement>("name");
const scoreEl = el("score");
const deathMsg = el("death-msg");
const debugToggle = el<HTMLButtonElement>("debug-toggle");
const debugPanel = el<HTMLElement>("debug-panel");
const debugFps = el<HTMLElement>("debug-fps");
const debugPing = el<HTMLElement>("debug-ping");
const debugUp = el<HTMLElement>("debug-up");
const debugDown = el<HTMLElement>("debug-down");
const debugConnection = el<HTMLElement>("debug-connection");
const debugQueued = el<HTMLElement>("debug-queued");
const leaderboard = el<HTMLOListElement>("lb-list");
const arenaSelect = el<HTMLSelectElement>("arena");
const arenaCurrent = el<HTMLSelectElement>("arena-current");
const chatBox = el<HTMLElement>("chat-box");
const chatHide = el<HTMLButtonElement>("chat-hide");
const chatShow = el<HTMLButtonElement>("chat-show");
const chatMessages = el<HTMLUListElement>("chat-messages");
const chatInput = el<HTMLInputElement>("chat-input");
const chatForm = el<HTMLFormElement>("chat-form");
const adminStatus = el<HTMLElement>("admin-status");
const adminHint = el<HTMLElement>("admin-hint");
const adminLogin = el<HTMLFormElement>("admin-login");
const adminPassword = el<HTMLInputElement>("admin-password");
const adminLogout = el<HTMLButtonElement>("admin-logout");
const spectateControls = el<HTMLElement>("spectate-controls");
const spectateLabel = el<HTMLElement>("spectate-label");
const isAdminPage = location.pathname === "/diepio/admin";
adminStatus.hidden = !isAdminPage;
adminHint.hidden = !isAdminPage;
adminLogin.hidden = !isAdminPage;
chatHide.addEventListener("click", () => {
  chatBox.hidden = true;
  chatShow.hidden = false;
});
chatShow.addEventListener("click", () => {
  chatBox.hidden = false;
  chatShow.hidden = true;
});

interface Point {
  x: number;
  y: number;
}
interface PlayerView {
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
interface ShapeView extends Point {
  id: number;
  sides: number;
  radius: number;
  health: number;
  maxHealth: number;
  color: string;
  score: number;
}
interface BulletView extends Point {
  id: number;
  ownerId: string;
  color: string;
  radius: number;
}
interface State {
  type: "diepState";
  tick: number;
  world: { width: number; height: number };
  players: PlayerView[];
  shapes: ShapeView[];
  bullets: BulletView[];
  leaderboard: { id: string; name: string; score: number; level: number; isBot: boolean }[];
}
interface SmoothPlayer extends PlayerView {
  tx: number;
  ty: number;
}

const logger = new Logger(`Diep/Client:${mkRandStr2(6, "0123456789abcdef")}`);
const bus = new EventEmitter();
const net = new EventEmitter();
bus.addChild(net, bus);

function unwrap<T>(value: unknown): T {
  return Array.isArray(value) && value.length === 1 ? value[0] as T : value as T;
}
function emitLocal(name: string, value: unknown): void {
  bus.emit(name, value).catch(() => {});
}
function emitNet(name: string, value: unknown): void {
  net.emit(name, value).catch(() => {});
}
function appendChat(message: {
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
  while (chatMessages.children.length > 60) chatMessages.firstElementChild?.remove();
  chatMessages.scrollTop = chatMessages.scrollHeight;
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

let width = 0;
let height = 0;
let dpr = 1;
function resize(): void {
  dpr = window.devicePixelRatio || 1;
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}
window.addEventListener("resize", resize);
resize();

const players = new Vec<SmoothPlayer>().allowUnsafe(true);
const playerSlots = new Map<string, number>();
const freeSlots: number[] = [];
let nextSlot = 0;
let shapes: ShapeView[] = [];
let bullets: BulletView[] = [];
let state: State | null = null;
let me: { id: string; name: string } | null = null;
let socket: WebSocket | null = null;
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
let pendingName = "";
let selectedArena = "classic";
let connectedArena: string | null = null;
let camera = { x: 2100, y: 2100 };
let zoom = 1;
let mouse = { x: width / 2, y: height / 2 };
const keys = new Set<string>();
let shooting = false;
let dead = false;
let adminNonce: string | null = null;
let adminActive = false;
let spectateName: string | null = null;
let spectatePlayerId: string | null = null;
let spectateMissingSince: number | null = null;
let spectateFallbackSent = false;
let lastFrame = performance.now();

function send(value: unknown): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  const serialized = JSON.stringify(value);
  socket.send(serialized);
  bytesSent += networkEncoder.encode(serialized).byteLength;
  messagesSent++;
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

  if (!socket || socket.readyState !== WebSocket.OPEN) {
    pendingPing = null;
    pingMs = null;
  } else if (!debugPanel.hidden) {
    if (pendingPing && now - pendingPing.startedAt > 3000) pendingPing = null;
    if (!pendingPing) {
      const id = ++pingSequence;
      pendingPing = { id, startedAt: now };
      send({ type: "debugPing", id });
    }
  }

  debugFps.textContent = fpsValue > 0 ? `${fpsValue.toFixed(1)} FPS` : "—";
  debugPing.textContent = pingMs === null ? "—" : `${pingMs.toFixed(0)} ms`;
  debugConnection.textContent = socket?.readyState === WebSocket.OPEN
    ? "Connected"
    : "Disconnected";
  debugQueued.textContent = socket?.readyState === WebSocket.OPEN
    ? `${socket.bufferedAmount} B`
    : "—";
}, 500);
function getPlayer(id: string): SmoothPlayer | null {
  const slot = playerSlots.get(id);
  return slot === undefined ? null : players.getIdx(slot) as SmoothPlayer;
}

function applyState(next: State): void {
  state = next;
  shapes = next.shapes;
  bullets = next.bullets;
  if (spectateName && spectatePlayerId) {
    const target = next.players.find((player) => player.id === spectatePlayerId);
    if (target) {
      if (spectateMissingSince !== null) {
        appendChat({ name: "System", text: `${spectateName} respawned; resuming spectate.`, system: true });
      }
      spectateMissingSince = null;
      spectateFallbackSent = false;
      spectateLabel.textContent = target.name;
    } else {
      if (spectateMissingSince === null) {
        spectateMissingSince = Date.now();
        appendChat({
          name: "System",
          text: `${spectateName} was destroyed. Waiting up to 10 seconds for a respawn.`,
          system: true,
        });
      }
      const elapsed = Date.now() - spectateMissingSince;
      if (elapsed >= 10_000 && !spectateFallbackSent) {
        const others = next.players.filter((player) =>
          player.id !== spectatePlayerId && player.id !== me?.id
        );
        const candidates = others.length
          ? others
          : next.players.filter((player) => player.id !== spectatePlayerId);
        if (candidates.length) {
          const target = candidates[Math.floor(Math.random() * candidates.length)];
          spectateFallbackSent = true;
          appendChat({ name: "System", text: `Switching spectate to ${target.name}.`, system: true });
          send({ type: "spectate", targetId: target.id });
        } else {
          spectateMissingSince = Date.now();
        }
      }
      const secondsLeft = Math.max(0, 10 - Math.floor(elapsed / 1000));
      spectateLabel.textContent = `Waiting: ${spectateName} (${secondsLeft}s)`;
    }
  }

  const seen = new Set<string>();
  for (const player of next.players) {
    seen.add(player.id);
    const current = getPlayer(player.id);
    if (!current) {
      const value: SmoothPlayer = { ...player, tx: player.x, ty: player.y };
      const slot = freeSlots.pop() ?? nextSlot++;
      players.setIdx(slot, value);
      playerSlots.set(player.id, slot);
    } else {
      current.name = player.name;
      current.color = player.color;
      current.isBot = player.isBot;
      current.angle = player.angle;
      current.radius = player.radius;
      current.health = player.health;
      current.score = player.score;
      current.level = player.level;
      current.tx = player.x;
      current.ty = player.y;
    }
  }
  for (const [id, slot] of Array.from(playerSlots)) {
    if (!seen.has(id)) {
      players.removeIdx(slot);
      playerSlots.delete(id);
      freeSlots.push(slot);
    }
  }

  const own = me ? next.players.find((player) => player.id === me!.id) : null;
  const viewed = spectatePlayerId
    ? next.players.find((player) => player.id === spectatePlayerId)
    : own;
  if (viewed) {
    scoreEl.textContent = spectateName
      ? `Spectating ${viewed.name} · Score ${viewed.score}`
      : `Score: ${viewed.score} · Level ${viewed.level}`;
    if (dead) {
      dead = false;
      deathOverlay.classList.add("hidden");
      document.body.classList.remove("player-dead");
    }
  } else if (spectateName) {
    scoreEl.textContent = `Waiting for ${spectateName}`;
  }
  leaderboard.replaceChildren();
  for (const row of next.leaderboard) {
    const li = document.createElement("li");
    li.textContent = `${row.name} · ${row.score}`;
    if (me && row.id === me.id) li.className = "me";
    leaderboard.appendChild(li);
  }
}

bus.on("child::message", (data: unknown) => {
  const message = unwrap<Record<string, unknown>>(data);
  emitLocal(`net:${String(message.type)}`, message);
});
bus.on("net:joined", (data: unknown) => {
  const message = unwrap<{ player: { id: string; name: string } }>(data);
  me = message.player;
  dead = false;
  spectateName = null;
  spectatePlayerId = null;
  spectateMissingSince = null;
  spectateFallbackSent = false;
  spectateControls.hidden = true;
  statusEl.textContent = `Playing as ${me.name}`;
  startOverlay.classList.add("hidden");
  logger.info("net:joined", me.name);
});
bus.on("net:diepState", (data: unknown) => applyState(unwrap<State>(data)));
bus.on("net:error", (data: unknown) => {
  const message = unwrap<{ message: string }>(data);
  statusEl.textContent = message.message;
  appendChat({ name: "System", text: message.message, system: true, error: true });
});
bus.on("net:death", (data: unknown) => {
  const message = unwrap<{ killer: string }>(data);
  dead = true;
  document.body.classList.add("player-dead");
  deathMsg.textContent = `Your tank was destroyed by ${message.killer}.`;
  deathOverlay.classList.remove("hidden");
});
bus.on("net:adminChallenge", (data: unknown) => {
  adminNonce = unwrap<{ nonce: string }>(data).nonce;
});
bus.on("net:adminAuthResult", (data: unknown) => {
  const message = unwrap<{ admin: boolean; message: string }>(data);
  adminActive = message.admin;
  adminStatus.textContent = adminActive ? "Admin unlocked" : message.message;
  adminStatus.style.color = adminActive ? "#2e8b57" : "#c62828";
  adminLogin.hidden = !isAdminPage || adminActive;
  adminLogout.hidden = !adminActive;
  appendChat({ name: "System", text: message.message, system: true });
});
bus.on("net:commandResult", (data: unknown) => {
  const message = unwrap<{
    ok: boolean;
    admin: boolean;
    message: string;
    spectate?: { id: string; name: string } | null;
  }>(data);
  adminActive = message.admin;
  adminLogin.hidden = !isAdminPage || adminActive;
  adminLogout.hidden = !adminActive;
  if ("spectate" in message) {
    spectateName = message.spectate?.name ?? null;
    spectatePlayerId = message.spectate?.id ?? null;
    spectateMissingSince = null;
    spectateFallbackSent = false;
    spectateControls.hidden = !spectateName;
    if (spectateName) {
      deathOverlay.classList.add("hidden");
      document.body.classList.remove("player-dead");
      startOverlay.classList.add("hidden");
      statusEl.textContent = `Spectating ${spectateName}`;
      spectateLabel.textContent = spectateName;
    } else if (!me) {
      startOverlay.classList.remove("hidden");
    }
  } else if (!message.ok && spectateFallbackSent) {
    spectateFallbackSent = false;
    spectateMissingSince = Date.now();
  }
  appendChat({ name: "System", text: message.message, system: true, error: !message.ok });
});
bus.on("net:chat", (data: unknown) => appendChat(unwrap<{
  name: string;
  text: string;
  color?: string;
  system?: boolean;
}>(data)));
bus.on("net:chatError", (data: unknown) => {
  const message = unwrap<{ message: string }>(data);
  appendChat({ name: "System", text: message.message, system: true, error: true });
});

function drawGrid(left: number, right: number, top: number, bottom: number): void {
  ctx.strokeStyle = "rgba(110,135,155,.13)";
  ctx.lineWidth = 1 / zoom;
  ctx.beginPath();
  for (let x = Math.floor(left / 80) * 80; x < right; x += 80) {
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }
  for (let y = Math.floor(top / 80) * 80; y < bottom; y += 80) {
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
  }
  ctx.stroke();
}

function drawShape(shape: ShapeView): void {
  ctx.save();
  ctx.translate(shape.x, shape.y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = shape.color;
  ctx.strokeStyle = "rgba(50,60,70,.38)";
  ctx.lineWidth = 3 / zoom;
  ctx.beginPath();
  for (let i = 0; i < shape.sides; i++) {
    const angle = -Math.PI / 2 + i * TAU / shape.sides;
    const x = Math.cos(angle) * shape.radius;
    const y = Math.sin(angle) * shape.radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (shape.health < shape.maxHealth) {
    const width = shape.radius * 1.7;
    ctx.fillStyle = "rgba(40,50,60,.65)";
    ctx.fillRect(-width / 2, shape.radius + 8, width, 4 / zoom);
    ctx.fillStyle = "#69d69a";
    ctx.fillRect(-width / 2, shape.radius + 8, width * shape.health / shape.maxHealth, 4 / zoom);
  }
  ctx.restore();
}

function drawTank(player: PlayerView): void {
  const tank = getPlayer(player.id);
  const x = tank?.x ?? player.x;
  const y = tank?.y ?? player.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(player.angle);
  ctx.fillStyle = "#5b6872";
  ctx.strokeStyle = "rgba(30,40,50,.48)";
  ctx.lineWidth = 3 / zoom;
  ctx.fillRect(0, -7, player.radius + 17, 14);
  ctx.strokeRect(0, -7, player.radius + 17, 14);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(x, y, player.radius, 0, TAU);
  ctx.fillStyle = player.color;
  ctx.fill();
  ctx.strokeStyle = "rgba(35,45,55,.55)";
  ctx.lineWidth = 3 / zoom;
  ctx.stroke();
  const barW = player.radius * 2;
  ctx.fillStyle = "rgba(30,40,50,.7)";
  ctx.fillRect(x - barW / 2, y + player.radius + 7, barW, 5 / zoom);
  ctx.fillStyle = "#65d994";
  ctx.fillRect(x - barW / 2, y + player.radius + 7, barW * player.health / 100, 5 / zoom);
  if (zoom > 0.62) {
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#33424d";
    ctx.fillText(player.name, x, y - player.radius - 8);
  }
}

function render(now: number): void {
  frameCount++;
  if (now - fpsSampleAt >= 500) {
    fpsValue = frameCount * 1000 / (now - fpsSampleAt);
    frameCount = 0;
    fpsSampleAt = now;
  }
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  const blend = 1 - Math.exp(-dt / 0.085);
  for (const player of players.toArray()) {
    player.x = lerp(player.x, player.tx, blend);
    player.y = lerp(player.y, player.ty, blend);
  }

  const targetId = spectatePlayerId ?? me?.id;
  const followed = targetId ? state?.players.find((player) => player.id === targetId) : null;
  const smooth = followed ? getPlayer(followed.id) : null;
  if (followed && smooth) {
    camera.x = lerp(camera.x, smooth.x, 1 - Math.exp(-dt * 4));
    camera.y = lerp(camera.y, smooth.y, 1 - Math.exp(-dt * 4));
    zoom = lerp(zoom, clamp(1 - followed.level * 0.012, 0.48, 1), 1 - Math.exp(-dt * 2));
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#e8edf2";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camera.x, -camera.y);
  const left = camera.x - width / (2 * zoom);
  const right = camera.x + width / (2 * zoom);
  const top = camera.y - height / (2 * zoom);
  const bottom = camera.y + height / (2 * zoom);
  drawGrid(left, right, top, bottom);
  if (state) {
    for (const shape of state.shapes) {
      if (shape.x >= left - 60 && shape.x <= right + 60 && shape.y >= top - 60 && shape.y <= bottom + 60) {
        drawShape(shape);
      }
    }
    for (const bullet of state.bullets) {
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius, 0, TAU);
      ctx.fillStyle = bullet.color;
      ctx.fill();
      ctx.strokeStyle = "rgba(35,45,55,.45)";
      ctx.lineWidth = 1.5 / zoom;
      ctx.stroke();
    }
    for (const player of state.players) drawTank(player);
    ctx.strokeStyle = "rgba(65,80,95,.35)";
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, state.world.width, state.world.height);
  }
  ctx.restore();
  requestAnimationFrame(render);
}
requestAnimationFrame(render);

window.addEventListener("pointermove", (event) => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
});
canvas.addEventListener("pointerdown", (event) => {
  if (event.button === 0) shooting = true;
});
window.addEventListener("pointerup", () => shooting = false);
window.addEventListener("keydown", (event) => {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  ) return;
  if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].includes(event.code)) {
    keys.add(event.code);
    event.preventDefault();
  }
  if (event.code === "Space") {
    shooting = true;
    event.preventDefault();
  }
});
window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
  if (event.code === "Space") shooting = false;
});
setInterval(() => {
  if (!me || dead || spectateName || !socket || socket.readyState !== WebSocket.OPEN) return;
  const moveX = Number(keys.has("KeyD") || keys.has("ArrowRight")) -
    Number(keys.has("KeyA") || keys.has("ArrowLeft"));
  const moveY = Number(keys.has("KeyS") || keys.has("ArrowDown")) -
    Number(keys.has("KeyW") || keys.has("ArrowUp"));
  send({
    type: "input",
    moveX,
    moveY,
    aimX: camera.x + (mouse.x - width / 2) / zoom,
    aimY: camera.y + (mouse.y - height / 2) / zoom,
    shoot: shooting,
  });
}, 33);

function connect(
  name: string,
  arena: string,
  spectateRandom = false,
  joinOnConnect = true,
): void {
  pendingName = spectateRandom ? "" : name;
  selectedArena = arena;
  connectedArena = arena;
  arenaSelect.value = arena;
  arenaCurrent.value = arena;
  pendingPing = null;
  pingMs = null;
  if (socket) {
    socket.onclose = null;
    socket.close();
  }
  socket = new WebSocket(
    `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/diepio/ws?arena=${encodeURIComponent(arena)}`,
  );
  statusEl.textContent = "Connecting…";
  socket.onopen = () => {
    statusEl.textContent = joinOnConnect || spectateRandom
      ? "Connected · joining…"
      : "Connected · waiting for Play or Spectate";
    if (isAdminPage) send({ type: "adminChallengeRequest" });
    if (spectateRandom) send({ type: "command", command: "/spectate @r" });
    else if (joinOnConnect) send({ type: "join", name: pendingName });
  };
  socket.onclose = () => {
    pendingPing = null;
    pingMs = null;
    statusEl.textContent = "Disconnected — refresh to reconnect";
    startOverlay.classList.remove("hidden");
    me = null;
    connectedArena = null;
    adminActive = false;
    adminNonce = null;
    adminLogin.hidden = !isAdminPage;
    adminLogout.hidden = true;
  };
  socket.onmessage = (event) => {
    const raw = String(event.data);
    bytesReceived += networkEncoder.encode(raw).byteLength;
    messagesReceived++;
    try {
      const message = JSON.parse(raw) as Record<string, unknown>;
      if (message.type === "debugPong") {
        if (pendingPing && message.id === pendingPing.id) {
          pingMs = performance.now() - pendingPing.startedAt;
          pendingPing = null;
        }
        return;
      }
      emitNet("message", message);
    } catch {
      logger.warn("net:invalid-message");
    }
  };
}

adminLogin.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isAdminPage) return;
  if (!adminNonce || !socket || socket.readyState !== WebSocket.OPEN) {
    if (socket?.readyState === WebSocket.OPEN) {
      send({ type: "adminChallengeRequest" });
      adminStatus.textContent = "Refreshing sign-in challenge; click Unlock again.";
    } else {
      adminStatus.textContent = "Connecting to Diep lobby…";
    }
    return;
  }
  const password = adminPassword.value;
  adminPassword.value = "";
  try {
    send({ type: "adminAuth", proof: await adminProof(password, adminNonce) });
    adminStatus.textContent = "Checking password…";
  } catch (error) {
    logger.warn("admin:proof failed", error);
    appendChat({ name: "System", text: "Could not create an authentication proof.", system: true, error: true });
  }
});

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = "";
  if (/^\/admin\s+logout$/i.test(text)) {
    send({ type: "command", command: text });
  } else if (/^\/admin(?:\s|$)/i.test(text)) {
    appendChat({
      name: "System",
      text: isAdminPage ? "Use the password field above to unlock admin commands." : "Admin sign-in is at /diepio/admin.",
      system: true,
      error: true,
    });
  } else if (text.startsWith("/")) {
    appendChat({ name: "You", text });
    send({ type: "command", command: text });
  } else {
    send({ type: "chat", text });
  }
});
adminLogout.addEventListener("click", () => {
  if (adminActive) send({ type: "command", command: "/admin logout" });
});
function cycleSpectate(offset: number): void {
  const list = state?.players ?? [];
  if (!list.length) return;
  const current = list.findIndex((player) => player.id === spectatePlayerId);
  const index = current < 0
    ? (offset > 0 ? 0 : list.length - 1)
    : (current + offset + list.length) % list.length;
  send({ type: "spectate", targetId: list[index].id });
}
el("spectate-prev").addEventListener("click", () => cycleSpectate(-1));
el("spectate-next").addEventListener("click", () => cycleSpectate(1));
el("spectate-exit").addEventListener("click", () =>
  send({ type: "spectate", stop: true })
);

el("play").addEventListener("click", () => {
  const name = (nameInput.value || "").trim() || "Anon";
  const arena = arenaSelect.value || selectedArena;
  if (socket?.readyState === WebSocket.OPEN && connectedArena === arena && me) return;
  if (socket?.readyState === WebSocket.OPEN && connectedArena === arena) send({ type: "join", name });
  else connect(name, arena);
});
el("spectate-random").addEventListener("click", () => {
  const arena = arenaSelect.value || selectedArena;
  if (!socket || socket.readyState !== WebSocket.OPEN || connectedArena !== arena) {
    connect(nameInput.value || "Spectator", arena, true);
  } else {
    send({ type: "command", command: "/spectate @r" });
  }
});
nameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") el("play").click();
});
el("respawn").addEventListener("click", () => {
  dead = false;
  deathOverlay.classList.add("hidden");
  document.body.classList.remove("player-dead");
  send({ type: "respawn" });
});

nameInput.value = `Tank${randomCeil(99, 10)}`;
async function loadArenas(): Promise<void> {
  try {
    const response = await fetch("/diepio/api/arenas");
    const arenas = await response.json() as {
      name: string;
      players: number;
      occupied: number;
      max_players: number;
      default: boolean;
      dynamic: boolean;
    }[];
    arenaSelect.replaceChildren();
    arenaCurrent.replaceChildren();
    for (const arena of arenas) {
      for (const select of [arenaSelect, arenaCurrent]) {
        const option = document.createElement("option");
        option.value = arena.name;
        option.textContent = `${arena.name} (${arena.occupied}/${arena.max_players})`;
        if (arena.default) option.selected = true;
        select.appendChild(option);
      }
    }
    if (arenas.length) {
      selectedArena = arenaSelect.value;
      arenaCurrent.hidden = false;
    }
    if (arenas.some((arena) => arena.dynamic)) {
      connect(nameInput.value || "Spectator", selectedArena, false, false);
    }
  } catch (error) {
    logger.warn("arenas:load failed", error);
    statusEl.textContent = "Could not load arenas.";
  }
}
arenaCurrent.addEventListener("change", () => {
  const arena = arenaCurrent.value;
  if (arena && arena !== connectedArena) connect(me?.name ?? nameInput.value, arena);
});
arenaSelect.addEventListener("change", () => {
  selectedArena = arenaSelect.value;
  arenaCurrent.value = selectedArena;
});
loadArenas();
logger.info("client:ready");
