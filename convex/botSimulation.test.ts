// Plays whole rounds with nothing but bots, using the same card data, placement
// rules and bot logic as the server. Used by the tests to keep the bots
// balanced: miners should find the gold about as often as at a real table.

import { describe, expect, it } from "vitest";
import { chooseBotMove, type BotMove, type PublicMove } from "./botLogic";
import {
  ACTION_CARDS,
  actionDef,
  dealRoles,
  GOAL_GOLD,
  GOAL_STONE,
  handSize,
  isBrokenTool,
  isRepairTool,
  PATH_CARDS,
  pathDef,
} from "./gameData";
import { buildBoard, GOAL_POSITIONS, reachedGoalIndexes, validatePlacement } from "./gameLogic";

type Card = { id: string; subtype: string };
type Placement = { subtype: string; x: number; y: number; flipped: boolean };
type Seat = {
  id: string;
  role: "miner" | "saboteur";
  hand: Card[];
  broken: string[];
  peeks: Set<number>;
};

// Small seeded generator so a run can be repeated exactly.
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function simulateRound(
  players: number,
  random: () => number,
): { winner: "miners" | "saboteurs"; turns: number; placed: number } {
  const roles = dealRoles(players, random);
  let next = 0;
  const cards: Card[] = [];
  for (const def of [...PATH_CARDS, ...ACTION_CARDS])
    for (let i = 0; i < def.count; i++) cards.push({ id: `c${next++}`, subtype: def.subtype });
  const deck = shuffle(cards, random);

  const seats: Seat[] = roles.map((role, i) => ({
    id: `p${i}`,
    role,
    hand: deck.splice(-handSize(players)),
    broken: [],
    peeks: new Set(),
  }));
  const goals = shuffle([GOAL_GOLD, GOAL_STONE, GOAL_STONE], random);
  const revealed = new Set<number>();
  const placements: Placement[] = [{ subtype: "start", x: 0, y: 0, flipped: false }];
  const history: PublicMove[] = [];

  let current = Math.floor(random() * players);
  for (let turn = 0; turn < 500; turn++) {
    if (seats.every((s) => s.hand.length === 0)) {
      return { winner: "saboteurs", turns: turn, placed: placements.length - 1 };
    }
    const seat = seats[current];
    current = (current + 1) % players;
    if (seat.hand.length === 0) continue;

    const knownGoals: Record<number, "gold" | "stone"> = {};
    goals.forEach((g, i) => {
      if (revealed.has(i) || seat.peeks.has(i)) knownGoals[i] = g === GOAL_GOLD ? "gold" : "stone";
    });
    const move = chooseBotMove({
      role: seat.role,
      myId: seat.id,
      myBroken: seat.broken,
      hand: seat.hand,
      placements,
      goalSubtypes: goals,
      knownGoals,
      others: seats.filter((s) => s !== seat).map((s) => ({ id: s.id, broken: s.broken })),
      history,
      random,
    });
    if (!move) continue;

    const card = seat.hand.find((c) => c.id === move.cardId)!;
    const removed = apply(seat, move, card, seats, placements, goals);
    if (removed === false) throw new Error(`Bot chose an illegal move: ${JSON.stringify(move)}`);
    history.push(publicMove(seat.id, move, card.subtype, removed));
    seat.hand = seat.hand.filter((c) => c !== card);
    const drawn = deck.pop();
    if (drawn) seat.hand.push(drawn);

    if (move.kind === "place") {
      for (const gi of reachedGoalIndexes(buildBoard(placements, goals))) {
        revealed.add(gi);
        if (goals[gi] === GOAL_GOLD) {
          return { winner: "miners", turns: turn + 1, placed: placements.length - 1 };
        }
      }
    }
  }
  throw new Error("Round did not end");
}

function apply(
  seat: Seat,
  move: BotMove,
  card: Card,
  seats: Seat[],
  placements: Placement[],
  goals: string[],
): boolean | string {
  switch (move.kind) {
    case "place": {
      if (seat.broken.length > 0) return false;
      const err = validatePlacement(
        buildBoard(placements, goals),
        card.subtype,
        move.flipped,
        move.x,
        move.y,
      );
      if (err) return false;
      placements.push({ subtype: card.subtype, x: move.x, y: move.y, flipped: move.flipped });
      return true;
    }
    case "broken": {
      const target = seats.find((s) => s.id === move.targetPlayerId);
      const tool = actionDef(card.subtype)?.tools?.[0];
      if (!isBrokenTool(card.subtype) || !target || !tool || target.broken.includes(tool))
        return false;
      target.broken.push(tool);
      return true;
    }
    case "repair": {
      const target = seats.find((s) => s.id === move.targetPlayerId);
      const tools = actionDef(card.subtype)?.tools ?? [];
      if (!isRepairTool(card.subtype) || !target || !tools.includes(move.tool)) return false;
      if (!target.broken.includes(move.tool)) return false;
      target.broken = target.broken.filter((t) => t !== move.tool);
      return true;
    }
    case "rockfall": {
      const idx = placements.findIndex((p) => p.x === move.x && p.y === move.y);
      if (card.subtype !== "rockfall" || idx <= 0) return false;
      const [removed] = placements.splice(idx, 1);
      return removed.subtype;
    }
    case "map":
      if (card.subtype !== "map" || move.goalIndex < 0 || move.goalIndex >= GOAL_POSITIONS.length)
        return false;
      seat.peeks.add(move.goalIndex);
      return true;
    case "pass":
      return true;
  }
}

const isDeadEnd = (subtype: string) => !(pathDef(subtype)?.connected ?? true);

// What everyone at the table saw, as the server logs it.
function publicMove(
  actorId: string,
  move: BotMove,
  subtype: string,
  removed: boolean | string,
): PublicMove {
  switch (move.kind) {
    case "place":
      return { actorId, kind: isDeadEnd(subtype) ? "deadEnd" : "dig" };
    case "rockfall":
      return { actorId, kind: "rockfall", removedDeadEnd: isDeadEnd(String(removed)) };
    case "broken":
      return { actorId, kind: "broke", targetId: move.targetPlayerId };
    case "repair":
      return { actorId, kind: "repaired", targetId: move.targetPlayerId };
    default:
      return { actorId, kind: move.kind };
  }
}

const ROUNDS = 200;

function minerWinRate(players: number, seed: number) {
  const random = seededRandom(seed);
  let wins = 0;
  for (let i = 0; i < ROUNDS; i++) if (simulateRound(players, random).winner === "miners") wins++;
  return wins / ROUNDS;
}

describe("all-bot rounds", () => {
  for (const players of [3, 4, 5, 6, 8, 10]) {
    it(`${players} players: only legal moves, and miners win a fair share`, () => {
      const rate = minerWinRate(players, 1000 + players);
      // At a real table the miners win a bit more often than not. Before the
      // frontier-distance bots they won under 10% of all-bot rounds.
      expect(rate).toBeGreaterThan(0.3);
      expect(rate).toBeLessThan(0.92);
    }, 60_000);
  }
});
