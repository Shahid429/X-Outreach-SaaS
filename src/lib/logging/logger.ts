/**
 * Minimal leveled logger. Centralizes the console.* call sites so log format
 * (and, eventually, a real sink) can change in one place instead of N call sites.
 */

type LogMeta = Record<string, unknown> | undefined;

function format(scope: string, message: string): string {
  return `[${scope}] ${message}`;
}

export function createLogger(scope: string) {
  return {
    info(message: string, meta?: LogMeta) {
      console.log(format(scope, message), meta ?? "");
    },
    warn(message: string, meta?: LogMeta) {
      console.warn(format(scope, message), meta ?? "");
    },
    error(message: string, meta?: LogMeta) {
      console.error(format(scope, message), meta ?? "");
    },
  };
}

export type Logger = ReturnType<typeof createLogger>;
