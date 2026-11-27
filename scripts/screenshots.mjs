// Captures the README screenshots from a real game: one player in a real
// browser (the one photographed) and three of the server's own bots.
//
// Nothing is clicked on the 3D board. The browser player's moves are picked by
// the same `convex/botLogic.ts` the server bots use and sent over the Convex
// HTTP client with that player's session id, so the server accepts them like
// any click and the browser simply shows the game as it unfolds.
//
// Prerequisites: `npx convex dev` and `vp dev` both running.
// Usage: npm run shots             (APP_URL=http://localhost:5174 to change)

import { mkdir } from "node:fs/promises";
import { registerHooks } from "node:module";
import path from "node:path";
import { chromium } from "playwright";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

// The convex/ sources import each other without file extensions, which Node's
// TypeScript support doesn't resolve on its own.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !path.extname(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
const { chooseBotMove } = await import("../convex/botLogic.ts");

const APP_URL = process.env.APP_URL ?? "http://localhost:5173";
const SHOT_DIR = "docs/screenshots";
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const PLAYER = "Kuba";
const BOTS = 3;

// Tunnel cards on the board before the board shot, so it shows a real game.
const BOARD_SHOT_AFTER = 8;
// Time for the 3D scenes to load and the camera and animations to settle.
const SCENE_SETTLE_MS = 5_000;
const POLL_MS = 400;
const ROUND_TIMEOUT_MS = 10 * 60_000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

process.loadEnvFile(".env.local");
const convexUrl = process.env.VITE_CONVEX_URL;
if (!convexUrl) throw new Error("VITE_CONVEX_URL missing - run `npx convex dev` first");
const client = new ConvexHttpClient(convexUrl);

async function shot(page, name) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
  console.log(`  saved ${SHOT_DIR}/${name}.png`);
}

// What the photographed player can see, in the shape the bot logic expects.
function viewFor(state, hand, role) {
  const knownGoals = {};
  for (const g of state.goals)
    if (g.revealed) knownGoals[g.index] = g.subtype === "goal_gold" ? "gold" : "stone";
  for (const p of role.peekedGoals)
    knownGoals[p.index] = p.subtype === "goal_gold" ? "gold" : "stone";
  const me = state.players.find((p) => p._id === role.myPlayerId);
  return {
    role: role.role,
    myId: role.myPlayerId,
    myBroken: me?.brokenTools ?? [],
    hand: hand.hand.map((c) => ({ id: c._id, subtype: c.subtype })),
    placements: state.board,
    // Hidden goal faces don't matter here: every goal is open on all sides.
    goalSubtypes: state.goals.map(() => "goal_stone"),
    knownGoals,
    others: state.players
      .filter((p) => p._id !== role.myPlayerId)
      .map((p) => ({ id: p._id, broken: p.brokenTools })),
    random: Math.random,
  };
}

await mkdir(SHOT_DIR, { recursive: true });
const browser = await chromium.launch();
// A fresh profile has no locale cookie, so the UI comes up in English.
const context = await browser.newContext({ viewport: DESKTOP, locale: "en-US" });
const page = await context.newPage();

let code;
let sessionId;
try {
  console.log("Home");
  await page.goto(APP_URL);
  await page.locator('input[maxlength="20"]').fill(PLAYER);
  await sleep(SCENE_SETTLE_MS);
  // The how-to tips rotate every few seconds; pick the first one so the shot
  // never lands mid-transition.
  await page.getByRole("button", { name: "Go to tip 1" }).click();
  await page.getByText("Draw your role").waitFor();
  await sleep(800);
  await shot(page, "home");

  console.log("Lobby");
  await page.getByRole("button", { name: "Open the mine" }).click();
  await page.waitForURL(/\/lobby\//);
  code = page.url().split("/").pop();
  sessionId = await page.evaluate(() => localStorage.getItem("saboteur_session_id"));
  const room = await client.query(api.rooms.get, { code });
  for (let i = 0; i < BOTS; i++) {
    await client.mutation(api.rooms.addBot, { sessionId, roomId: room._id });
  }
  await sleep(SCENE_SETTLE_MS);
  await shot(page, "lobby");

  console.log("Game");
  await client.mutation(api.games.startGame, { sessionId, code });
  await page.waitForURL(/\/game\//);
  await sleep(SCENE_SETTLE_MS);

  let boardShot = false;
  const deadline = Date.now() + ROUND_TIMEOUT_MS;
  while (Date.now() < deadline) {
    // Hand first: once it says it's our turn, the board read after it is current.
    const hand = await client.query(api.games.getMyHand, { code, sessionId });
    const state = await client.query(api.games.getGameState, { code });
    if (state?.status === "round_end") break;
    if (!state || !hand?.isMyTurn) {
      await sleep(POLL_MS);
      continue;
    }
    const role = await client.query(api.games.getMyRole, { code, sessionId });
    const move = chooseBotMove(viewFor(state, hand, role));
    if (!move) {
      await sleep(POLL_MS);
      continue;
    }

    if (!boardShot && move.kind === "place" && state.board.length > BOARD_SHOT_AFTER) {
      // Pick the card up in the UI (keys 1-9) so the shot shows where it fits.
      const index = hand.hand.findIndex((c) => c._id === move.cardId);
      await page.keyboard.press(String(index + 1));
      await sleep(1_500);
      await shot(page, "board");
      await page.setViewportSize(PHONE);
      await sleep(2_500);
      await shot(page, "mobile");
      await page.setViewportSize(DESKTOP);
      await sleep(1_500);
      await page.keyboard.press("Escape");
      boardShot = true;
    }
    try {
      await client.mutation(api.games.playCard, { sessionId, code, move });
    } catch (err) {
      // The board changed under us; look again on the next poll.
      console.log(`  move refused (${err.data ?? err.message}), retrying`);
    }
    await sleep(POLL_MS);
  }

  console.log("Round end");
  await sleep(2_500);
  await shot(page, "round-end");
} finally {
  // Leaving hands the seat to a bot; with no person left the room is deleted.
  if (code && sessionId) {
    const room = await client.query(api.rooms.get, { code }).catch(() => null);
    if (room) await client.mutation(api.rooms.leave, { sessionId, roomId: room._id });
  }
  await browser.close();
}
