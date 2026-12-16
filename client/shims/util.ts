/** Minimal browser shim for node:util's format(), used by lib/std/ddrm/logger.ts. */
export function format(...args: unknown[]): string {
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

export default { format };
