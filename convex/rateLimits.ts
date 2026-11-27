import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError } from "convex/values";
import { components } from "./_generated/api";
import type { MutationCtx } from "./_generated/server";

// Players are anonymous, so a per-session limit alone is easy to dodge with a
// fresh sessionId. The global limit caps how fast anyone can fill the database.
const rateLimiter = new RateLimiter(components.rateLimiter, {
  createRoom: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 5 },
  createRoomGlobal: { kind: "fixed window", rate: 120, period: MINUTE },
  joinRoom: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 10 },
  addBot: { kind: "token bucket", rate: 30, period: MINUTE, capacity: 10 },
});

type LimitName = "createRoom" | "createRoomGlobal" | "joinRoom" | "addBot";

export async function enforceRateLimit(
  ctx: MutationCtx,
  name: LimitName,
  key?: string,
): Promise<void> {
  const { ok } = await rateLimiter.limit(ctx, name, key === undefined ? {} : { key });
  if (!ok) throw new ConvexError("RATE_LIMITED");
}
