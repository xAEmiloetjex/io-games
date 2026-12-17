import { Logger } from "./lib/std/ddrm/logger.ts";
import { Logger as RouterLogger } from "./lib/shared/logger.ts";

const priorities: Record<string, number> = {
  debug: 0,
  info: 1,
  log: 1,
  http: 1,
  warn: 2,
  warning: 2,
  silent: 2,
  error: 3,
  err: 3,
};

let threshold = priorities.info;

function messagePriority(level: string | number): number {
  const name = typeof level === "number"
    ? ["info", "warn", "error", "debug", "http"][level] ?? "info"
    : level.toLowerCase();
  return priorities[name] ?? priorities.info;
}

function shouldLog(level: string | number): boolean {
  return messagePriority(level) >= threshold;
}

const standardLoggerLog = Logger.prototype.log;
Logger.prototype.log = function (this: Logger, level: string | number, ...args: any[]) {
  if (shouldLog(level)) standardLoggerLog.call(this, level, ...args);
};

const routerLoggerLog = RouterLogger.prototype.log;
RouterLogger.prototype.log = function (
  this: RouterLogger,
  level: string | number,
  ...args: any[]
) {
  if (shouldLog(level)) routerLoggerLog.call(this, level, ...args);
};

let restoreConsoleLog: typeof console.log | null = null;

/** Configure the application log threshold; "silent" still shows warnings/errors. */
export function configureLogging(level: string): void {
  threshold = priorities[level.toLowerCase()] ?? priorities.info;
  if (threshold >= priorities.warn && restoreConsoleLog === null) {
    const originalConsoleLog = console.log.bind(console);
    console.log = (...args: any[]) => {
      if (
        typeof args[0] === "string" &&
        args[0].startsWith("Registering: (")
      ) return;
      originalConsoleLog(...args);
    };
    restoreConsoleLog = originalConsoleLog;
  } else if (threshold < priorities.warn && restoreConsoleLog !== null) {
    console.log = restoreConsoleLog;
    restoreConsoleLog = null;
  }
}
