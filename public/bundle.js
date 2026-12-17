// lib/std/ddrm/core/utils/maps.ts
function trueMap() {
  let map_store = Array();
  function entries() {
    return [
      ...map_store
    ];
  }
  function keys() {
    return map_store.map((item) => item[0]);
  }
  function values() {
    return map_store.map((item) => item[1]);
  }
  function length() {
    return map_store.length;
  }
  function set(key, value) {
    if (has(key)) del(key);
    return map_store.push([
      key,
      value
    ]);
  }
  function get(key) {
    const item = map_store.find((_item) => _item[0] === key);
    if (item) {
      return item[1];
    } else {
      console.error(new Error("Key not found"));
      return void 0;
    }
  }
  function has(key) {
    try {
      return map_store.some((item) => item[0] === key);
    } catch (e) {
      return false;
    }
  }
  function del(key) {
    return map_store = map_store.filter((item) => item[0] !== key);
  }
  function clear() {
    return map_store = [];
  }
  function insert(map) {
    return map_store = [
      ...map_store,
      ...map
    ];
  }
  function replace(map) {
    return map_store = map;
  }
  function toHumanMap() {
    let new_store = [];
    map_store.forEach((item) => {
      new_store.push({
        key: item[0],
        value: item[1]
      });
    });
    return new_store;
  }
  const operators = {
    set,
    get,
    has,
    del,
    entries,
    keys,
    values,
    length
  };
  const aliases = {
    delete: del,
    all: entries,
    getAll: entries
  };
  const manager = {
    clear,
    insert,
    replace,
    toHumanMap
  };
  return {
    ...operators,
    ...aliases,
    manager,
    size: 0
  };
}

// lib/std/ddrm/core/utils/common.ts
function mkRandStr2(length, chars) {
  let result = "";
  const characters = chars;
  const charactersLength = characters.length;
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
  }
  return result;
}
var uniqueStore = /* @__PURE__ */ new Set();
var last_tried = "";
function UniqueGen(generator, length, retries_max = 10, retries_count = 0, extraCheckFn = function(result) {
  return false;
}) {
  if (retries_max >= retries_count) {
    const newGen = generator(length);
    last_tried = newGen;
    if (uniqueStore.has(newGen) || extraCheckFn(newGen) === true) {
      return UniqueGen(generator, length, retries_max, retries_count + 1);
    } else {
      uniqueStore.add(newGen);
      return newGen;
    }
  } else return JSON.stringify(Error(JSON.stringify({
    _: "couldn't generate a new value within the allowed limit",
    last_tried
  })));
}
function random(max, min = 0) {
  return Math.random() * (max - min) + min;
}
function randomCeil(max, min = 0) {
  return Math.ceil(random(max, min));
}
function findMap(array, by, id) {
  console.log(by, id);
  let Target = 0;
  array.forEach((item, index) => {
    if (item[by] == id) return Target = index;
    else return;
  });
  return Target;
}
var idxMap = trueMap();

// lib/std/vector/index.ts
var ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
function genLabelByIdx(idx) {
  if (idx < 0) return "";
  let n = idx + 1;
  let result = "";
  while (n > 0) {
    n--;
    result = ALPHABET[n % 52] + result;
    n = Math.floor(n / 52);
  }
  return result;
}
var VecTypes = /* @__PURE__ */ function(VecTypes2) {
  VecTypes2["VEC"] = "__vec";
  VecTypes2["UVEC"] = "__uvec";
  VecTypes2["SVEC"] = "__svec";
  VecTypes2["SUVEC"] = "__suvec";
  VecTypes2["EVEC"] = "__evec";
  VecTypes2["SEVEC"] = "__sevec";
  VecTypes2["UEVEC"] = "__uevec";
  VecTypes2["SUEVEC"] = "__suevec";
  VecTypes2["IVEC"] = "__ivec";
  return VecTypes2;
}({});
var Spaces = /* @__PURE__ */ function(Spaces2) {
  Spaces2[Spaces2["SINGLE"] = 0] = "SINGLE";
  Spaces2[Spaces2["RGB"] = 1] = "RGB";
  Spaces2[Spaces2["RGBA"] = 2] = "RGBA";
  Spaces2[Spaces2["VEC"] = 3] = "VEC";
  Spaces2[Spaces2["QUATERNION"] = 4] = "QUATERNION";
  Spaces2[Spaces2["VEC1"] = 5] = "VEC1";
  Spaces2[Spaces2["VEC2"] = 6] = "VEC2";
  Spaces2[Spaces2["VEC3"] = 7] = "VEC3";
  Spaces2[Spaces2["VEC4"] = 8] = "VEC4";
  Spaces2[Spaces2["ALPHABET"] = 9] = "ALPHABET";
  Spaces2[Spaces2["CUSTOM"] = 10] = "CUSTOM";
  return Spaces2;
}({});
var Vec = class _Vec {
  // @ts-expect-error
  #space = Spaces.ALPHABET;
  // @ts-expect-error
  #customSpaceMap = null;
  // @ts-expect-error
  #values = /* @__PURE__ */ new Map();
  // @ts-expect-error
  #length = () => this.#values.size;
  // @ts-expect-error
  #static = false;
  // @ts-expect-error
  #readable = true;
  // @ts-expect-error
  #unsafe = false;
  get values() {
    const values = /* @__PURE__ */ new Map();
    if (this.#readable !== true) return values;
    this.#values.forEach((v, k, _m) => {
      values.set(k, v);
    });
    return values;
  }
  get length() {
    if (this.#readable !== true) return 0;
    return this.#length();
  }
  get space() {
    return this.#space;
  }
  /**
     * Alias for `isReadonly`
     */
  get isStatic() {
    return this.#static;
  }
  get isReadonly() {
    return this.#static;
  }
  get isReadable() {
    return this.#readable;
  }
  get unsafeAllowed() {
    return this.#unsafe;
  }
  constructor(...values) {
    for (let i = 0; i < values.length; i++) {
      this.#values.set(i, values[i]);
    }
  }
  setCustomMap(map) {
    this.#customSpaceMap = map;
    return this;
  }
  setSpace(space) {
    this.#space = space;
    return this;
  }
  allowUnsafe(state2) {
    if (state2 === void 0) this.#unsafe = true;
    else this.#unsafe = state2;
    return this;
  }
  /**
     * Alias for `allowUnsafe()`
     */
  unsafe(state2) {
    return this.allowUnsafe(state2);
  }
  /**
     * Alias for `immutable()`
     */
  static(state2) {
    return this.immutable(state2);
  }
  /**
     * Alias for `immutable()`
     */
  readonly(state2) {
    return this.immutable(state2);
  }
  /**
     * Alias for `immutable()`
     */
  imut(state2) {
    return this.immutable(state2);
  }
  /**
     * Alias for `mutable()`
     */
  mut(state2) {
    return this.mutable(state2);
  }
  immutable(state2) {
    if (state2 === void 0) this.#static = true;
    else this.#static = state2;
    return this;
  }
  mutable(state2) {
    if (state2 === void 0) this.#static = false;
    else this.#static = !state2;
    return this;
  }
  readable(state2) {
    if (this.#unsafe !== true) return this;
    if (state2 === void 0) this.#readable = true;
    else this.#readable = state2;
    return this;
  }
  // operations
  add(value) {
    if (this.#static === true) return;
    this.#values.set(this.length, value);
  }
  // public remove(value: T) { }
  // public set(k: string, v: T) { }
  get(k) {
    if (this.#readable !== true) return null;
    if (k === void 0) return this.getIdx(0);
    const m = this.map();
    const o = m[k];
    return o === void 0 ? null : o;
  }
  getIdx(idx) {
    if (this.#readable !== true) return null;
    if (idx === void 0) idx = 0;
    const o = this.#values.get(idx);
    ;
    return o === void 0 ? null : o;
  }
  // unsafe operations
  set(label, value) {
    if (this.#static === true) return;
    if (this.#unsafe !== true) return;
    if (value === void 0) return this.setIdx(0, label);
    const idxMap2 = this.idxMap();
    const find = findMap(idxMap2, "label", label);
    this.#values.set(find, value);
    return this;
  }
  setIdx(idx, value) {
    if (this.#static === true) return;
    if (this.#unsafe !== true) return;
    if (value === void 0) return this.setIdx(0, idx);
    this.#values.set(idx, value);
  }
  remove(label) {
    if (this.#static === true) return;
    if (this.#unsafe !== true) return;
    if (label === void 0) return this.removeIdx(0);
    const idxMap2 = this.idxMap();
    const find = findMap(idxMap2, "label", label);
    this.#values.delete(find);
    return this;
  }
  removeIdx(idx) {
    if (this.#static === true) return;
    if (this.#unsafe !== true) return;
    if (idx === void 0) idx = 0;
    this.#values.delete(idx);
  }
  // utils
  idxMap(space = this.#space) {
    if (this.#readable !== true) return [];
    let arr = [];
    const v = this.toArray();
    if (space === Spaces.VEC) {
      switch (this.length) {
        case 1:
          space = Spaces.VEC1;
          break;
        case 2:
          space = Spaces.VEC2;
          break;
        case 3:
          space = Spaces.VEC3;
          break;
        case 4:
          space = Spaces.VEC4;
          break;
      }
    } else if (space === Spaces.SINGLE) space = Spaces.VEC1;
    else if (space === Spaces.QUATERNION) space = Spaces.VEC4;
    if (space === Spaces.RGB) {
      arr.push({
        idx: 0,
        label: "r",
        value: v[0]
      });
      arr.push({
        idx: 1,
        label: "g",
        value: v[1]
      });
      arr.push({
        idx: 2,
        label: "b",
        value: v[2]
      });
    } else if (space === Spaces.RGBA) {
      arr.push({
        idx: 0,
        label: "r",
        value: v[0]
      });
      arr.push({
        idx: 1,
        label: "g",
        value: v[1]
      });
      arr.push({
        idx: 2,
        label: "b",
        value: v[2]
      });
      arr.push({
        idx: 3,
        label: "a",
        value: v[3]
      });
    } else if (space === Spaces.VEC1) {
      arr.push({
        idx: 0,
        label: "x",
        value: v[0]
      });
    } else if (space === Spaces.VEC2) {
      arr.push({
        idx: 0,
        label: "x",
        value: v[0]
      });
      arr.push({
        idx: 1,
        label: "y",
        value: v[1]
      });
    } else if (space === Spaces.VEC3) {
      arr.push({
        idx: 0,
        label: "x",
        value: v[0]
      });
      arr.push({
        idx: 1,
        label: "y",
        value: v[1]
      });
      arr.push({
        idx: 2,
        label: "z",
        value: v[2]
      });
    } else if (space === Spaces.VEC4) {
      arr.push({
        idx: 0,
        label: "x",
        value: v[0]
      });
      arr.push({
        idx: 1,
        label: "y",
        value: v[1]
      });
      arr.push({
        idx: 2,
        label: "z",
        value: v[2]
      });
      arr.push({
        idx: 3,
        label: "w",
        value: v[3]
      });
    } else if (space === Spaces.CUSTOM) {
      if (this.#customSpaceMap === null) return this.idxMap(Spaces.ALPHABET);
      v.forEach((_v, i, _a) => {
        arr.push({
          idx: i,
          label: this.#customSpaceMap[i],
          value: v[i]
        });
      });
    } else if (space === Spaces.ALPHABET) {
      for (let i = 0; i < v.length; i++) {
        arr.push({
          idx: i,
          label: genLabelByIdx(i),
          value: v[i]
        });
      }
      return arr;
    }
    return arr;
  }
  toArray() {
    if (this.#readable !== true) return [];
    let arr = [];
    this.values.forEach((v, k, m) => {
      arr.push(v);
    });
    return arr;
  }
  map(space) {
    if (this.#readable !== true) return {};
    if (space === void 0) space = this.#space;
    const v = this.toArray();
    if (space === Spaces.VEC) {
      switch (this.length) {
        case 1:
          space = Spaces.VEC1;
          break;
        case 2:
          space = Spaces.VEC2;
          break;
        case 3:
          space = Spaces.VEC3;
          break;
        case 4:
          space = Spaces.VEC4;
          break;
      }
    } else if (space === Spaces.SINGLE) space = Spaces.VEC1;
    else if (space === Spaces.QUATERNION) space = Spaces.VEC4;
    if (space === Spaces.RGB) return {
      r: v[0],
      g: v[1],
      b: v[2]
    };
    else if (space === Spaces.RGBA) return {
      r: v[0],
      g: v[1],
      b: v[2],
      a: v[3]
    };
    else if (space === Spaces.VEC1) return {
      x: v[0]
    };
    else if (space === Spaces.VEC2) return {
      x: v[0],
      y: v[1]
    };
    else if (space === Spaces.VEC3) return {
      x: v[0],
      y: v[1],
      z: v[2]
    };
    else if (space === Spaces.VEC4) return {
      x: v[0],
      y: v[1],
      z: v[2],
      w: v[3]
    };
    else if (space === Spaces.CUSTOM) {
      if (this.#customSpaceMap === null) return this.map(Spaces.ALPHABET);
      let obj = {};
      v.forEach((_v, i, _a) => {
        obj[this.#customSpaceMap[i]] = v[i];
      });
      return obj;
    } else if (space === Spaces.ALPHABET) {
      let obj = {};
      for (let i = 0; i < v.length; i++) {
        obj[genLabelByIdx(i)] = v[i];
      }
      return obj;
    }
    return {};
  }
  clone() {
    let wasUnreadable = false;
    if (this.#readable === false) {
      this.readable(true);
      wasUnreadable = true;
    }
    const vec = new _Vec(...this.toArray()).static(this.#static).allowUnsafe(this.#unsafe).readable(this.#readable);
    if (wasUnreadable === true) this.readable(false);
    return vec;
  }
  toString(inheritParentProps = false) {
    if (inheritParentProps === true) return `__ivec${JSON.stringify(this.toArray())}`;
    if (this.#static === true && this.#unsafe === true) return `__suvec${JSON.stringify(this.toArray())}`;
    else if (this.#static === true) return `__svec${JSON.stringify(this.toArray())}`;
    else if (this.#unsafe === true) return `__uvec${JSON.stringify(this.toArray())}`;
    else if (this.#readable !== true && this.#static === true && this.#unsafe === true) return "__suevec[]";
    else if (this.#readable !== true && this.#static === true) return "__sevec[]";
    else if (this.#readable !== true && this.#unsafe === true) return "__uevec[]";
    else if (this.#readable !== true) return "__evec[]";
    else return `__vec${JSON.stringify(this.toArray())}`;
  }
  fromArray(values) {
    if (this.#static === true) return this;
    if (this.#unsafe !== true) return this;
    for (let i = 0; i < values.length; i++) {
      this.setIdx(i, values[i]);
    }
    return this;
  }
  fromString(str) {
    if (!(str.startsWith("__vec") || str.startsWith("__svec") || str.startsWith("__uvec") || str.startsWith("__suvec") || str.startsWith("__ivec") || str.startsWith("__evec") || str.startsWith("__sevec") || str.startsWith("__uevec") || str.startsWith("__suevec"))) return this;
    let oUnsafe = false;
    let oStatic = false;
    let oReadable = true;
    if (this.#unsafe === true) oUnsafe = true;
    if (this.#static === true) oStatic = true;
    if (this.#readable === false) oReadable = false;
    let type = VecTypes.VEC;
    let arrStr = "";
    let arr = [];
    this.readonly(false);
    this.allowUnsafe(true);
    if (str.startsWith("__vec")) type = VecTypes.VEC;
    else if (str.startsWith("__svec")) type = VecTypes.SVEC;
    else if (str.startsWith("__uvec")) type = VecTypes.UVEC;
    else if (str.startsWith("__suvec")) type = VecTypes.SUVEC;
    else if (str.startsWith("__ivec")) type = VecTypes.IVEC;
    else if (str.startsWith("__evec")) type = VecTypes.EVEC;
    else if (str.startsWith("__sevec")) type = VecTypes.SEVEC;
    else if (str.startsWith("__uevec")) type = VecTypes.UEVEC;
    else if (str.startsWith("__suevec")) type = VecTypes.SUEVEC;
    arrStr = str.replace(type, "");
    arr = JSON.parse(arrStr);
    this.fromArray(arr);
    switch (type) {
      case VecTypes.VEC:
        this.readonly(false);
        this.allowUnsafe(false);
        break;
      case VecTypes.UVEC:
        this.allowUnsafe(true);
        this.static(false);
        break;
      case VecTypes.SVEC:
        this.allowUnsafe(false);
        this.static(true);
        break;
      case VecTypes.SUVEC:
        this.allowUnsafe(true);
        this.static(true);
        break;
      case VecTypes.IVEC:
        this.readable(oReadable);
        this.readonly(oStatic);
        this.allowUnsafe(oUnsafe);
        break;
      case VecTypes.EVEC:
        this.readable(false);
        this.readonly(false);
        this.allowUnsafe(false);
        break;
      case VecTypes.UEVEC:
        this.readable(false);
        this.allowUnsafe(true);
        this.static(false);
        break;
      case VecTypes.SEVEC:
        this.readable(false);
        this.allowUnsafe(false);
        this.static(true);
        break;
      case VecTypes.SUEVEC:
        this.readable(false);
        this.allowUnsafe(true);
        this.static(true);
        break;
    }
    return this;
  }
};

// lib/std/ddrm/core/types/constants_1.ts
var HEX_CHAR_LIST = "0123456789abcdef";

// client/shims/util.ts
function format(...args) {
  return args.map((arg) => {
    if (typeof arg === "string") return arg;
    if (arg instanceof Error) return arg.stack ?? String(arg);
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  }).join(" ");
}

// lib/std/ddrm/logger.ts
var colorHandler_ = {
  blue: (inp) => `${Logger.ANSI_ESCAPE}[1;94m${inp}${Logger.ANSI_ESCAPE}[0m`,
  yellow: (inp) => `${Logger.ANSI_ESCAPE}[1;33m${inp}${Logger.ANSI_ESCAPE}[0m`,
  red: (inp) => `${Logger.ANSI_ESCAPE}[1;31m${inp}${Logger.ANSI_ESCAPE}[0m`,
  green: (inp) => `${Logger.ANSI_ESCAPE}[1;32m${inp}${Logger.ANSI_ESCAPE}[0m`,
  magenta: (inp) => `${Logger.ANSI_ESCAPE}[1;95m${inp}${Logger.ANSI_ESCAPE}[0m`
};
var ELoggerLevels = /* @__PURE__ */ function(ELoggerLevels2) {
  ELoggerLevels2[ELoggerLevels2["Info"] = 0] = "Info";
  ELoggerLevels2[ELoggerLevels2["Warn"] = 1] = "Warn";
  ELoggerLevels2[ELoggerLevels2["Error"] = 2] = "Error";
  ELoggerLevels2[ELoggerLevels2["Debug"] = 3] = "Debug";
  ELoggerLevels2[ELoggerLevels2["Http"] = 4] = "Http";
  return ELoggerLevels2;
}({});
var Logger = class _Logger {
  colorHandler;
  static ANSI_ESCAPE = "\x1B";
  output;
  log_(...args) {
    this.output.log(...args);
  }
  static timestamp() {
    const d = /* @__PURE__ */ new Date();
    const hours = d.getHours();
    const minutes = d.getMinutes();
    const seconds = d.getSeconds();
    return {
      hours,
      minutes,
      seconds,
      combined: `${hours}:${minutes}:${seconds}`
    };
  }
  prefix;
  constructor(prefix = "", output = console, colorHandler2 = colorHandler_) {
    this.colorHandler = colorHandler2;
    this.output = console;
    this.prefix = "";
    this.prefix = prefix;
    this.output = output;
  }
  log(level, ...args) {
    this.log_(`[${_Logger.timestamp().combined}]:`, this.prefix !== "" ? `[${this.prefix}]` : "", `${this.levelColor(this.parseLevel(level))}`, format(...args));
  }
  info(...args) {
    this.log("info", ...args);
  }
  warn(...args) {
    this.log("warn", ...args);
  }
  error(...args) {
    this.log("error", ...args);
  }
  debug(...args) {
    this.log("debug", ...args);
  }
  http(...args) {
    this.log("http", ...args);
  }
  levelColor(level) {
    if (level === 0) {
      return this.colorHandler.blue(`INFO:`);
    }
    if (level === 1) {
      return this.colorHandler.yellow(`WARN:`);
    }
    if (level === 2) {
      return this.colorHandler.red(`ERROR:`);
    }
    if (level === 3) {
      return this.colorHandler.green(`DEBUG:`);
    }
    if (level === 4) {
      return this.colorHandler.magenta(`HTTP:`);
    }
  }
  parseLevel(level) {
    let Converted;
    if (typeof level === "string") {
      if (level.toLowerCase() == "info" || level.toLowerCase() == "log") Converted = ELoggerLevels.Info;
      if (level.toLowerCase() == "warn" || level.toLowerCase() == "warning") Converted = ELoggerLevels.Warn;
      if (level.toLowerCase() == "err" || level.toLowerCase() == "error") Converted = ELoggerLevels.Error;
      if (level.toLowerCase() == "debug") Converted = ELoggerLevels.Debug;
      if (level.toLowerCase() == "http") Converted = ELoggerLevels.Http;
    } else Converted = level;
    return Converted;
  }
};

// lib/std/ddrm/core/EventQueue_3.ts
var HandlerStatus = /* @__PURE__ */ function(HandlerStatus2) {
  HandlerStatus2[HandlerStatus2["Ok"] = 0] = "Ok";
  HandlerStatus2[HandlerStatus2["Error"] = 1] = "Error";
  HandlerStatus2[HandlerStatus2["Global"] = 2] = "Global";
  HandlerStatus2[HandlerStatus2["Children"] = 3] = "Children";
  HandlerStatus2[HandlerStatus2["Unknown"] = 4] = "Unknown";
  return HandlerStatus2;
}({});
var LogLevels = /* @__PURE__ */ function(LogLevels2) {
  LogLevels2[LogLevels2["Silent"] = 0] = "Silent";
  LogLevels2[LogLevels2["Normal"] = 1] = "Normal";
  LogLevels2[LogLevels2["Verbose"] = 2] = "Verbose";
  return LogLevels2;
}({});
var ResponseLevels = /* @__PURE__ */ function(ResponseLevels2) {
  ResponseLevels2[ResponseLevels2["Normal"] = 0] = "Normal";
  ResponseLevels2[ResponseLevels2["Verbose"] = 1] = "Verbose";
  return ResponseLevels2;
}({});
var colorHandler = {
  blue: (inp) => inp,
  yellow: (inp) => inp,
  red: (inp) => inp,
  green: (inp) => inp,
  magenta: (inp) => inp
};
var _glob_ = {
  alt_evQueue: {
    constants: {
      EMIT_REMOVE_TIMEOUT: 100,
      GLOBAL_QUEUE_SYNC_TIMEOUT: 100,
      INTERNAL_GLOB_SYNC_OFFSET: 5
    },
    queue: /* @__PURE__ */ new Map(),
    queue_: []
  },
  globExecState: /* @__PURE__ */ new Map(),
  stores: {},
  openStores: {}
};
var DEFAULTS = {
  LOGLEVEL: LogLevels.Normal,
  RESPLEVEL: ResponseLevels.Normal
};
var setInterval2 = (cb, timeout) => {
};
function mkRandStr22(length_, charlist) {
  return UniqueGen((length) => mkRandStr2(length, charlist), length_);
}
var EventQueue = class {
  instanceId = mkRandStr22(8, HEX_CHAR_LIST);
  queue = [];
  // public abstract AbstractionClass;
  parents = [];
  children = [];
  globQueue = [];
  executedGlobals = [];
  handlers = /* @__PURE__ */ new Map();
  oneTimeHandlers = /* @__PURE__ */ new Map();
  _logger_ = new Logger("EventEmitter_v2", console, colorHandler);
  logLevel = DEFAULTS.LOGLEVEL;
  respLevel = DEFAULTS.RESPLEVEL;
  setLogLevel(logLevel) {
    this.logLevel = logLevel;
  }
  setResponseLevel(respLevel) {
    this.respLevel = respLevel;
  }
  appendNewLogger(loggerClass) {
    return this._logger_ = loggerClass;
  }
  // public setParents(parents: TChildrenEmitters[]) {}
  addParent(parent) {
    if (this.children.includes(parent)) throw new Error("You tried to make a child of this instance a parent of this instance, this is not allowed");
    this.parents.push(parent);
  }
  setChildren(children, parent) {
    for (const child of children) {
      child.addParent(parent);
      if (this.parents.includes(child)) throw new Error("You tried to make one of this instances parents their child, this is not allowed");
    }
    return this.children = children;
  }
  addChild(child, parent) {
    if (this.parents.includes(child)) throw new Error("You tried to make one of this instances parents their child, this is not allowed");
    child.addParent(parent);
    return this.children.push(child);
  }
  constructor() {
    _glob_.stores[this.instanceId] = {};
    const { GLOBAL_QUEUE_SYNC_TIMEOUT, INTERNAL_GLOB_SYNC_OFFSET } = _glob_.alt_evQueue.constants;
    setInterval2(() => {
      this.globQueue = [
        ..._glob_.alt_evQueue.queue_
      ];
      this.executedGlobals.length = 0;
    }, GLOBAL_QUEUE_SYNC_TIMEOUT + INTERNAL_GLOB_SYNC_OFFSET);
    setInterval2(() => {
      if (this.globQueue.length < 1) return;
      else {
        const obj = this.globQueue[this.globQueue.length - 1];
        const { emitId, name, data } = obj;
        if (this.logLevel != LogLevels.Silent) this._logger_.warn("Globals are experimental!");
        if (this.getStore("execGlobs", obj)._result == false) {
          let stateHolder = [];
          if (_glob_.globExecState.has(emitId)) stateHolder = _glob_.globExecState.get(emitId) ?? [];
          const ___ = this.Handle(name, data);
          stateHolder.push(___);
          _glob_.globExecState.set(emitId, stateHolder);
          if (___.status == HandlerStatus.Error) {
            this._logger_.error("EventHandlerError", ___);
          }
        }
        this.globQueue.pop();
        this.pushStore("execGlobs", obj);
      }
    }, INTERNAL_GLOB_SYNC_OFFSET);
  }
  pushStore(name, data) {
    if (!_glob_.stores[this.instanceId][name]) _glob_.stores[this.instanceId][name] = {};
    const _in = {
      ..._glob_.stores[this.instanceId][name]
    };
    let _out = _in;
    _out[JSON.stringify(data)] = true;
    _glob_.stores[this.instanceId][name] = _out;
    return {
      _out,
      store: _glob_.stores[this.instanceId][name]
    };
  }
  getStore(name, data) {
    if (!_glob_.stores[this.instanceId][name]) _glob_.stores[this.instanceId][name] = {};
    const _in = {
      ..._glob_.stores[this.instanceId][name]
    };
    let _out = _in;
    let _result = _out[JSON.stringify(data)] !== void 0 ? _out[JSON.stringify(data)] : false;
    return {
      _result,
      _out,
      store: _glob_.stores[this.instanceId][name]
    };
  }
  removeStore(name, data) {
    if (!_glob_.stores[this.instanceId][name]) _glob_.stores[this.instanceId][name] = {};
    const _in = {
      ..._glob_.stores[this.instanceId][name]
    };
    let _out = _in;
    delete _out[JSON.stringify(data)];
    _glob_.stores[this.instanceId][name] = _out;
    return {
      _out,
      store: _glob_.stores[this.instanceId][name]
    };
  }
  openStore = {
    push(name, data) {
      if (!_glob_.openStores[this.instanceId][name]) _glob_.openStores[this.instanceId][name] = {};
      const _in = {
        ..._glob_.openStores[this.instanceId][name]
      };
      let _out = _in;
      _out[JSON.stringify(data)] = true;
      _glob_.openStores[this.instanceId][name] = _out;
      return {
        _out,
        store: _glob_.openStores[this.instanceId][name]
      };
    },
    get(name, data) {
      if (!_glob_.openStores[this.instanceId][name]) _glob_.openStores[this.instanceId][name] = {};
      const _in = {
        ..._glob_.openStores[this.instanceId][name]
      };
      let _out = _in;
      let _result = _out[JSON.stringify(data)] !== void 0 ? _out[JSON.stringify(data)] : false;
      return {
        _result,
        _out,
        store: _glob_.openStores[this.instanceId][name]
      };
    },
    remove(name, data) {
      if (!_glob_.openStores[this.instanceId][name]) _glob_.openStores[this.instanceId][name] = {};
      const _in = {
        ..._glob_.openStores[this.instanceId][name]
      };
      let _out = _in;
      delete _out[JSON.stringify(data)];
      _glob_.openStores[this.instanceId][name] = _out;
      return {
        _out,
        store: _glob_.openStores[this.instanceId][name]
      };
    }
  };
  logGlob() {
    console.log(_glob_);
  }
  /**
  * The `index` property is just an estimate
  */
  addSingleUseListener(name, handler) {
    const ListenerId = mkRandStr22(16, HEX_CHAR_LIST);
    let handlers = [];
    if (this.oneTimeHandlers.has(name)) handlers = this.oneTimeHandlers.get(name);
    handlers.push({
      ListenerId,
      handler
    });
    this.oneTimeHandlers.set(name, handlers);
    return {
      name,
      handler,
      ListenerId,
      index: handlers.length
    };
  }
  /**
  * The `index` property is just an estimate
  */
  addListener(name, handler) {
    const ListenerId = mkRandStr22(16, HEX_CHAR_LIST);
    let handlers = [];
    if (this.handlers.has(name)) handlers = this.handlers.get(name);
    handlers.push({
      ListenerId,
      handler
    });
    this.handlers.set(name, handlers);
    return {
      name,
      handler,
      ListenerId,
      index: handlers.length
    };
  }
  removeListener(name, listeners, opts) {
    let opts_ = {};
    if (!opts) opts_["byId"] = false;
    else if (!opts.byId) opts_["byId"] = false;
    else if (typeof opts["byId"] !== "boolean") opts_["byId"] = false;
    else opts_ = opts;
    const Process = (_listener) => {
      let handlers = [];
      let arr2 = [];
      if (this.handlers.has(name)) handlers = this.handlers.get(name);
      else return this._logger_.error("No valid event ID was provided.");
      for (const handle of handlers) {
        if (opts_["byId"] == true && handle.ListenerId !== _listener) arr2.push(handle);
        if (opts_["byId"] !== true && handle.handler !== _listener) arr2.push(handle);
      }
      this.handlers.set(name, arr2);
    };
    if (Array.isArray(listeners)) {
      for (const listen of listeners) {
        Process(listen);
      }
    } else Process(listeners);
  }
  removeAllListeners(name) {
    this.handlers.delete(name);
  }
  emit(name, ..._data) {
    return new Promise((resolve, reject) => {
      const obj = {
        emitId: mkRandStr22(16, HEX_CHAR_LIST),
        name,
        data: _data ? _data : void 0
      };
      if (name.startsWith("children::") || name.startsWith("_children::")) {
        let states = /* @__PURE__ */ new Map();
        let flatStates = [];
        const prefixless = name.startsWith("_children::") ? true : false;
        const id_ = name.replace("_children::", "children::").replace("children::", "");
        for (const child of this.children) {
          child.emit(prefixless ? id_ : "parent::" + id_, obj.data).then((state2) => {
            flatStates.push(state2);
            states.set(state2.HandlerState.instance, {
              meta: {
                type: "resolved"
              },
              state: state2
            });
          }, (state2) => {
            flatStates.push(state2);
            states.set(state2.HandlerState.instance, {
              meta: {
                type: "rejected"
              },
              state: state2
            });
          }).catch((state2) => {
            flatStates.push(state2);
            states.set(state2.HandlerState.instance, {
              meta: {
                type: "catch"
              },
              state: state2
            });
          });
        }
        resolve({
          accessibleChildrenExecutorStates: flatStates,
          HandlerState: {
            instance: this.instanceId,
            status: HandlerStatus.Children
          },
          obj,
          states
        });
      }
      if (name.startsWith("global::")) {
        if (this.logLevel != LogLevels.Silent) this._logger_.warn("Globals are experimental!");
        let internalQueue = [];
        if (_glob_.alt_evQueue.queue.has(this.instanceId)) internalQueue = _glob_.alt_evQueue.queue.get(this.instanceId);
        internalQueue.push(obj);
        _glob_.alt_evQueue.queue.set(this.instanceId, internalQueue);
        setTimeout(() => {
          const queueArr_ = _glob_.alt_evQueue.queue;
          const queueArr = queueArr_.get(this.instanceId);
          queueArr_.set(this.instanceId, queueArr.filter((elem) => elem != obj));
          this.removeStore("execGlobs", obj);
          resolve({
            accessibleChildrenExecutorStates: _glob_.globExecState.get(obj.emitId),
            HandlerState: {
              instance: this.instanceId,
              status: HandlerStatus.Global
            },
            obj
          });
        }, _glob_.alt_evQueue.constants.EMIT_REMOVE_TIMEOUT);
      } else {
        const handler__ = this.Handle(obj.name, obj.data);
        if (this.parents && this.parents.length) {
          for (const parent of this.parents) {
            try {
              parent.emit(`child::${obj.name}`, obj.data).then((value) => void value, (e) => {
                if (this.logLevel == LogLevels.Verbose) this._logger_.error(e);
                else void e;
              }).catch((e) => {
                if (this.logLevel == LogLevels.Verbose) this._logger_.error(e);
                else void e;
              });
              parent.emit(`${this.instanceId}.child::${obj.name}`, obj.data).then((value) => void value, (e) => {
                if (this.logLevel == LogLevels.Verbose) this._logger_.error(e);
                else void e;
              }).catch((e) => {
                if (this.logLevel == LogLevels.Verbose) this._logger_.error(e);
                else void e;
              });
            } catch (e) {
              this._logger_.error(e);
            }
          }
        }
        if (handler__.status == HandlerStatus.Ok) resolve({
          HandlerState: handler__,
          obj
        });
        else reject({
          HandlerState: handler__,
          obj
        });
      }
    });
  }
  Handle(name, data) {
    const RL_IsVerbose = this.respLevel == ResponseLevels.Verbose;
    let doesntExist = false;
    let _on_c = 0;
    let _once_c = 0;
    try {
      let handled = {
        on: {},
        once: {}
      };
      if (!this.handlers.has(name) && !this.oneTimeHandlers.has(name)) doesntExist = true;
      if (this.handlers.has(name)) {
        const handlers = this.handlers.get(name);
        for (const handelen of handlers) {
          _on_c++;
          if (Array.isArray(data)) handled.on["result_" + _on_c] = handelen.handler(...data);
          else handled.on["result_" + _on_c] = handelen.handler(data);
        }
      }
      if (this.oneTimeHandlers.has(name)) {
        const handlers = this.oneTimeHandlers.get(name);
        for (const handelen of handlers) {
          _once_c++;
          if (Array.isArray(data)) handled.once["result_" + _once_c] = handelen.handler(...data);
          else handled.once["result_" + _once_c] = handelen.handler(data);
        }
        this.oneTimeHandlers.delete(name);
      }
      if (doesntExist == true || _on_c < 1 && _once_c < 1) return {
        timestamp: RL_IsVerbose == true ? Date.now() : void 0,
        instance: this.instanceId,
        status: HandlerStatus.Unknown,
        err: RL_IsVerbose == true ? {
          name: "NoHandlerState",
          message: "No handler is found, therefore this call is ignored (this is not an actual error, just a state)"
        } : void 0
      };
      if (this.logLevel == LogLevels.Verbose) this._logger_.debug({
        name,
        data,
        state: {
          status: HandlerStatus.Ok
        }
      });
      return {
        timestamp: RL_IsVerbose == true ? Date.now() : void 0,
        instance: this.instanceId,
        status: HandlerStatus.Ok,
        results: handled
      };
    } catch (e) {
      this._logger_.error(e);
      if (this.logLevel == LogLevels.Verbose) this._logger_.debug({
        name,
        data,
        state: {
          instance: this.instanceId,
          status: HandlerStatus.Error,
          err: e
        }
      });
      return {
        timestamp: RL_IsVerbose == true ? Date.now() : void 0,
        instance: this.instanceId,
        status: HandlerStatus.Error,
        err: e
      };
    }
  }
};

// lib/std/ddrm/Events_3.ts
var EventEmitter = class extends EventQueue {
  prefix;
  constructor(prefix = "") {
    super(), this.prefix = prefix;
  }
  // public override addParent(parent: TChildrenEmitters): void {
  //   super.addParent(parent);
  //   parent.addChild(this, parent);
  // }
  // public AbstractionClass: this = this;
  /**
   * Add a single use event listener
   * (the listener gets internally removed from the stack after it has been executed)
   * 
   * ! Warning.. If you use a single-use event listener on a global event
   * 
   * ! then it bugs out the whole global queue!
   * 
   * ! Instead maybe use a normal `<EventEmitter>.on()` method with an if statement
   * 
   * ! To block multiple uses
   */
  addSingleUseListener(id, handler) {
    const name = this.prefix + id;
    return super.addSingleUseListener(name, handler);
  }
  /**
   * Add an event listener
   */
  addListener(id, handler) {
    const name = this.prefix + id;
    return super.addListener(name, handler);
  }
  /**
   * Remove an event listener
   * 
   * ! NOTE: This isn't implemented for the global events yet
   */
  removeListener(id, listeners, opts) {
    const name = this.prefix + id;
    super.removeListener(name, listeners, opts);
  }
  /**
   * Add a single use event listener
   * (the listener gets internally removed from the stack after it has been executed)
   * 
   * ! Warning.. If you use a single-use event listener on a global event
   * 
   * ! then it bugs out the whole global queue!
   * 
   * ! Instead maybe use a normal `<EventEmitter>.on()` method with an if statement
   * 
   * ! To block multiple uses
   */
  once(id, handler) {
    const name = this.prefix + id;
    return super.addSingleUseListener(name, handler);
  }
  /**
   * Add an event listener
   */
  on(id, handler) {
    const name = this.prefix + id;
    return super.addListener(name, handler);
  }
  /**
   * Remove an event listener
   *
   * ! NOTE: This isn't implemented for the global events yet
   */
  off(id, listeners, opts) {
    const name = this.prefix + id;
    super.removeListener(name, listeners, opts);
  }
  /**
   * Remove all event listeners belogning to the specified event
   * 
   * ! NOTE: This isn't implemented for the global events yet
   */
  removeAllListeners(name) {
    super.removeAllListeners(name);
  }
  /**
   * Emit an event
   */
  emit(id, ..._data) {
    const name = this.prefix + id;
    return super.emit(name, ..._data);
  }
};

// lib/std/storage/cookies.ts
var Cookies = class {
  cookiePrefix = "cookie_";
  clusterPrefix = "";
  /**
   * 
   * @param {String} clusterPrefix
   */
  constructor(clusterPrefix) {
    if (clusterPrefix !== void 0) this.clusterPrefix = clusterPrefix;
    if (this.State() === false) {
      alert(`You have turned off the cookies.
however, in the current state, this will cause major bugs.`);
      sessionStorage.setItem("cookiesDisabled", "false");
    }
  }
  State() {
    if (sessionStorage.getItem("cookiesDisabled") === "true") return false;
    else return true;
  }
  Delete(cname) {
    cname = this.clusterPrefix + cname;
    if (this.State() == false) {
      return localStorage.removeItem(`${this.cookiePrefix}${cname}`);
    } else {
    }
  }
  /**
   *
   * @param {string} cname
   * @param {string} cvalue
   * @param {number} exdays
   */
  Set(cname, cvalue, exdays) {
    cname = this.clusterPrefix + cname;
    if (this.State() == false) {
      return localStorage.setItem(`${this.cookiePrefix}${cname}`, cvalue);
    } else {
      const d = /* @__PURE__ */ new Date();
      if (exdays == void 0) exdays = 30;
      d.setTime(d.getTime() + exdays * 24 * 60 * 60 * 1e3);
      let expires = "expires=" + d.toUTCString();
      return document.cookie = cname + "=" + cvalue + ";" + expires + ";path=/;";
    }
  }
  /**
   *
   * @param {string} cname
   * @returns {string}
   */
  Get(cname) {
    cname = this.clusterPrefix + cname;
    if (this.State() == false) {
      const _ = localStorage.getItem(`${this.cookiePrefix}${cname}`);
      return _ === null ? "null" : _;
    } else {
      let name = cname + "=";
      let decodedCookie = decodeURIComponent(document.cookie);
      let ca = decodedCookie.split(";");
      for (let i = 0; i < ca.length; i++) {
        let c = ca[i];
        while (c.charAt(0) == " ") {
          c = c.substring(1);
        }
        if (c.indexOf(name) == 0) {
          return c.substring(name.length, c.length);
        }
      }
      return "";
    }
  }
  /**
   *
   * @param {string} cname
   * @returns {boolean}
   */
  Check(cname) {
    let cookie = this.Get(cname);
    if (cookie == "" || cookie == void 0 || cookie == null) {
      return false;
    } else {
      return true;
    }
  }
  /**
   *
   * @param {string} cname
   * @param {string} cvalue
   * @returns {{state:boolean, meta: {cname:string,cvalue:string}}}
   */
  CheckIf(cname, cvalue) {
    if (this.Get(cname) == cvalue) return {
      state: true,
      meta: {
        cname,
        cvalue
      }
    };
    else return {
      state: false,
      meta: {
        cname,
        cvalue
      }
    };
  }
  /**
   *
   * @param {string} cname
   * @param {string} cvalue
   * @param {(state:boolean, meta: {cname:string,cvalue:string}) => void} callback
   */
  CheckIfCB(cname, cvalue, callback) {
    if (this.Get(cname) == cvalue) callback(true, {
      cname,
      cvalue
    });
    else callback(false, {
      cname,
      cvalue
    });
  }
};

// lib/std/KVStore/drivers/CookieDriver.ts
var PREFIX = "KVSTORE.";
var EQ_CHAR = "\xA9EQ\xA9";
var SYS_CHAR = "\xA9\xA7\xA9";
var SYS_CODES = {
  DELETE: "0x01"
};
var CookieDriver = class {
  _PREFIX = PREFIX;
  C;
  StoreSet = /* @__PURE__ */ new Set();
  Store = {};
  get tablePrefix() {
    return this._PREFIX;
  }
  constructor() {
    this.C = new Cookies();
  }
  SetPrefix(prefix) {
    try {
      if (prefix !== "") this._PREFIX = prefix + PREFIX;
      return "OK";
    } catch (e) {
      return new Error("Failed setting prefix", {
        cause: e
      });
    }
  }
  Save(TIME = 36500) {
    try {
      for (const k in this.Store) {
        if (this.Store[k] === SYS_CHAR + SYS_CODES.DELETE) {
          this.C.Delete(this._PREFIX + k);
          this.C.Delete("JSON_" + this._PREFIX + k);
        } else if (typeof this.Store[k] === "object" || Array.isArray(this.Store[k])) this.C.Set("JSON_" + this._PREFIX + k, JSON.stringify(this.Store[k]), TIME);
        else this.C.Set(this._PREFIX + k, this.Store[k], TIME);
      }
      return "OK";
    } catch (e) {
      return new Error("Failed saving", {
        cause: e
      });
    }
  }
  Load() {
    try {
      const c_split = document.cookie.split("; ");
      for (const c of c_split) {
        const [k, v] = c.split("=");
        if (k.startsWith("JSON_" + this._PREFIX)) this.Store[k.replace("JSON_" + this._PREFIX, "")] = JSON.parse(v);
        else if (k.startsWith(this._PREFIX)) this.Store[k.replace(this._PREFIX, "")] = v;
        else continue;
      }
      return "OK";
    } catch (e) {
      return new Error("Failed loading", {
        cause: e
      });
    }
  }
  Set(k, v) {
    try {
      if (String(v).includes("=")) v = String(v).replaceAll("=", EQ_CHAR);
      this.Store[k] = v;
      const Save_Res = this.Save();
      if (Save_Res !== "OK") throw Save_Res;
      if (this.Store[k] === v) return "OK";
      else throw "could complete the check to see if the value actually ended up in the store.";
    } catch (e) {
      return new Error("Failed setting", {
        cause: e
      });
    }
  }
  Get(k) {
    try {
      let r = this.Store[k];
      if (String(r).includes(EQ_CHAR)) r = String(r).replaceAll(EQ_CHAR, "=");
      return r;
    } catch (e) {
      return new Error("Failed getting", {
        cause: e
      });
    }
  }
  Delete(k) {
    try {
      this.Store[k] = SYS_CHAR + SYS_CODES.DELETE;
      const Save_Res = this.Save();
      if (Save_Res !== "OK") throw Save_Res;
      return "OK";
    } catch (e) {
      return new Error("Failed deleting", {
        cause: e
      });
    }
  }
};

// client/game.ts
var TAU = Math.PI * 2;
var clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function el(id) {
  return document.getElementById(id);
}
var canvas = el("game");
var ctx = canvas.getContext("2d");
var startOverlay = el("start");
var deathOverlay = el("death");
var statusEl = el("status");
var nameInput = el("name");
var massEl = el("mass");
var lbList = el("lb-list");
var deathMsg = el("death-msg");
var themeBtn = el("theme-btn");
var debugToggle = el("debug-toggle");
var debugPanel = el("debug-panel");
var debugFps = el("debug-fps");
var debugPing = el("debug-ping");
var debugUp = el("debug-up");
var debugDown = el("debug-down");
var debugConnection = el("debug-connection");
var debugQueued = el("debug-queued");
var chatBox = el("chat-box");
var chatHide = el("chat-hide");
var chatShow = el("chat-show");
var lobbySelect = el("lobby");
var chatMessages = el("chat-messages");
var chatInput = el("chat-input");
var chatForm = el("chat-form");
var adminLogin = el("admin-login");
var adminPassword = el("admin-password");
var adminStatus = el("admin-status");
var adminLogout = el("admin-logout");
var adminHint = el("admin-hint");
var spectateControls = el("spectate-controls");
var spectateLabel = el("spectate-label");
var isAdminPage = location.pathname === "/agario/admin";
adminStatus.hidden = !isAdminPage;
adminHint.hidden = !isAdminPage;
adminLogin.hidden = !isAdminPage;
var SMOOTH_TAU = 0.075;
var sessionId = mkRandStr2(6, "0123456789abcdef");
var logger = new Logger(`Agar/Client:${sessionId}`);
var bus = new EventEmitter();
var net = new EventEmitter();
bus.addChild(net, bus);
function unwrap(data) {
  return Array.isArray(data) && data.length === 1 ? data[0] : data;
}
function appendChatMessage(message) {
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
function emitLocal(name, payload) {
  bus.emit(name, payload).catch(() => {
  });
}
function emitNet(name, payload) {
  net.emit(name, payload).catch(() => {
  });
}
var cells = new Vec().allowUnsafe(true);
var cellSlots = /* @__PURE__ */ new Map();
var freeCellSlots = [];
var foods = new Vec().allowUnsafe(true);
var foodSlots = /* @__PURE__ */ new Map();
var freeFoodSlots = [];
function cellAt(id) {
  const slot = cellSlots.get(id);
  return slot === void 0 ? null : cells.getIdx(slot);
}
function foodAt(id) {
  const slot = foodSlots.get(id);
  return slot === void 0 ? null : foods.getIdx(slot);
}
function putCell(value) {
  const slot = freeCellSlots.pop() ?? cells.length;
  cells.setIdx(slot, value);
  cellSlots.set(value.id, slot);
}
function putFood(value) {
  const slot = freeFoodSlots.pop() ?? foods.length;
  foods.setIdx(slot, value);
  foodSlots.set(value.id, slot);
}
function clearStore(vec, slots, free) {
  for (const idx of Array.from(vec.values.keys())) vec.removeIdx(idx);
  slots.clear();
  free.length = 0;
}
var W = 0;
var H = 0;
var dpr = 1;
function resize() {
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
var state = null;
var me = null;
var pendingName = null;
var dead = false;
var darkMode = false;
var bgColor = "#eef2f7";
var mouse = {
  x: W / 2,
  y: H / 2
};
var camera = {
  x: 2500,
  y: 2500
};
var scale = 1;
var pendingSplit = false;
var pendingEject = false;
var protocol = location.protocol === "https:" ? "wss" : "ws";
var ws = null;
var networkEncoder = new TextEncoder();
var bytesSent = 0;
var bytesReceived = 0;
var messagesSent = 0;
var messagesReceived = 0;
var networkSampleAt = performance.now();
var frameCount = 0;
var fpsValue = 0;
var fpsSampleAt = performance.now();
var pingSequence = 0;
var pendingPing = null;
var pingMs = null;
var selectedLobby = null;
var adminNonce = null;
var adminActive = false;
var spectateName = null;
var spectatePlayerId = null;
var spectateMissingSince = null;
var spectateFallbackSent = false;
var settings = new CookieDriver();
settings.Load();
function setTheme(dark) {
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
async function loadLobbies() {
  try {
    const res = await fetch("/agario/api/lobbies");
    const lobbies = await res.json();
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
function send(payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const serialized = JSON.stringify(payload);
  ws.send(serialized);
  bytesSent += networkEncoder.encode(serialized).byteLength;
  messagesSent++;
}
async function adminProof(password, nonce) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), {
    name: "HMAC",
    hash: "SHA-256"
  }, false, [
    "sign"
  ]);
  const nonceBytes = new Uint8Array(nonce.match(/.{2}/g).map((part) => Number.parseInt(part, 16)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, nonceBytes));
  return Array.from(signature, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function join(name) {
  pendingName = null;
  send({
    type: "join",
    name
  });
  statusEl.textContent = "Joining\u2026";
}
function connect(lobbyName, name, spectateRandom = false) {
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
  adminStatus.textContent = isAdminPage ? "Admin locked \xB7 connecting to lobby." : "";
  clearStore(cells, cellSlots, freeCellSlots);
  clearStore(foods, foodSlots, freeFoodSlots);
  deathOverlay.classList.add("hidden");
  if (ws) {
    ws.onclose = null;
    ws.close();
  }
  ws = new WebSocket(`${protocol}://${location.host}/agario/ws?lobby=${encodeURIComponent(lobbyName)}`);
  statusEl.textContent = `Connecting to ${lobbyName}\u2026`;
  ws.onopen = () => {
    logger.info("net:open", lobbyName);
    statusEl.textContent = `Connected to ${lobbyName}`;
    if (isAdminPage) {
      adminStatus.textContent = "Connected. Enter the password above.";
      send({
        type: "adminChallengeRequest"
      });
    }
    if (spectateRandom) {
      send({
        type: "command",
        command: "/spectate @r"
      });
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
    let msg;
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
function formatTraffic(bytesPerSecond, messagesPerSecond) {
  const rate = bytesPerSecond >= 1024 ? `${(bytesPerSecond / 1024).toFixed(1)} KiB/s` : `${Math.round(bytesPerSecond)} B/s`;
  return `${rate} \xB7 ${messagesPerSecond.toFixed(1)} msg/s`;
}
debugToggle.addEventListener("click", () => {
  debugPanel.hidden = !debugPanel.hidden;
  debugToggle.setAttribute("aria-expanded", String(!debugPanel.hidden));
});
setInterval(() => {
  const now = performance.now();
  const elapsed = Math.max(1, now - networkSampleAt);
  debugUp.textContent = formatTraffic(bytesSent * 1e3 / elapsed, messagesSent * 1e3 / elapsed);
  debugDown.textContent = formatTraffic(bytesReceived * 1e3 / elapsed, messagesReceived * 1e3 / elapsed);
  bytesSent = bytesReceived = messagesSent = messagesReceived = 0;
  networkSampleAt = now;
  if (debugPanel.hidden || !ws || ws.readyState !== WebSocket.OPEN) {
    if (!ws || ws.readyState !== WebSocket.OPEN) pendingPing = null;
  } else {
    if (pendingPing && now - pendingPing.startedAt > 3e3) pendingPing = null;
    if (!pendingPing) {
      const id = ++pingSequence;
      pendingPing = {
        id,
        startedAt: now
      };
      send({
        type: "debugPing",
        id
      });
    }
  }
  debugFps.textContent = fpsValue > 0 ? `${fpsValue.toFixed(1)} FPS` : "\u2014";
  debugPing.textContent = pingMs === null ? "\u2014" : `${pingMs.toFixed(0)} ms`;
  debugConnection.textContent = ws?.readyState === WebSocket.OPEN ? "Connected" : "Disconnected";
  debugQueued.textContent = ws?.readyState === WebSocket.OPEN ? `${ws.bufferedAmount} B` : "\u2014";
}, 500);
bus.on("child::message", (data) => {
  const msg = unwrap(data);
  if (msg.type === "welcome") return;
  emitLocal(`net:${String(msg.type)}`, msg);
});
bus.on("net:error", (data) => {
  const msg = unwrap(data);
  logger.warn("net:error", msg.message);
  statusEl.textContent = msg.message;
  startOverlay.classList.remove("hidden");
  me = null;
});
bus.on("net:joined", (data) => {
  const msg = unwrap(data);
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
    adminStatus.textContent = "Locked \xB7 enter the password above.";
  }
  startOverlay.classList.add("hidden");
});
bus.on("net:adminChallenge", (data) => {
  const msg = unwrap(data);
  adminNonce = msg.nonce;
  logger.debug("admin:challenge received");
});
bus.on("net:adminAuthResult", (data) => {
  const msg = unwrap(data);
  adminActive = msg.admin === true;
  if (isAdminPage) adminStatus.textContent = adminActive ? "Admin unlocked" : "Admin locked";
  adminStatus.style.color = adminActive ? "#2e7d32" : "#c62828";
  adminLogin.hidden = !isAdminPage || adminActive;
  adminLogout.hidden = !adminActive;
  appendChatMessage({
    name: "System",
    text: msg.message,
    color: "#78909c",
    system: true
  });
  logger.info("admin:auth", adminActive ? "accepted" : "rejected");
});
bus.on("net:commandResult", (data) => {
  const msg = unwrap(data);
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
      massEl.textContent = "Mass: \u2014";
    } else {
      const mine = me && state?.players.find((player) => player.id === me.id);
      massEl.textContent = mine ? `Mass: ${mine.mass}` : "Mass: \u2014";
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
    error: !msg.ok
  });
  logger.info("admin:command", msg.ok ? "ok" : "rejected", msg.message);
});
bus.on("net:chat", (data) => {
  const msg = unwrap(data);
  appendChatMessage(msg);
});
bus.on("net:chatError", (data) => {
  const msg = unwrap(data);
  appendChatMessage({
    name: "System",
    text: msg.message,
    system: true,
    error: true
  });
});
bus.on("net:death", (data) => {
  const msg = unwrap(data);
  logger.warn("net:death", msg.killer);
  dead = true;
  document.body.classList.add("player-dead");
  deathMsg.textContent = `You were eaten by ${msg.killer || "a bigger cell"}.`;
  deathOverlay.classList.remove("hidden");
});
bus.on("net:state", (data) => {
  applyState(unwrap(data));
});
function applyState(msg) {
  state = msg;
  if (spectateName && spectatePlayerId) {
    const target = msg.players.find((player) => player.id === spectatePlayerId);
    if (target) {
      if (spectateMissingSince !== null) {
        appendChatMessage({
          name: "System",
          text: `${spectateName} respawned; resuming spectate.`,
          system: true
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
          system: true
        });
      }
      const elapsed = Date.now() - spectateMissingSince;
      if (elapsed >= 1e4 && !spectateFallbackSent) {
        const otherPlayers = msg.players.filter((player) => player.id !== spectatePlayerId && player.id !== me?.id);
        const alternatives = otherPlayers.length > 0 ? otherPlayers : msg.players.filter((player) => player.id !== spectatePlayerId);
        if (alternatives.length > 0) {
          const next = alternatives[Math.floor(Math.random() * alternatives.length)];
          spectateFallbackSent = true;
          appendChatMessage({
            name: "System",
            text: `${spectateName} did not respawn; switching to ${next.name}.`,
            system: true
          });
          send({
            type: "spectate",
            targetId: next.id
          });
        } else {
          spectateMissingSince = Date.now();
        }
      }
      const secondsLeft = Math.max(0, 10 - Math.floor(elapsed / 1e3));
      spectateLabel.textContent = `Waiting: ${spectateName} (${secondsLeft}s)`;
    }
  }
  const seen = /* @__PURE__ */ new Set();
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
          wobbleV: 0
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
  const foodSeen = /* @__PURE__ */ new Set();
  for (const food of msg.foods) {
    foodSeen.add(food.id);
    const prev = foodAt(food.id);
    if (!prev) {
      putFood({
        id: food.id,
        x: food.x,
        y: food.y,
        tx: food.x,
        ty: food.y
      });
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
  const mine = me ? msg.players.find((p) => p.id === me.id) : null;
  if (mine && mine.cells.length > 0 && dead) {
    dead = false;
    deathOverlay.classList.add("hidden");
    document.body.classList.remove("player-dead");
    if (spectateName) send({
      type: "spectate",
      stop: true
    });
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
      const secondsLeft = Math.max(0, 10 - Math.floor((Date.now() - (spectateMissingSince ?? Date.now())) / 1e3));
      massEl.textContent = `Waiting for ${spectateName} (${secondsLeft}s)`;
    }
  } else {
    massEl.textContent = mine ? `Mass: ${mine.mass}` : "Mass: \u2014";
  }
  lbList.replaceChildren();
  for (const entry of msg.leaderboard) {
    const li = document.createElement("li");
    li.textContent = `${entry.name} \xB7 ${entry.mass}`;
    if (me && entry.id === me.id) li.className = "me";
    else if (entry.isBot) li.className = "bot";
    lbList.appendChild(li);
  }
}
var lastFrame = performance.now();
function advanceSmoothing(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1e3));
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
  const viewed = spectatePlayerId ? state.players.find((p) => p.id === spectatePlayerId) : me ? state.players.find((p) => p.id === me.id) : null;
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
  return m > 0 ? {
    x: x / m,
    y: y / m,
    mass: m
  } : null;
}
function radius(mass) {
  return Math.max(11, Math.sqrt(Math.max(mass, 1)) * 3.6);
}
function drawGrid(left, right, top, bottom) {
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
function drawFood(food, x, y) {
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = food.color;
  ctx.beginPath();
  ctx.arc(x, y, food.r, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}
function drawVirus(v) {
  ctx.fillStyle = "#5ed362";
  ctx.strokeStyle = "#2e9b45";
  ctx.lineWidth = 2 / scale;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * TAU;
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
function drawPellet(p) {
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, TAU);
  ctx.fill();
}
function drawSquishedCellPath(x, y, r, angle, stretchX, stretchY, world) {
  const points = [];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const segments = 64;
  for (let i = 0; i < segments; i++) {
    const a = i / segments * TAU;
    const localX = Math.cos(a) * r * stretchX;
    const localY = Math.sin(a) * r * stretchY;
    points.push({
      x: clamp(x + localX * cos - localY * sin, 0, world.width),
      y: clamp(y + localX * sin + localY * cos, 0, world.height)
    });
  }
  const midpoint = (a, b) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2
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
function drawCell(cell, player, isMine, world) {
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
  const touchesWall = x - extent < 0 || y - extent < 0 || x + extent > world.width || y + extent > world.height;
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
function render(now) {
  frameCount++;
  if (now - fpsSampleAt >= 500) {
    fpsValue = frameCount * 1e3 / (now - fpsSampleAt);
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
    const drawable = [];
    for (const player of state.players) {
      for (const cell of player.cells) {
        drawable.push({
          cell,
          player,
          mine: !!(me && player.id === me.id)
        });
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
    eject: pendingEject
  });
  pendingSplit = false;
  pendingEject = false;
}, 33);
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
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if (e.code === "Space") {
    e.preventDefault();
    emitLocal("ui:split");
  } else if (e.key === "w" || e.key === "W") {
    emitLocal("ui:eject");
  }
});
el("split-btn").addEventListener("pointerdown", () => emitLocal("ui:split"));
el("eject-btn").addEventListener("pointerdown", () => emitLocal("ui:eject"));
bus.on("ui:play", (data) => {
  const { name, lobby } = unwrap(data);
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
    lobby: lobbySelect.value || "arena"
  });
});
el("spectate-random").addEventListener("click", () => {
  const lobby = lobbySelect.value || "arena";
  if (!ws || ws.readyState !== WebSocket.OPEN || selectedLobby !== lobby) {
    connect(lobby, "", true);
  } else {
    send({
      type: "command",
      command: "/spectate @r"
    });
  }
});
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") el("play").click();
});
bus.on("ui:respawn", () => {
  logger.info("ui:respawn");
  send({
    type: "respawn"
  });
  deathOverlay.classList.add("hidden");
});
el("respawn").addEventListener("click", () => emitLocal("ui:respawn"));
adminLogin.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isAdminPage) return;
  if (!adminNonce || !ws || ws.readyState !== WebSocket.OPEN) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      send({
        type: "adminChallengeRequest"
      });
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
    send({
      type: "adminAuth",
      proof
    });
    adminStatus.textContent = "Checking password\u2026";
    logger.info("admin:auth submitted");
  } catch (error) {
    logger.warn("admin:proof failed", error);
    appendChatMessage({
      name: "System",
      text: "Could not create an authentication proof in this browser.",
      system: true,
      error: true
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
    appendChatMessage({
      name: "You",
      text,
      system: false,
      color: "#546e7a"
    });
    send({
      type: "command",
      command: text
    });
    return;
  }
  if (/^\/admin\s+logout$/i.test(text)) {
    send({
      type: "command",
      command: text
    });
    return;
  }
  if (/^\/admin(?:\s|$)/i.test(text)) {
    appendChatMessage({
      name: "System",
      text: isAdminPage ? "Use the password field above to unlock admin commands." : "Admin sign-in is available on /agario/admin.",
      system: true,
      error: true
    });
    return;
  }
  if (text.startsWith("/")) {
    logger.info("chat:command", text.split(/\s+/, 1)[0]);
    appendChatMessage({
      name: "You",
      text,
      system: false,
      color: "#546e7a"
    });
    send({
      type: "command",
      command: text
    });
    return;
  }
  send({
    type: "chat",
    text
  });
});
adminLogout.addEventListener("click", () => {
  if (adminActive) send({
    type: "command",
    command: "/admin logout"
  });
});
function cycleSpectate(offset) {
  const players = state?.players ?? [];
  if (players.length === 0) return;
  const current = players.findIndex((player) => player.id === spectatePlayerId);
  const nextIndex = current < 0 ? offset > 0 ? 0 : players.length - 1 : (current + offset + players.length) % players.length;
  const next = players[nextIndex];
  if (next) send({
    type: "spectate",
    targetId: next.id
  });
}
el("spectate-prev").addEventListener("click", () => cycleSpectate(-1));
el("spectate-next").addEventListener("click", () => cycleSpectate(1));
el("spectate-exit").addEventListener("click", () => send({
  type: "spectate",
  stop: true
}));
nameInput.value = "Player" + randomCeil(99, 10);
if (isAdminPage) logger.info("client:admin-page");
logger.info("client:ready", sessionId);
