import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { BOT_HEARTBEAT, handOverToBot, newBotSessionId, reclaimFromBot } from "./games";
import { enforceRateLimit } from "./rateLimits";

const CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const HEARTBEAT_TIMEOUT_MS = 45_000;
const MAX_NICKNAME_LENGTH = 20;
const MIN_AVATAR_ID = 1;
const MAX_AVATAR_ID = 8;

function generateCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function sanitizeNickname(raw: string, fallback = "Górnik"): string {
  const trimmed = raw.trim().slice(0, MAX_NICKNAME_LENGTH);
  return trimmed || fallback;
}

function sanitizeAvatarId(id: number): number {
  return Math.min(MAX_AVATAR_ID, Math.max(MIN_AVATAR_ID, Math.round(id)));
}

const BOT_NAMES = [
  "Borys",
  "Grzmot",
  "Kilofek",
  "Bruno",
  "Dratwa",
  "Kruk",
  "Bodo",
  "Ruda",
  "Mruk",
  "Wiertło",
];

// A room with no humans left is gone, bots included.
async function cleanRoomIfEmpty(ctx: MutationCtx, roomId: Id<"rooms">) {
  const remaining = await ctx.db
    .query("players")
    .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
    .take(11);
  if (remaining.some((p) => !p.isBot)) return;
  for (const bot of remaining) await ctx.db.delete(bot._id);
  if (await ctx.db.get(roomId)) await ctx.db.delete(roomId);
  // Its game and cards would otherwise stay in the database forever.
  await ctx.scheduler.runAfter(0, internal.rooms.purgeRoomGames, { roomId });
}

// After someone left: close the room when no person is left in it, otherwise
// make sure one of the people is the host.
async function settleRoom(ctx: MutationCtx, roomId: Id<"rooms">) {
  const remaining = await ctx.db
    .query("players")
    .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
    .take(11);
  const humans = remaining.filter((p) => !p.isBot);
  if (humans.length === 0) {
    await cleanRoomIfEmpty(ctx, roomId);
  } else if (!humans.some((p) => p.isHost)) {
    await ctx.db.patch(humans[0]._id, { isHost: true });
    await ctx.db.patch(roomId, { hostSessionId: humans[0].sessionId });
  }
}

// Takes a person out of their room. Mid-game a bot keeps their seat instead.
async function removePlayer(ctx: MutationCtx, player: Doc<"players">, detach: boolean) {
  const room = await ctx.db.get(player.roomId);
  if (room?.status === "playing" && (!player.isBot || player.standIn)) {
    await handOverToBot(ctx, player, detach);
  } else {
    await ctx.db.delete(player._id);
  }
  await settleRoom(ctx, player.roomId);
}

const PURGE_BATCH = 500;

// Deletes every game of a removed room with its cards, in batches that
// reschedule themselves so each run stays inside transaction limits.
export const purgeRoomGames = internalMutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, args) => {
    const game = await ctx.db
      .query("games")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .first();
    if (!game) return null;

    const events = await ctx.db
      .query("gameEvents")
      .withIndex("by_gameId", (q) => q.eq("gameId", game._id))
      .take(PURGE_BATCH);
    for (const event of events) await ctx.db.delete(event._id);
    const cards =
      events.length < PURGE_BATCH
        ? await ctx.db
            .query("gameCards")
            .withIndex("by_gameId", (q) => q.eq("gameId", game._id))
            .take(PURGE_BATCH)
        : [];
    for (const card of cards) await ctx.db.delete(card._id);
    if (events.length < PURGE_BATCH && cards.length < PURGE_BATCH) await ctx.db.delete(game._id);

    await ctx.scheduler.runAfter(0, internal.rooms.purgeRoomGames, args);
    return null;
  },
});

// One-off sweep for games left behind before purgeRoomGames existed:
// npx convex run rooms:purgeOrphanedGames '{"cursor":null}'
export const purgeOrphanedGames = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("games").paginate({ numItems: 100, cursor: args.cursor });
    const orphanedRooms = new Set<Id<"rooms">>();
    for (const game of page.page) {
      if (!(await ctx.db.get(game.roomId))) orphanedRooms.add(game.roomId);
    }
    for (const roomId of orphanedRooms) {
      await ctx.scheduler.runAfter(0, internal.rooms.purgeRoomGames, { roomId });
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.rooms.purgeOrphanedGames, {
        cursor: page.continueCursor,
      });
    }
    return orphanedRooms.size;
  },
});

export const create = mutation({
  args: {
    sessionId: v.string(),
    nickname: v.string(),
    avatarId: v.number(),
  },
  handler: async (ctx, args) => {
    await enforceRateLimit(ctx, "createRoom", args.sessionId);
    await enforceRateLimit(ctx, "createRoomGlobal");
    const nickname = sanitizeNickname(args.nickname);
    const avatarId = sanitizeAvatarId(args.avatarId);

    const existingPlayer = await ctx.db
      .query("players")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .first();

    if (existingPlayer) await removePlayer(ctx, existingPlayer, true);

    let code = generateCode();
    while (
      (await ctx.db
        .query("rooms")
        .withIndex("by_code", (q) => q.eq("code", code))
        .unique()) !== null
    ) {
      code = generateCode();
    }

    const roomId = await ctx.db.insert("rooms", {
      code,
      hostSessionId: args.sessionId,
      status: "waiting",
      settings: {
        maxPlayers: 10,
        numberOfRounds: 3,
        turnTimeLimitSeconds: 60,
        enableBrokenToolPenalty: false,
      },
    });

    await ctx.db.insert("players", {
      roomId,
      sessionId: args.sessionId,
      nickname,
      avatarId,
      isHost: true,
      lastHeartbeat: Date.now(),
    });

    return { code };
  },
});

export const join = mutation({
  args: {
    sessionId: v.string(),
    nickname: v.string(),
    avatarId: v.number(),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    await enforceRateLimit(ctx, "joinRoom", args.sessionId);
    const normalizedCode = args.code.trim().toUpperCase();
    const nickname = sanitizeNickname(args.nickname);
    const avatarId = sanitizeAvatarId(args.avatarId);

    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", normalizedCode))
      .unique();

    if (!room) throw new ConvexError("ROOM_NOT_FOUND");
    if (room.status !== "waiting") throw new ConvexError("GAME_ALREADY_STARTED");

    const players = await ctx.db
      .query("players")
      .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
      .take(11);

    const alreadyIn = players.find((p) => p.sessionId === args.sessionId);
    if (alreadyIn) {
      await ctx.db.patch(alreadyIn._id, {
        nickname,
        avatarId,
        lastHeartbeat: Date.now(),
      });
      return { code: room.code };
    }

    if (players.length >= room.settings.maxPlayers) throw new ConvexError("ROOM_FULL");

    const existingPlayer = await ctx.db
      .query("players")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .first();

    if (existingPlayer) await removePlayer(ctx, existingPlayer, true);

    await ctx.db.insert("players", {
      roomId: room._id,
      sessionId: args.sessionId,
      nickname,
      avatarId,
      isHost: false,
      lastHeartbeat: Date.now(),
    });

    return { code: room.code };
  },
});

export const leave = mutation({
  args: {
    sessionId: v.string(),
    roomId: v.id("rooms"),
  },
  handler: async (ctx, args) => {
    const player = await ctx.db
      .query("players")
      .withIndex("by_roomId_and_sessionId", (q) =>
        q.eq("roomId", args.roomId).eq("sessionId", args.sessionId),
      )
      .unique();

    if (player) await removePlayer(ctx, player, false);
  },
});

export const heartbeat = mutation({
  args: {
    sessionId: v.string(),
    roomId: v.id("rooms"),
  },
  handler: async (ctx, args) => {
    const player = await ctx.db
      .query("players")
      .withIndex("by_roomId_and_sessionId", (q) =>
        q.eq("roomId", args.roomId).eq("sessionId", args.sessionId),
      )
      .unique();

    if (!player) return;
    if (player.standIn) await reclaimFromBot(ctx, player);
    else await ctx.db.patch(player._id, { lastHeartbeat: Date.now() });
  },
});

const VALID_TURN_TIMES = new Set([30, 60, 90, 120]);

export const updateSettings = mutation({
  args: {
    sessionId: v.string(),
    roomId: v.id("rooms"),
    settings: v.object({
      maxPlayers: v.number(),
      numberOfRounds: v.number(),
      turnTimeLimitSeconds: v.number(),
      enableBrokenToolPenalty: v.boolean(),
    }),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new ConvexError("ROOM_NOT_FOUND");
    if (room.hostSessionId !== args.sessionId) throw new ConvexError("NOT_HOST");

    const players = await ctx.db
      .query("players")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .take(11);

    const s = args.settings;
    await ctx.db.patch(args.roomId, {
      settings: {
        maxPlayers: Math.min(10, Math.max(Math.max(3, players.length), Math.round(s.maxPlayers))),
        numberOfRounds: Math.min(3, Math.max(1, Math.round(s.numberOfRounds))),
        turnTimeLimitSeconds: VALID_TURN_TIMES.has(s.turnTimeLimitSeconds)
          ? s.turnTimeLimitSeconds
          : 60,
        enableBrokenToolPenalty: s.enableBrokenToolPenalty,
      },
    });
  },
});

// C1 fix: never expose sessionId or hostSessionId to clients
export const get = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();

    if (!room) return null;

    const players = await ctx.db
      .query("players")
      .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
      .take(10);

    return {
      _id: room._id,
      _creationTime: room._creationTime,
      code: room.code,
      status: room.status,
      settings: room.settings,
      // sessionId stripped — it is the auth token and must never be broadcast
      players: players.map(({ sessionId: _s, ...rest }) => rest),
    };
  },
});

// Returns only the caller's own identity — sessionId is never visible to other clients
export const getMyPlayer = query({
  args: { code: v.string(), sessionId: v.string() },
  handler: async (ctx, args) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();

    if (!room) return null;

    const player = await ctx.db
      .query("players")
      .withIndex("by_roomId_and_sessionId", (q) =>
        q.eq("roomId", room._id).eq("sessionId", args.sessionId),
      )
      .unique();

    if (!player) return null;
    return { _id: player._id, isHost: player.isHost };
  },
});

// C1 fix: target identified by playerId (document id) not sessionId
export const kickPlayer = mutation({
  args: {
    sessionId: v.string(),
    roomId: v.id("rooms"),
    targetPlayerId: v.id("players"),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new ConvexError("ROOM_NOT_FOUND");
    if (room.hostSessionId !== args.sessionId) throw new ConvexError("NOT_HOST");
    if (room.status !== "waiting") throw new ConvexError("GAME_ALREADY_STARTED");

    const player = await ctx.db.get(args.targetPlayerId);
    if (!player || player.roomId !== args.roomId || player.isHost) return;
    await ctx.db.delete(player._id);
  },
});

export const transferHost = mutation({
  args: {
    sessionId: v.string(),
    roomId: v.id("rooms"),
    targetPlayerId: v.id("players"),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new ConvexError("ROOM_NOT_FOUND");
    if (room.hostSessionId !== args.sessionId) throw new ConvexError("NOT_HOST");

    const target = await ctx.db.get(args.targetPlayerId);
    if (!target || target.roomId !== args.roomId) throw new ConvexError("PLAYER_NOT_FOUND");
    if (target.sessionId === args.sessionId) throw new ConvexError("CANNOT_TRANSFER_TO_SELF");
    if (target.isBot) throw new ConvexError("CANNOT_TRANSFER_TO_BOT");

    const currentHost = await ctx.db
      .query("players")
      .withIndex("by_roomId_and_sessionId", (q) =>
        q.eq("roomId", args.roomId).eq("sessionId", args.sessionId),
      )
      .unique();

    if (currentHost) {
      await ctx.db.patch(currentHost._id, { isHost: false });
    }

    await ctx.db.patch(target._id, { isHost: true });
    await ctx.db.patch(args.roomId, { hostSessionId: target.sessionId });
  },
});

export const cleanupInactivePlayers = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - HEARTBEAT_TIMEOUT_MS;

    const stalePlayers = await ctx.db
      .query("players")
      .withIndex("by_lastHeartbeat", (q) => q.lt("lastHeartbeat", cutoff))
      .take(50);

    for (const player of stalePlayers) {
      // An earlier removal in this batch may have closed the room already.
      if (await ctx.db.get(player._id)) await removePlayer(ctx, player, false);
    }

    // H2 fix: if batch was full there may be more stale players — schedule continuation
    if (stalePlayers.length === 50) {
      await ctx.scheduler.runAfter(0, internal.rooms.cleanupInactivePlayers, {});
    }
  },
});

// Host-only: seat a bot in the lobby. Bots play their own turns on the server
// (games.botTurn) and are removed with kickPlayer like anyone else.
export const addBot = mutation({
  args: { sessionId: v.string(), roomId: v.id("rooms") },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new ConvexError("ROOM_NOT_FOUND");
    if (room.hostSessionId !== args.sessionId) throw new ConvexError("NOT_HOST");
    if (room.status !== "waiting") throw new ConvexError("GAME_ALREADY_STARTED");
    await enforceRateLimit(ctx, "addBot", room._id);

    const players = await ctx.db
      .query("players")
      .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
      .take(11);
    if (players.length >= room.settings.maxPlayers) throw new ConvexError("ROOM_FULL");

    const takenNames = new Set(players.map((p) => p.nickname));
    const nickname = BOT_NAMES.find((n) => !takenNames.has(n)) ?? `Bot ${players.length + 1}`;
    const takenAvatars = new Set(players.map((p) => p.avatarId));
    const free = [1, 2, 3, 4, 5, 6, 7, 8].filter((a) => !takenAvatars.has(a));
    const pool = free.length > 0 ? free : [1, 2, 3, 4, 5, 6, 7, 8];
    const avatarId = pool[Math.floor(Math.random() * pool.length)];

    await ctx.db.insert("players", {
      roomId: room._id,
      // Never shown to clients; nobody can act as a bot.
      sessionId: newBotSessionId(),
      nickname,
      avatarId,
      isHost: false,
      isBot: true,
      lastHeartbeat: BOT_HEARTBEAT,
    });
    return null;
  },
});
