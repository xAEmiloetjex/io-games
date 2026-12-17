// lib/std/ddrm/core/utils/maps.ts
function trueMap() {
  let map_store = Array();
  function entries() {
    return [
      ...map_store
    ];
  }
  function keys2() {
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
    keys: keys2,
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

// client/diepio.ts
var TAU = Math.PI * 2;
var clamp = (n, min, max) => Math.max(min, Math.min(max, n));
var lerp = (a, b, t) => a + (b - a) * t;
function el(id) {
  return document.getElementById(id);
}
var canvas = el("game");
var ctx = canvas.getContext("2d");
var startOverlay = el("start");
var deathOverlay = el("death");
var statusEl = el("status");
var nameInput = el("name");
var scoreEl = el("score");
var deathMsg = el("death-msg");
var debugToggle = el("debug-toggle");
var debugPanel = el("debug-panel");
var debugFps = el("debug-fps");
var debugPing = el("debug-ping");
var debugUp = el("debug-up");
var debugDown = el("debug-down");
var debugConnection = el("debug-connection");
var debugQueued = el("debug-queued");
var leaderboard = el("lb-list");
var arenaSelect = el("arena");
var arenaCurrent = el("arena-current");
var chatBox = el("chat-box");
var chatHide = el("chat-hide");
var chatShow = el("chat-show");
var chatMessages = el("chat-messages");
var chatInput = el("chat-input");
var chatForm = el("chat-form");
var adminStatus = el("admin-status");
var adminHint = el("admin-hint");
var adminLogin = el("admin-login");
var adminPassword = el("admin-password");
var adminLogout = el("admin-logout");
var spectateControls = el("spectate-controls");
var spectateLabel = el("spectate-label");
var isAdminPage = location.pathname === "/diepio/admin";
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
var logger = new Logger(`Diep/Client:${mkRandStr2(6, "0123456789abcdef")}`);
var bus = new EventEmitter();
var net = new EventEmitter();
bus.addChild(net, bus);
function unwrap(value) {
  return Array.isArray(value) && value.length === 1 ? value[0] : value;
}
function emitLocal(name, value) {
  bus.emit(name, value).catch(() => {
  });
}
function emitNet(name, value) {
  net.emit(name, value).catch(() => {
  });
}
function appendChat(message) {
  const li = document.createElement("li");
  li.textContent = message.system ? message.text : `${message.name}: ${message.text}`;
  if (message.color && !message.system) li.style.color = message.color;
  if (message.system) li.classList.add("system");
  if (message.error) li.classList.add("command-error");
  chatMessages.appendChild(li);
  while (chatMessages.children.length > 60) chatMessages.firstElementChild?.remove();
  chatMessages.scrollTop = chatMessages.scrollHeight;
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
var width = 0;
var height = 0;
var dpr = 1;
function resize() {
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
var players = new Vec().allowUnsafe(true);
var playerSlots = /* @__PURE__ */ new Map();
var freeSlots = [];
var nextSlot = 0;
var shapes = [];
var bullets = [];
var state = null;
var me = null;
var socket = null;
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
var pendingName = "";
var selectedArena = "classic";
var connectedArena = null;
var camera = {
  x: 2100,
  y: 2100
};
var zoom = 1;
var mouse = {
  x: width / 2,
  y: height / 2
};
var keys = /* @__PURE__ */ new Set();
var shooting = false;
var dead = false;
var adminNonce = null;
var adminActive = false;
var spectateName = null;
var spectatePlayerId = null;
var spectateMissingSince = null;
var spectateFallbackSent = false;
var lastFrame = performance.now();
function send(value) {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  const serialized = JSON.stringify(value);
  socket.send(serialized);
  bytesSent += networkEncoder.encode(serialized).byteLength;
  messagesSent++;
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
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    pendingPing = null;
    pingMs = null;
  } else if (!debugPanel.hidden) {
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
  debugConnection.textContent = socket?.readyState === WebSocket.OPEN ? "Connected" : "Disconnected";
  debugQueued.textContent = socket?.readyState === WebSocket.OPEN ? `${socket.bufferedAmount} B` : "\u2014";
}, 500);
function getPlayer(id) {
  const slot = playerSlots.get(id);
  return slot === void 0 ? null : players.getIdx(slot);
}
function applyState(next) {
  state = next;
  shapes = next.shapes;
  bullets = next.bullets;
  if (spectateName && spectatePlayerId) {
    const target = next.players.find((player) => player.id === spectatePlayerId);
    if (target) {
      if (spectateMissingSince !== null) {
        appendChat({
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
        appendChat({
          name: "System",
          text: `${spectateName} was destroyed. Waiting up to 10 seconds for a respawn.`,
          system: true
        });
      }
      const elapsed = Date.now() - spectateMissingSince;
      if (elapsed >= 1e4 && !spectateFallbackSent) {
        const others = next.players.filter((player) => player.id !== spectatePlayerId && player.id !== me?.id);
        const candidates = others.length ? others : next.players.filter((player) => player.id !== spectatePlayerId);
        if (candidates.length) {
          const target2 = candidates[Math.floor(Math.random() * candidates.length)];
          spectateFallbackSent = true;
          appendChat({
            name: "System",
            text: `Switching spectate to ${target2.name}.`,
            system: true
          });
          send({
            type: "spectate",
            targetId: target2.id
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
  for (const player of next.players) {
    seen.add(player.id);
    const current = getPlayer(player.id);
    if (!current) {
      const value = {
        ...player,
        tx: player.x,
        ty: player.y
      };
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
  const own = me ? next.players.find((player) => player.id === me.id) : null;
  const viewed = spectatePlayerId ? next.players.find((player) => player.id === spectatePlayerId) : own;
  if (viewed) {
    scoreEl.textContent = spectateName ? `Spectating ${viewed.name} \xB7 Score ${viewed.score}` : `Score: ${viewed.score} \xB7 Level ${viewed.level}`;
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
    li.textContent = `${row.name} \xB7 ${row.score}`;
    if (me && row.id === me.id) li.className = "me";
    leaderboard.appendChild(li);
  }
}
bus.on("child::message", (data) => {
  const message = unwrap(data);
  emitLocal(`net:${String(message.type)}`, message);
});
bus.on("net:joined", (data) => {
  const message = unwrap(data);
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
bus.on("net:diepState", (data) => applyState(unwrap(data)));
bus.on("net:error", (data) => {
  const message = unwrap(data);
  statusEl.textContent = message.message;
  appendChat({
    name: "System",
    text: message.message,
    system: true,
    error: true
  });
});
bus.on("net:death", (data) => {
  const message = unwrap(data);
  dead = true;
  document.body.classList.add("player-dead");
  deathMsg.textContent = `Your tank was destroyed by ${message.killer}.`;
  deathOverlay.classList.remove("hidden");
});
bus.on("net:adminChallenge", (data) => {
  adminNonce = unwrap(data).nonce;
});
bus.on("net:adminAuthResult", (data) => {
  const message = unwrap(data);
  adminActive = message.admin;
  adminStatus.textContent = adminActive ? "Admin unlocked" : message.message;
  adminStatus.style.color = adminActive ? "#2e8b57" : "#c62828";
  adminLogin.hidden = !isAdminPage || adminActive;
  adminLogout.hidden = !adminActive;
  appendChat({
    name: "System",
    text: message.message,
    system: true
  });
});
bus.on("net:commandResult", (data) => {
  const message = unwrap(data);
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
  appendChat({
    name: "System",
    text: message.message,
    system: true,
    error: !message.ok
  });
});
bus.on("net:chat", (data) => appendChat(unwrap(data)));
bus.on("net:chatError", (data) => {
  const message = unwrap(data);
  appendChat({
    name: "System",
    text: message.message,
    system: true,
    error: true
  });
});
function drawGrid(left, right, top, bottom) {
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
function drawShape(shape) {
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
    const width2 = shape.radius * 1.7;
    ctx.fillStyle = "rgba(40,50,60,.65)";
    ctx.fillRect(-width2 / 2, shape.radius + 8, width2, 4 / zoom);
    ctx.fillStyle = "#69d69a";
    ctx.fillRect(-width2 / 2, shape.radius + 8, width2 * shape.health / shape.maxHealth, 4 / zoom);
  }
  ctx.restore();
}
function drawTank(player) {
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
function render(now) {
  frameCount++;
  if (now - fpsSampleAt >= 500) {
    fpsValue = frameCount * 1e3 / (now - fpsSampleAt);
    frameCount = 0;
    fpsSampleAt = now;
  }
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1e3));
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
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if ([
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "ArrowUp",
    "ArrowLeft",
    "ArrowDown",
    "ArrowRight"
  ].includes(event.code)) {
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
  const moveX = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
  const moveY = Number(keys.has("KeyS") || keys.has("ArrowDown")) - Number(keys.has("KeyW") || keys.has("ArrowUp"));
  send({
    type: "input",
    moveX,
    moveY,
    aimX: camera.x + (mouse.x - width / 2) / zoom,
    aimY: camera.y + (mouse.y - height / 2) / zoom,
    shoot: shooting
  });
}, 33);
function connect(name, arena, spectateRandom = false, joinOnConnect = true) {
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
  socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/diepio/ws?arena=${encodeURIComponent(arena)}`);
  statusEl.textContent = "Connecting\u2026";
  socket.onopen = () => {
    statusEl.textContent = joinOnConnect || spectateRandom ? "Connected \xB7 joining\u2026" : "Connected \xB7 waiting for Play or Spectate";
    if (isAdminPage) send({
      type: "adminChallengeRequest"
    });
    if (spectateRandom) send({
      type: "command",
      command: "/spectate @r"
    });
    else if (joinOnConnect) send({
      type: "join",
      name: pendingName
    });
  };
  socket.onclose = () => {
    pendingPing = null;
    pingMs = null;
    statusEl.textContent = "Disconnected \u2014 refresh to reconnect";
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
      const message = JSON.parse(raw);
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
      send({
        type: "adminChallengeRequest"
      });
      adminStatus.textContent = "Refreshing sign-in challenge; click Unlock again.";
    } else {
      adminStatus.textContent = "Connecting to Diep lobby\u2026";
    }
    return;
  }
  const password = adminPassword.value;
  adminPassword.value = "";
  try {
    send({
      type: "adminAuth",
      proof: await adminProof(password, adminNonce)
    });
    adminStatus.textContent = "Checking password\u2026";
  } catch (error) {
    logger.warn("admin:proof failed", error);
    appendChat({
      name: "System",
      text: "Could not create an authentication proof.",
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
  if (/^\/admin\s+logout$/i.test(text)) {
    send({
      type: "command",
      command: text
    });
  } else if (/^\/admin(?:\s|$)/i.test(text)) {
    appendChat({
      name: "System",
      text: isAdminPage ? "Use the password field above to unlock admin commands." : "Admin sign-in is at /diepio/admin.",
      system: true,
      error: true
    });
  } else if (text.startsWith("/")) {
    appendChat({
      name: "You",
      text
    });
    send({
      type: "command",
      command: text
    });
  } else {
    send({
      type: "chat",
      text
    });
  }
});
adminLogout.addEventListener("click", () => {
  if (adminActive) send({
    type: "command",
    command: "/admin logout"
  });
});
function cycleSpectate(offset) {
  const list = state?.players ?? [];
  if (!list.length) return;
  const current = list.findIndex((player) => player.id === spectatePlayerId);
  const index = current < 0 ? offset > 0 ? 0 : list.length - 1 : (current + offset + list.length) % list.length;
  send({
    type: "spectate",
    targetId: list[index].id
  });
}
el("spectate-prev").addEventListener("click", () => cycleSpectate(-1));
el("spectate-next").addEventListener("click", () => cycleSpectate(1));
el("spectate-exit").addEventListener("click", () => send({
  type: "spectate",
  stop: true
}));
el("play").addEventListener("click", () => {
  const name = (nameInput.value || "").trim() || "Anon";
  const arena = arenaSelect.value || selectedArena;
  if (socket?.readyState === WebSocket.OPEN && connectedArena === arena && me) return;
  if (socket?.readyState === WebSocket.OPEN && connectedArena === arena) send({
    type: "join",
    name
  });
  else connect(name, arena);
});
el("spectate-random").addEventListener("click", () => {
  const arena = arenaSelect.value || selectedArena;
  if (!socket || socket.readyState !== WebSocket.OPEN || connectedArena !== arena) {
    connect(nameInput.value || "Spectator", arena, true);
  } else {
    send({
      type: "command",
      command: "/spectate @r"
    });
  }
});
nameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") el("play").click();
});
el("respawn").addEventListener("click", () => {
  dead = false;
  deathOverlay.classList.add("hidden");
  document.body.classList.remove("player-dead");
  send({
    type: "respawn"
  });
});
nameInput.value = `Tank${randomCeil(99, 10)}`;
async function loadArenas() {
  try {
    const response = await fetch("/diepio/api/arenas");
    const arenas = await response.json();
    arenaSelect.replaceChildren();
    arenaCurrent.replaceChildren();
    for (const arena of arenas) {
      for (const select of [
        arenaSelect,
        arenaCurrent
      ]) {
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
