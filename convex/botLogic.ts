// How a bot picks its move. Pure: no Convex APIs, so it is unit-tested and the
// mutation only has to gather the bot's view of the game and apply the result.
//
// Progress is measured as the "frontier distance": how far the nearest open end
// of the tunnel network is from the goals still worth reaching. Miners play
// whatever shortens it, clear dead ends out of its way, use maps, mend tools
// and break the tools of players whose moves look suspicious. Saboteurs play
// whatever lengthens it: dead ends on the open ends, a rockfall when the
// tunnel gets close, broken tools for whoever digs. Every move a bot returns
// has already passed the same rules the server enforces.

import { actionDef, isBrokenTool, isPathCard, isRepairTool, pathDef } from "./gameData";
import {
  buildBoard,
  cellKey,
  computeReachability,
  GOAL_POSITIONS,
  inBounds,
  validatePlacement,
} from "./gameLogic";

export type BotMove =
  | { kind: "place"; cardId: string; x: number; y: number; flipped: boolean }
  | { kind: "broken"; cardId: string; targetPlayerId: string }
  | { kind: "repair"; cardId: string; targetPlayerId: string; tool: string }
  | { kind: "rockfall"; cardId: string; x: number; y: number }
  | { kind: "map"; cardId: string; goalIndex: number }
  | { kind: "pass"; cardId: string };

// A move everyone at the table saw, from the game log.
export type PublicMove = {
  actorId: string;
  kind: "dig" | "deadEnd" | "rockfall" | "broke" | "repaired" | "map" | "pass";
  targetId?: string;
  removedDeadEnd?: boolean;
};

type Placement = { subtype: string; x: number; y: number; flipped: boolean };
type Card = { id: string; subtype: string };

export type BotView = {
  role: "miner" | "saboteur" | null;
  myId: string;
  myBroken: string[];
  hand: Card[];
  // Start card + every placed path card.
  placements: Placement[];
  // Goal cards in GOAL_POSITIONS order (their faces only matter for edges).
  goalSubtypes: string[];
  // What this bot knows about each goal: from its own map peeks or reveals.
  knownGoals: Record<number, "gold" | "stone">;
  others: { id: string; broken: string[] }[];
  // This round's public moves, oldest first.
  history?: PublicMove[];
  random: () => number;
};

const DIRS = [
  { dir: "top", dx: 0, dy: -1 },
  { dir: "right", dx: 1, dy: 0 },
  { dir: "bottom", dx: 0, dy: 1 },
  { dir: "left", dx: -1, dy: 0 },
] as const;

const manhattan = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

const isDeadEnd = (subtype: string) => !(pathDef(subtype)?.connected ?? true);
const toolsOf = (subtype: string) => actionDef(subtype)?.tools ?? [];

// Goals still worth reaching: the gold if known, else every goal not known as stone.
function targetGoals(view: BotView): number[] {
  const gold = Object.entries(view.knownGoals).find(([, v]) => v === "gold");
  if (gold) return [Number(gold[0])];
  const open = [0, 1, 2].filter((i) => view.knownGoals[i] !== "stone");
  return open.length ? open : [0, 1, 2];
}

// How far the nearest open tunnel end is from the targets: -1 once a target
// is reached, Infinity when the network has no open end left.
export function frontierDistance(
  placements: Placement[],
  goalSubtypes: string[],
  targets: number[],
): number {
  const board = buildBoard(placements, goalSubtypes);
  const { passable, reachedGoals } = computeReachability(board);
  const cells = targets.map((i) => GOAL_POSITIONS[i]);
  if (cells.some((g) => reachedGoals.has(cellKey(g.x, g.y)))) return -1;

  let best = Infinity;
  for (const key of passable) {
    const cell = board.get(key)!;
    const [x, y] = key.split(",").map(Number);
    for (const { dir, dx, dy } of DIRS) {
      const n = { x: x + dx, y: y + dy };
      if (!cell.edges[dir] || !inBounds(n.x, n.y) || board.has(cellKey(n.x, n.y))) continue;
      for (const g of cells) best = Math.min(best, manhattan(g, n));
    }
  }
  return best;
}

// Every legal placement of these cards. Only cells next to the passable
// network can be legal, so only those are tried.
function legalPlacements(view: BotView, cards: Card[]) {
  const board = buildBoard(view.placements, view.goalSubtypes);
  const { passable } = computeReachability(board);
  const cells = new Map<string, { x: number; y: number }>();
  for (const key of passable) {
    const [x, y] = key.split(",").map(Number);
    for (const { dx, dy } of DIRS) cells.set(cellKey(x + dx, y + dy), { x: x + dx, y: y + dy });
  }

  const options: (Placement & { cardId: string })[] = [];
  for (const card of cards)
    for (const flipped of [false, true])
      for (const { x, y } of cells.values())
        if (validatePlacement(board, card.subtype, flipped, x, y) === null)
          options.push({ cardId: card.id, subtype: card.subtype, x, y, flipped });
  return options;
}

// How suspicious each player's public moves look, replayed in order. Dead
// ends and rockfalls on good tunnels count against a player; digging,
// clearing dead ends and mending trusted players count for them.
export function suspicion(history: PublicMove[] = []): Map<string, number> {
  const score = new Map<string, number>();
  const get = (id?: string) => (id ? (score.get(id) ?? 0) : 0);
  const add = (id: string, delta: number) => score.set(id, get(id) + delta);
  for (const m of history) {
    switch (m.kind) {
      case "deadEnd":
        add(m.actorId, 2);
        break;
      case "dig":
        add(m.actorId, -0.5);
        break;
      case "rockfall":
        add(m.actorId, m.removedDeadEnd ? -1 : 2);
        break;
      case "broke":
        add(m.actorId, get(m.targetId) >= 2 ? -1 : 1.5);
        break;
      case "repaired":
        if (m.targetId !== m.actorId) add(m.actorId, get(m.targetId) >= 2 ? 1.5 : -1);
        break;
    }
  }
  return score;
}

type Ctx = {
  view: BotView;
  targets: number[];
  distance: number;
  suspicion: Map<string, number>;
};

const sus = (c: Ctx, id: string) => c.suspicion.get(id) ?? 0;
const nearest = (c: Ctx, p: { x: number; y: number }) =>
  Math.min(...c.targets.map((i) => manhattan(GOAL_POSITIONS[i], p)));

// Each placement scored by the frontier distance it leaves behind.
function scoredPlacements(c: Ctx, cards: Card[]) {
  return legalPlacements(c.view, cards).map((o) => ({
    ...o,
    after: frontierDistance([...c.view.placements, o], c.view.goalSubtypes, c.targets),
    near: nearest(c, o),
    tie: c.view.random(),
  }));
}

function removalOptions(c: Ctx, keep: (p: Placement) => boolean) {
  return c.view.placements
    .filter((p) => p.subtype !== "start" && keep(p))
    .map((p) => ({
      ...p,
      after: frontierDistance(
        c.view.placements.filter((q) => q !== p),
        c.view.goalSubtypes,
        c.targets,
      ),
    }));
}

function pickBy<T>(items: T[], better: (a: T, b: T) => boolean): T | undefined {
  return items.reduce<T | undefined>(
    (best, x) => (best === undefined || better(x, best) ? x : best),
    undefined,
  );
}

function useMap(c: Ctx, card: Card | undefined): BotMove | null {
  const unknown = [0, 1, 2].filter((i) => c.view.knownGoals[i] === undefined);
  const knowsGold = Object.values(c.view.knownGoals).includes("gold");
  if (!card || !unknown.length || knowsGold) return null;
  const goalIndex = unknown[Math.floor(c.view.random() * unknown.length)];
  return { kind: "map", cardId: card.id, goalIndex };
}

function minerMove(c: Ctx): BotMove {
  const { view } = c;
  const canDig = view.myBroken.length === 0;

  // Dig towards the targets.
  const digs = canDig
    ? scoredPlacements(
        c,
        view.hand.filter((card) => isPathCard(card.subtype) && !isDeadEnd(card.subtype)),
      )
    : [];
  const bestDig = pickBy(
    digs,
    (a, b) =>
      a.after < b.after ||
      (a.after === b.after && (a.near < b.near || (a.near === b.near && a.tie < b.tie))),
  );
  if (bestDig && bestDig.after < c.distance) return place(bestDig);

  // Clear a dead end that is in the way.
  const rockfall = view.hand.find((card) => card.subtype === "rockfall");
  if (rockfall) {
    const clear = pickBy(
      removalOptions(c, (p) => isDeadEnd(p.subtype)).filter((o) => o.after < c.distance),
      (a, b) => a.after < b.after,
    );
    if (clear) return { kind: "rockfall", cardId: rockfall.id, x: clear.x, y: clear.y };
  }

  const map = useMap(
    c,
    view.hand.find((card) => card.subtype === "map"),
  );
  if (map) return map;

  // Mend a player who looks honest.
  for (const card of view.hand.filter((h) => isRepairTool(h.subtype))) {
    const patient = pickBy(
      view.others.filter(
        (o) => sus(c, o.id) < 1 && o.broken.some((t) => toolsOf(card.subtype).includes(t)),
      ),
      (a, b) => sus(c, a.id) < sus(c, b.id),
    );
    if (patient) {
      const tool = patient.broken.find((t) => toolsOf(card.subtype).includes(t))!;
      return { kind: "repair", cardId: card.id, targetPlayerId: patient.id, tool };
    }
  }

  // Slow down the most suspicious player.
  const breaker = breakMove(
    c,
    (o) => sus(c, o.id) >= 2,
    (a, b) => sus(c, a.id) > sus(c, b.id),
  );
  if (breaker) return breaker;

  // A dig that keeps the distance still opens more ways forward, unless there
  // is a dead end to throw away first.
  const deadEnd = view.hand.find((card) => isDeadEnd(card.subtype));
  if (deadEnd) return { kind: "pass", cardId: deadEnd.id };
  if (bestDig && bestDig.after <= c.distance) return place(bestDig);

  return discard(c, (subtype) => {
    if (isPathCard(subtype)) return 3;
    if (isRepairTool(subtype)) return 2;
    if (subtype === "rockfall") return 2;
    return 1;
  });
}

function saboteurMove(c: Ctx): BotMove {
  const { view } = c;
  const canDig = view.myBroken.length === 0;

  // Break the tools of whoever seems to be digging, more eagerly near the goal.
  if (view.random() < (c.distance <= 5 ? 0.9 : 0.6)) {
    const breaker = breakMove(
      c,
      () => true,
      (a, b) => sus(c, a.id) < sus(c, b.id),
    );
    if (breaker) return breaker;
  }

  // Close to a target: cut the tunnel at its tip.
  const rockfall = view.hand.find((card) => card.subtype === "rockfall");
  if (rockfall && c.distance <= 4) {
    const cut = pickBy(
      removalOptions(c, (p) => !isDeadEnd(p.subtype)).filter((o) => o.after > c.distance),
      (a, b) => nearest(c, a) < nearest(c, b),
    );
    if (cut) return { kind: "rockfall", cardId: rockfall.id, x: cut.x, y: cut.y };
  }

  // Block the open end nearest the target with a dead end.
  if (canDig) {
    const blocks = scoredPlacements(
      c,
      view.hand.filter((card) => isDeadEnd(card.subtype)),
    ).filter((o) => o.after > c.distance);
    const block = pickBy(
      blocks,
      (a, b) => a.after > b.after || (a.after === b.after && a.near < b.near),
    );
    if (block) return place(block);
  }

  if (view.random() < 0.5) {
    const map = useMap(
      c,
      view.hand.find((card) => card.subtype === "map"),
    );
    if (map) return map;
  }

  // Now and then dig sideways to look like a miner, without helping.
  if (canDig && view.random() < 0.15) {
    const fake = pickBy(
      scoredPlacements(
        c,
        view.hand.filter((card) => isPathCard(card.subtype) && !isDeadEnd(card.subtype)),
      ).filter((o) => o.after >= c.distance),
      (a, b) => a.tie < b.tie,
    );
    if (fake) return place(fake);
  }

  // Throw away the cards the miners would want most.
  return discard(c, (subtype) => {
    if (isPathCard(subtype)) return isDeadEnd(subtype) ? 3 : 0;
    if (isRepairTool(subtype)) return 1;
    return 2;
  });
}

function breakMove(
  c: Ctx,
  eligible: (o: BotView["others"][number]) => boolean,
  prefer: (a: BotView["others"][number], b: BotView["others"][number]) => boolean,
): BotMove | null {
  for (const card of c.view.hand.filter((h) => isBrokenTool(h.subtype))) {
    const tool = toolsOf(card.subtype)[0];
    if (!tool) continue;
    const victim = pickBy(
      c.view.others.filter((o) => eligible(o) && !o.broken.includes(tool) && o.broken.length < 3),
      prefer,
    );
    if (victim) return { kind: "broken", cardId: card.id, targetPlayerId: victim.id };
  }
  return null;
}

const place = (o: Placement & { cardId: string }): BotMove => ({
  kind: "place",
  cardId: o.cardId,
  x: o.x,
  y: o.y,
  flipped: o.flipped,
});

// Pass with the card worth least (lowest keep score).
function discard(c: Ctx, keep: (subtype: string) => number): BotMove {
  const card = pickBy(c.view.hand, (a, b) => keep(a.subtype) < keep(b.subtype))!;
  return { kind: "pass", cardId: card.id };
}

export function chooseBotMove(view: BotView): BotMove | null {
  if (view.hand.length === 0) return null;
  const targets = targetGoals(view);
  const c: Ctx = {
    view,
    targets,
    distance: frontierDistance(view.placements, view.goalSubtypes, targets),
    suspicion: suspicion(view.history),
  };

  // A broken tool blocks digging: fix it if we can.
  for (const tool of view.myBroken) {
    const fix = view.hand.find((h) => isRepairTool(h.subtype) && toolsOf(h.subtype).includes(tool));
    if (fix) return { kind: "repair", cardId: fix.id, targetPlayerId: view.myId, tool };
  }

  return view.role === "saboteur" ? saboteurMove(c) : minerMove(c);
}
