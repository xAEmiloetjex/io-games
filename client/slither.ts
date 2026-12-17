/** Slither-style browser client, bundled separately from Agar. */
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
const glowCanvas = el<HTMLCanvasElement>("glow-layer");
let gl: WebGLRenderingContext | null = null;
let glowProgram: WebGLProgram | null = null;
let glowBuffer: WebGLBuffer | null = null;
let glowLocations: {
  position: number;
  uv: number;
  color: number;
} | null = null;
const startOverlay = el("start");
const deathOverlay = el("death");
const statusEl = el("status");
const nameInput = el<HTMLInputElement>("name");
const arenaSelect = el<HTMLSelectElement>("arena");
const arenaCurrent = el<HTMLSelectElement>("arena-current");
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
const isAdminPage = location.pathname === "/slitherio/admin";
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
interface SnakeView {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  score: number;
  segments: Point[];
}
interface FoodView extends Point {
  id: number;
  color: string;
  r: number;
  value: number;
}
interface State {
  type: "slitherState";
  tick: number;
  world: { width: number; height: number };
  players: SnakeView[];
  foods: FoodView[];
  leaderboard: { id: string; name: string; score: number; isBot: boolean }[];
}
interface SmoothSnake {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  score: number;
  bodyWidth: number;
  targetWidth: number;
  points: { x: number; y: number; tx: number; ty: number }[];
}

const logger = new Logger(`Slither/Client:${mkRandStr2(6, "0123456789abcdef")}`);
const bus = new EventEmitter();
const net = new EventEmitter();
bus.addChild(net, bus);

function initializeFoodGlow(): void {
  gl = glowCanvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
  });
  if (!gl) {
    logger.warn("WebGL unavailable; using canvas food glow fallback");
    resize();
    return;
  }
  const vertexSource = `
    attribute vec2 a_position;
    attribute vec2 a_uv;
    attribute vec3 a_color;
    varying vec2 v_uv;
    varying vec3 v_color;
    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
      v_uv = a_uv;
      v_color = a_color;
    }
  `;
  const fragmentSource = `
    precision mediump float;
    varying vec2 v_uv;
    varying vec3 v_color;
    void main() {
      float radius = length((v_uv - vec2(0.5)) * 2.0);
      float glow = pow(max(0.0, 1.0 - radius), 2.35) * 0.58;
      gl_FragColor = vec4(v_color, glow);
    }
  `;
  const compile = (kind: number, source: string): WebGLShader | null => {
    const shader = gl!.createShader(kind);
    if (!shader) return null;
    gl!.shaderSource(shader, source);
    gl!.compileShader(shader);
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
      logger.warn("food glow shader compile failed", gl!.getShaderInfoLog(shader));
      return null;
    }
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) {
    gl = null;
    return;
  }
  const program = gl.createProgram();
  if (!program) {
    gl = null;
    return;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    logger.warn("food glow shader link failed", gl.getProgramInfoLog(program));
    gl = null;
    return;
  }
  const buffer = gl.createBuffer();
  if (!buffer) {
    gl = null;
    return;
  }
  glowProgram = program;
  glowBuffer = buffer;
  glowLocations = {
    position: gl.getAttribLocation(program, "a_position"),
    uv: gl.getAttribLocation(program, "a_uv"),
    color: gl.getAttribLocation(program, "a_color"),
  };
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  resize();
}

function hexRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function drawFoodGlow(foodItems: FoodView[]): void {
  if (!gl || !glowProgram || !glowBuffer || !glowLocations) return;
  const vertices: number[] = [];
  for (const food of foodItems) {
    const sx = (food.x - camera.x) * zoom + width / 2;
    const sy = (food.y - camera.y) * zoom + height / 2;
    const radius = Math.max(12, (food.r * 3.5 + 9) * zoom);
    if (
      sx + radius < 0 || sx - radius > width ||
      sy + radius < 0 || sy - radius > height
    ) continue;
    const left = sx - radius;
    const right = sx + radius;
    const top = sy - radius;
    const bottom = sy + radius;
    const x0 = left / width * 2 - 1;
    const x1 = right / width * 2 - 1;
    const y0 = 1 - top / height * 2;
    const y1 = 1 - bottom / height * 2;
    const color = hexRgb(food.color);
    const quad = [
      [x0, y0, 0, 0], [x1, y0, 1, 0], [x1, y1, 1, 1],
      [x0, y0, 0, 0], [x1, y1, 1, 1], [x0, y1, 0, 1],
    ];
    for (const [x, y, u, v] of quad) {
      vertices.push(x, y, u, v, color[0], color[1], color[2]);
    }
  }

  gl.viewport(0, 0, glowCanvas.width, glowCanvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (!vertices.length) return;
  gl.useProgram(glowProgram);
  gl.bindBuffer(gl.ARRAY_BUFFER, glowBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW);
  const stride = 7 * Float32Array.BYTES_PER_ELEMENT;
  gl.enableVertexAttribArray(glowLocations.position);
  gl.vertexAttribPointer(glowLocations.position, 2, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(glowLocations.uv);
  gl.vertexAttribPointer(glowLocations.uv, 2, gl.FLOAT, false, stride, 2 * 4);
  gl.enableVertexAttribArray(glowLocations.color);
  gl.vertexAttribPointer(glowLocations.color, 3, gl.FLOAT, false, stride, 4 * 4);
  gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 7);
}

function unwrap<T>(value: unknown): T {
  return Array.isArray(value) && value.length === 1 ? value[0] as T : value as T;
}
function emitLocal(name: string, value: unknown): void {
  bus.emit(name, value).catch(() => {});
}
function emitNet(name: string, value: unknown): void {
  net.emit(name, value).catch(() => {});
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
  glowCanvas.width = Math.floor(width * dpr);
  glowCanvas.height = Math.floor(height * dpr);
  glowCanvas.style.width = `${width}px`;
  glowCanvas.style.height = `${height}px`;
  if (gl) gl.viewport(0, 0, glowCanvas.width, glowCanvas.height);
}
window.addEventListener("resize", resize);
resize();
initializeFoodGlow();

const snakes = new Vec<SmoothSnake>().allowUnsafe(true);
const snakeSlots = new Map<string, number>();
const freeSnakeSlots: number[] = [];
let nextSnakeSlot = 0;
const foods = new Map<number, FoodView>();
let state: State | null = null;
let me: { id: string; name: string } | null = null;
let socket: WebSocket | null = null;
let pendingName = "";
let selectedArena = "classic";
let connectedArena: string | null = null;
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
let mouse = { x: width / 2, y: height / 2 };
let camera = { x: 2000, y: 2000 };
let zoom = 1;
let boost = false;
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

function smoothSnake(id: string): SmoothSnake | null {
  const slot = snakeSlots.get(id);
  return slot === undefined ? null : snakes.getIdx(slot) as SmoothSnake;
}

function applyState(next: State): void {
  state = next;
  if (spectateName && spectatePlayerId) {
    const target = next.players.find((player) => player.id === spectatePlayerId);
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
        const otherPlayers = next.players.filter((player) =>
          player.id !== spectatePlayerId && player.id !== me?.id
        );
        const alternatives = otherPlayers.length
          ? otherPlayers
          : next.players.filter((player) => player.id !== spectatePlayerId);
        if (alternatives.length) {
          const target = alternatives[Math.floor(Math.random() * alternatives.length)];
          spectateFallbackSent = true;
          appendChatMessage({
            name: "System",
            text: `${spectateName} did not respawn; switching to ${target.name}.`,
            system: true,
          });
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
  const foodMap = new Map<number, FoodView>();
  for (const food of next.foods) foodMap.set(food.id, food);
  foods.clear();
  for (const [id, food] of foodMap) foods.set(id, food);

  for (const player of next.players) {
    seen.add(player.id);
    let smooth = smoothSnake(player.id);
    if (!smooth) {
      smooth = {
        id: player.id,
        name: player.name,
        color: player.color,
        isBot: player.isBot,
        score: player.score,
        bodyWidth: player.bodyWidth,
        targetWidth: player.bodyWidth,
        points: player.segments.map((point) => ({
          x: point.x,
          y: point.y,
          tx: point.x,
          ty: point.y,
        })),
      };
      const slot = freeSnakeSlots.pop() ?? nextSnakeSlot++;
      snakes.setIdx(slot, smooth);
      snakeSlots.set(player.id, slot);
    } else {
      smooth.name = player.name;
      smooth.color = player.color;
      smooth.isBot = player.isBot;
      smooth.score = player.score;
      smooth.targetWidth = player.bodyWidth;
      while (smooth.points.length > player.segments.length) smooth.points.pop();
      while (smooth.points.length < player.segments.length) {
        const tail = smooth.points.at(-1) ?? player.segments.at(-1)!;
        smooth.points.push({ x: tail.x, y: tail.y, tx: tail.x, ty: tail.y });
      }
      for (let i = 0; i < player.segments.length; i++) {
        smooth.points[i].tx = player.segments[i].x;
        smooth.points[i].ty = player.segments[i].y;
      }
    }
  }
  for (const [id, slot] of Array.from(snakeSlots)) {
    if (!seen.has(id)) {
      snakes.removeIdx(slot);
      snakeSlots.delete(id);
      freeSnakeSlots.push(slot);
    }
  }

  const mine = me ? next.players.find((player) => player.id === me!.id) : null;
  if (spectateName && spectatePlayerId) {
    const viewed = next.players.find((player) => player.id === spectatePlayerId);
    scoreEl.textContent = viewed
      ? `Spectating ${viewed.name} · Length ${viewed.score + viewed.segments.length} · Width ${Math.round(viewed.bodyWidth)}`
      : `Waiting for ${spectateName}`;
  } else if (mine) {
    scoreEl.textContent =
      `Length: ${mine.score + mine.segments.length} · Width ${Math.round(mine.bodyWidth)}`;
    if (dead) {
      dead = false;
      deathOverlay.classList.add("hidden");
      document.body.classList.remove("player-dead");
    }
  }

  leaderboard.replaceChildren();
  for (const entry of next.leaderboard) {
    const li = document.createElement("li");
    li.textContent = `${entry.name} · ${entry.score}`;
    if (me && entry.id === me.id) li.className = "me";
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
bus.on("net:slitherState", (data: unknown) => applyState(unwrap<State>(data)));
bus.on("net:adminChallenge", (data: unknown) => {
  const message = unwrap<{ nonce: string }>(data);
  adminNonce = message.nonce;
});
bus.on("net:adminAuthResult", (data: unknown) => {
  const message = unwrap<{ admin: boolean; message: string }>(data);
  adminActive = message.admin;
  adminStatus.textContent = adminActive ? "Admin unlocked" : message.message;
  adminStatus.style.color = adminActive ? "#7fea9f" : "#ff9a8b";
  adminLogin.hidden = !isAdminPage || adminActive;
  adminLogout.hidden = !adminActive;
  appendChatMessage({ name: "System", text: message.message, system: true });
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
      const target = state?.players.find((player) => player.id === spectatePlayerId);
      scoreEl.textContent = target
        ? `Spectating ${target.name} · Length ${target.score + target.segments.length} · Width ${Math.round(target.bodyWidth)}`
        : `Spectating ${spectateName}`;
    } else {
      scoreEl.textContent = me
        ? `Length: ${state?.players.find((player) => player.id === me!.id)?.score ?? 0}`
        : "Length: —";
      if (!me) startOverlay.classList.remove("hidden");
    }
  } else if (!message.ok && spectateFallbackSent) {
    spectateFallbackSent = false;
    spectateMissingSince = Date.now();
  }
  appendChatMessage({
    name: "System",
    text: message.message,
    system: true,
    error: !message.ok,
  });
});
bus.on("net:chat", (data: unknown) => {
  appendChatMessage(unwrap<{
    name: string;
    text: string;
    color?: string;
    system?: boolean;
  }>(data));
});
bus.on("net:chatError", (data: unknown) => {
  const message = unwrap<{ message: string }>(data);
  appendChatMessage({ name: "System", text: message.message, system: true, error: true });
});
bus.on("net:error", (data: unknown) => {
  const message = unwrap<{ message: string }>(data);
  statusEl.textContent = message.message;
  logger.warn("net:error", message.message);
});
bus.on("net:death", (data: unknown) => {
  const message = unwrap<{ killer: string }>(data);
  dead = true;
  document.body.classList.add("player-dead");
  deathMsg.textContent = message.killer
    ? `Your snake was eaten by ${message.killer}.`
    : "Your snake hit the arena edge.";
  deathOverlay.classList.remove("hidden");
  logger.info("net:death", message.killer);
});

function connect(
  name: string,
  arena: string,
  spectateRandom = false,
  joinOnConnect = true,
): void {
  pendingName = name;
  selectedArena = arena;
  connectedArena = arena;
  pendingPing = null;
  pingMs = null;
  arenaSelect.value = arena;
  arenaCurrent.value = arena;
  if (socket) {
    socket.onclose = null;
    socket.close();
  }
  socket = new WebSocket(
    `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/slitherio/ws?arena=${encodeURIComponent(arena)}`,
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
    adminNonce = null;
    adminActive = false;
    adminLogin.hidden = !isAdminPage;
    adminLogout.hidden = true;
    if (isAdminPage) adminStatus.textContent = "Disconnected · reconnect to unlock admin.";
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

function drawGrid(left: number, right: number, top: number, bottom: number): void {
  ctx.strokeStyle = "rgba(140,180,160,.08)";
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

function drawSnake(player: SnakeView): void {
  const smooth = smoothSnake(player.id);
  if (!smooth || smooth.points.length === 0) return;
  const points = smooth.points;
  const bodyWidth = smooth.bodyWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.strokeStyle = "#13211f";
  ctx.lineWidth = bodyWidth + 7;
  ctx.stroke();
  ctx.strokeStyle = player.color;
  ctx.lineWidth = bodyWidth;
  ctx.stroke();

  const head = points[0];
  const next = points[1] ?? head;
  const angle = Math.atan2(head.y - next.y, head.x - next.x);
  const eyeForward = bodyWidth * 0.35;
  for (const side of [-1, 1]) {
    const eyeX = head.x + Math.cos(angle + side * 0.62) * eyeForward;
    const eyeY = head.y + Math.sin(angle + side * 0.62) * eyeForward;
    ctx.fillStyle = "#f4fff8";
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, bodyWidth * 0.18, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#182321";
    ctx.beginPath();
    ctx.arc(
      eyeX + Math.cos(angle) * bodyWidth * 0.06,
      eyeY + Math.sin(angle) * bodyWidth * 0.06,
      bodyWidth * 0.075,
      0,
      TAU,
    );
    ctx.fill();
  }

  if (zoom > 0.56) {
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,.82)";
    ctx.fillText(player.name, head.x, head.y - bodyWidth * 1.15);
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
  const blend = 1 - Math.exp(-dt / 0.08);
  for (const snake of snakes.toArray()) {
    snake.bodyWidth = lerp(snake.bodyWidth, snake.targetWidth, blend);
    for (const point of snake.points) {
      point.x = lerp(point.x, point.tx, blend);
      point.y = lerp(point.y, point.ty, blend);
    }
  }

  const followedId = spectatePlayerId ?? me?.id;
  const followed = followedId ? state?.players.find((player) => player.id === followedId) : null;
  const followedSmooth = followed ? smoothSnake(followed.id) : null;
  if (followedSmooth?.points[0]) {
    camera.x = lerp(camera.x, followedSmooth.points[0].x, 1 - Math.exp(-dt * 4));
    camera.y = lerp(camera.y, followedSmooth.points[0].y, 1 - Math.exp(-dt * 4));
    const desiredZoom = clamp(
      1.05 - followedSmooth.points.length * 0.0025 -
        (followedSmooth.bodyWidth - 23) * 0.012,
      0.42,
      1.05,
    );
    zoom = lerp(zoom, desiredZoom, 1 - Math.exp(-dt * 2));
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#10191d";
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
    for (const food of state.foods) {
      if (food.x < left || food.x > right || food.y < top || food.y > bottom) continue;
      ctx.fillStyle = food.color;
      ctx.globalAlpha = 0.13;
      ctx.beginPath();
      ctx.arc(food.x, food.y, food.r * 3.2, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.shadowColor = food.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(food.x, food.y, food.r, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    for (const player of state.players) drawSnake(player);
    ctx.strokeStyle = "rgba(255,255,255,.2)";
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, state.world.width, state.world.height);
  }
  ctx.restore();
  drawFoodGlow(state?.foods ?? []);
  requestAnimationFrame(render);
}
requestAnimationFrame(render);

window.addEventListener("pointermove", (event) => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
});
window.addEventListener("keydown", (event) => {
  if (
    event.code === "Space" && !spectateName &&
    !(event.target instanceof HTMLInputElement)
  ) {
    event.preventDefault();
    boost = true;
  }
});
window.addEventListener("keyup", (event) => {
  if (event.code === "Space") boost = false;
});

setInterval(() => {
  if (!me || dead || spectateName || !socket || socket.readyState !== WebSocket.OPEN) return;
  send({
    type: "input",
    targetX: camera.x + (mouse.x - width / 2) / zoom,
    targetY: camera.y + (mouse.y - height / 2) / zoom,
    boost,
  });
}, 50);

el("play").addEventListener("click", () => {
  const name = (nameInput.value || "").trim() || "Anon";
  const arena = arenaSelect.value || selectedArena;
  if (socket?.readyState === WebSocket.OPEN && connectedArena === arena && me) {
    return;
  } else if (socket?.readyState === WebSocket.OPEN && connectedArena === arena) {
    send({ type: "join", name });
  } else {
    connect(name, arena);
  }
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

adminLogin.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isAdminPage) return;
  if (!adminNonce || !socket || socket.readyState !== WebSocket.OPEN) {
    if (socket?.readyState === WebSocket.OPEN) {
      send({ type: "adminChallengeRequest" });
      adminStatus.textContent = "Refreshing sign-in challenge; click Unlock again.";
    } else {
      adminStatus.textContent = "Connecting to Slither lobby…";
    }
    return;
  }
  const password = adminPassword.value;
  adminPassword.value = "";
  try {
    const proof = await adminProof(password, adminNonce);
    send({ type: "adminAuth", proof });
    adminStatus.textContent = "Checking password…";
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
  if (/^\/admin\s+logout$/i.test(text)) {
    send({ type: "command", command: text });
    return;
  }
  if (/^\/admin(?:\s|$)/i.test(text)) {
    appendChatMessage({
      name: "System",
      text: isAdminPage
        ? "Use the password field above to unlock admin commands."
        : "Admin sign-in is available at /slitherio/admin.",
      system: true,
      error: true,
    });
    return;
  }
  if (text.startsWith("/")) {
    appendChatMessage({ name: "You", text, color: "#b9e8c9" });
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
  if (!players.length) return;
  const current = players.findIndex((player) => player.id === spectatePlayerId);
  const index = current < 0
    ? (offset > 0 ? 0 : players.length - 1)
    : (current + offset + players.length) % players.length;
  send({ type: "spectate", targetId: players[index].id });
}
el("spectate-prev").addEventListener("click", () => cycleSpectate(-1));
el("spectate-next").addEventListener("click", () => cycleSpectate(1));
el("spectate-exit").addEventListener("click", () =>
  send({ type: "spectate", stop: true })
);

nameInput.value = `Snake${randomCeil(99, 10)}`;
async function loadArenas(): Promise<void> {
  try {
    const response = await fetch("/slitherio/api/arenas");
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
    else {
      for (const select of [arenaSelect, arenaCurrent]) {
        const option = document.createElement("option");
        option.value = "classic";
        option.textContent = "classic";
        select.appendChild(option);
      }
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
  if (arena && arena !== connectedArena) connect(me?.name ?? nameInput.value ?? "Anon", arena);
});
arenaSelect.addEventListener("change", () => {
  selectedArena = arenaSelect.value;
  arenaCurrent.value = selectedArena;
});
loadArenas();
logger.info("client:ready");
