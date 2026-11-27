// How a bot picks its move. Pure: no Convex APIs, so it is unit-tested and the
// mutation only has to gather the bot's view of the game and apply the result.
//
// Miners dig towards the gold (or the goals they haven't ruled out), mend
// their tools and use maps. Saboteurs drop dead ends near the goals, blow up
// the tunnel closest to the gold and break other dwarves' tools. Every move a
// bot returns has already passed the same rules the server enforces.

import { actionDef, isBrokenTool, isPathCard, isRepairTool, pathDef } from "./gameData";
import { BOARD_BOUNDS, buildBoard, GOAL_POSITIONS, validatePlacement } from "./gameLogic";

export type BotMove =
  | { kind: "place"; cardId: string; x: number; y: number; flipped: boolean }
  | { kind: "broken"; cardId: string; targetPlayerId: string }
  | { kind: "repair"; cardId: string; targetPlayerId: string; tool: string }
  | { kind: "rockfall"; cardId: string; x: number; y: number }
  | { kind: "map"; cardId: string; goalIndex: number }
  | { kind: "pass"; cardId: string };

export type BotView = {
  role: "miner" | "saboteur" | null;
  myId: string;
  myBroken: string[];
  hand: { id: string; subtype: string }[];
  // Start card + every placed path card.
  placements: { subtype: string; x: number; y: number; flipped: boolean }[];
  // Goal cards in GOAL_POSITIONS order (their faces only matter for edges).
  goalSubtypes: string[];
  // What this bot knows about each goal: from its own map peeks or reveals.
  knownGoals: Record<number, "gold" | "stone">;
  others: { id: string; broken: string[] }[];
  random: () => number;
};

const manhattan = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Goals still worth digging to: the gold if known, else any not known as stone.
function targetGoals(view: BotView) {
  const gold = Object.entries(view.knownGoals).find(([, v]) => v === "gold");
  if (gold) return [GOAL_POSITIONS[Number(gold[0])]];
  const open = GOAL_POSITIONS.filter((_, i) => view.knownGoals[i] !== "stone");
  return open.length ? open : GOAL_POSITIONS;
}

const distanceToGoals = (view: BotView, cell: { x: number; y: number }) =>
  Math.min(...targetGoals(view).map((g) => manhattan(g, cell)));

function legalPlacements(view: BotView, cards: { id: string; subtype: string }[]) {
  const board = buildBoard(view.placements, view.goalSubtypes);
  const options: { cardId: string; subtype: string; x: number; y: number; flipped: boolean }[] = [];
  for (const card of cards)
    for (const flipped of [false, true])
      for (let x = BOARD_BOUNDS.minX; x <= BOARD_BOUNDS.maxX; x++)
        for (let y = BOARD_BOUNDS.minY; y <= BOARD_BOUNDS.maxY; y++)
          if (validatePlacement(board, card.subtype, flipped, x, y) === null)
            options.push({ cardId: card.id, subtype: card.subtype, x, y, flipped });
  return options;
}

const toolOf = (subtype: string) => actionDef(subtype)?.tools ?? [];

// The card a bot would miss least, for a pass.
function junk(view: BotView, keepForRole: (subtype: string) => number) {
  return [...view.hand].sort((a, b) => keepForRole(a.subtype) - keepForRole(b.subtype))[0];
}

export function chooseBotMove(view: BotView): BotMove | null {
  if (view.hand.length === 0) return null;
  const saboteur = view.role === "saboteur";

  // 1. A broken tool blocks digging: fix it if we can.
  for (const tool of view.myBroken) {
    const fix = view.hand.find((c) => isRepairTool(c.subtype) && toolOf(c.subtype).includes(tool));
    if (fix) return { kind: "repair", cardId: fix.id, targetPlayerId: view.myId, tool };
  }

  // 2. Saboteur: break someone's tool most of the time.
  const breaker = view.hand.find((c) => isBrokenTool(c.subtype));
  if (breaker) {
    const tool = toolOf(breaker.subtype)[0];
    const victims = view.others.filter((o) => !o.broken.includes(tool) && o.broken.length < 3);
    const chance = saboteur ? 0.7 : 0.15;
    if (tool && victims.length && view.random() < chance) {
      const victim = victims[Math.floor(view.random() * victims.length)];
      return { kind: "broken", cardId: breaker.id, targetPlayerId: victim.id };
    }
  }

  // 3. Saboteur: rockfall on the tunnel closest to the gold.
  const rockfall = view.hand.find((c) => c.subtype === "rockfall");
  if (saboteur && rockfall) {
    const tunnels = view.placements.filter((p) => p.subtype !== "start");
    if (tunnels.length >= 3) {
      const target = tunnels.reduce((best, p) =>
        distanceToGoals(view, p) < distanceToGoals(view, best) ? p : best,
      );
      if (distanceToGoals(view, target) <= 4)
        return { kind: "rockfall", cardId: rockfall.id, x: target.x, y: target.y };
    }
  }

  // 4. Miner: look under a goal we know nothing about.
  const map = view.hand.find((c) => c.subtype === "map");
  const unknown = [0, 1, 2].filter((i) => view.knownGoals[i] === undefined);
  const knowsGold = Object.values(view.knownGoals).includes("gold");
  if (!saboteur && map && unknown.length && !knowsGold) {
    return {
      kind: "map",
      cardId: map.id,
      goalIndex: unknown[Math.floor(view.random() * unknown.length)],
    };
  }

  // 5. Dig.
  if (view.myBroken.length === 0) {
    const pathCards = view.hand.filter((c) => isPathCard(c.subtype));
    const wanted = pathCards.filter((c) => (pathDef(c.subtype)?.connected ?? true) !== saboteur);
    const options = legalPlacements(view, wanted).map((o) => ({
      ...o,
      score: distanceToGoals(view, o) + view.random() * 0.5,
    }));
    if (options.length) {
      // Miners get as close as possible; saboteurs block only near the goals.
      const best = options.reduce((a, b) => (b.score < a.score ? b : a));
      if (!saboteur || best.score <= 5) {
        return { kind: "place", cardId: best.cardId, x: best.x, y: best.y, flipped: best.flipped };
      }
    }
  }

  // 6. Nothing useful: throw away the least useful card. A saboteur gets rid
  // of good tunnels so nobody else draws them.
  const keep = (subtype: string) => {
    if (isPathCard(subtype)) {
      const connected = pathDef(subtype)?.connected ?? true;
      return saboteur ? (connected ? 0 : 3) : connected ? 3 : 0;
    }
    if (isRepairTool(subtype)) return 2;
    return 1;
  };
  return { kind: "pass", cardId: junk(view, keep).id };
}
