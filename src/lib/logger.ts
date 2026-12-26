import pino from "pino";

export const logger = pino({
  name: "claude-code-nfc",
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === "test" ? "silent" : "info"),
  base: {
    env: process.env.NODE_ENV || "development",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function createRequestLogger(requestId: string, route: string) {
  return logger.child({ requestId, route });
}
