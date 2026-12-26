import { logger } from "./lib/logger";
import { resetMemoryRateLimiter } from "./lib/rate-limit";

let shutdownRegistered = false;

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || shutdownRegistered) {
    return;
  }
  shutdownRegistered = true;

  const handleShutdown = (signal: NodeJS.Signals) => {
    logger.info({ signal }, "received shutdown signal, draining in-memory state");
    resetMemoryRateLimiter();
  };

  process.once("SIGTERM", () => handleShutdown("SIGTERM"));
  process.once("SIGINT", () => handleShutdown("SIGINT"));
}
