import { describe, expect, it } from "vitest";
import {
  chooseBotMove,
  frontierDistance,
  suspicion,
  type BotView,
  type PublicMove,
} from "./botLogic";
import { buildBoard, validatePlacement } from "./gameLogic";

const fixed = () => 0.99; // never takes optional gambles

function view(over: Partial<BotView>): BotView {
  return {
    role: "miner",
    myId: "me",
    myBroken: [],
    hand: [],
    placements: [{ subtype: "start", x: 0, y: 0, flipped: false }],
    goalSubtypes: ["goal_stone", "goal_gold", "goal_stone"],
    knownGoals: {},
    others: [{ id: "a", broken: [] }],
    random: fixed,
    ...over,
  };
}

describe("chooseBotMove", () => {
  it("returns null with an empty hand", () => {
    expect(chooseBotMove(view({}))).toBeNull();
  });

  it("repairs its own broken tool first", () => {
    const move = chooseBotMove(
      view({
        myBroken: ["pickaxe"],
        hand: [
          { id: "t", subtype: "path_cross" },
          { id: "r", subtype: "repair_pickaxe_lantern" },
        ],
      }),
    );
    expect(move).toEqual({ kind: "repair", cardId: "r", targetPlayerId: "me", tool: "pickaxe" });
  });

  it("as a miner digs a legal tunnel towards the goals", () => {
    const v = view({ hand: [{ id: "t", subtype: "path_horizontal" }] });
    const move = chooseBotMove(v);
    expect(move?.kind).toBe("place");
    if (move?.kind !== "place") return;
    const board = buildBoard(v.placements, v.goalSubtypes);
    expect(validatePlacement(board, "path_horizontal", move.flipped, move.x, move.y)).toBeNull();
    expect(move.x).toBe(1);
  });

  it("as a miner never lays dead ends; it discards them instead", () => {
    const move = chooseBotMove(view({ hand: [{ id: "d", subtype: "dead_horizontal" }] }));
    expect(move).toEqual({ kind: "pass", cardId: "d" });
  });

  it("as a saboteur blows up the tunnel nearest the gold", () => {
    const placements = [
      { subtype: "start", x: 0, y: 0, flipped: false },
      ...[1, 2, 3, 4, 5, 6].map((x) => ({ subtype: "path_horizontal", x, y: 0, flipped: false })),
    ];
    const move = chooseBotMove(
      view({ role: "saboteur", placements, hand: [{ id: "r", subtype: "rockfall" }] }),
    );
    expect(move).toEqual({ kind: "rockfall", cardId: "r", x: 6, y: 0 });
  });

  it("uses a map on an unknown goal when it can't dig better", () => {
    const move = chooseBotMove(
      view({ knownGoals: { 0: "stone" }, hand: [{ id: "m", subtype: "map" }] }),
    );
    expect(move?.kind).toBe("map");
    if (move?.kind === "map") expect([1, 2]).toContain(move.goalIndex);
  });
});

describe("frontier and suspicion", () => {
  const line = (n: number, subtype = "path_horizontal") => [
    { subtype: "start", x: 0, y: 0, flipped: false },
    ...Array.from({ length: n }, (_, i) => ({ subtype, x: i + 1, y: 0, flipped: false })),
  ];

  it("measures the distance from the open tunnel end to the goals", () => {
    const goals = ["goal_stone", "goal_gold", "goal_stone"];
    expect(frontierDistance(line(0), goals, [1])).toBe(7);
    expect(frontierDistance(line(6), goals, [1])).toBe(1);
    expect(frontierDistance(line(7), goals, [1])).toBe(-1);
  });

  it("as a saboteur blocks the open end with a dead end", () => {
    const move = chooseBotMove(
      view({ role: "saboteur", placements: line(4), hand: [{ id: "d", subtype: "dead_left" }] }),
    );
    expect(move).toEqual({ kind: "place", cardId: "d", x: 5, y: 0, flipped: false });
  });

  it("as a miner clears a dead end out of the way", () => {
    const placements = [...line(3), { subtype: "dead_horizontal", x: 4, y: 0, flipped: false }];
    const move = chooseBotMove(view({ placements, hand: [{ id: "r", subtype: "rockfall" }] }));
    expect(move).toEqual({ kind: "rockfall", cardId: "r", x: 4, y: 0 });
  });

  it("as a miner breaks the tools of whoever laid dead ends", () => {
    const history: PublicMove[] = [
      { actorId: "a", kind: "dig" },
      { actorId: "b", kind: "deadEnd" },
    ];
    expect(suspicion(history).get("b")).toBe(2);
    const move = chooseBotMove(
      view({
        others: [
          { id: "a", broken: [] },
          { id: "b", broken: [] },
        ],
        history,
        hand: [{ id: "x", subtype: "broken_cart" }],
      }),
    );
    expect(move).toEqual({ kind: "broken", cardId: "x", targetPlayerId: "b" });
  });

  it("as a miner mends an honest player rather than throwing the card away", () => {
    const move = chooseBotMove(
      view({
        others: [{ id: "a", broken: ["lantern"] }],
        history: [{ actorId: "a", kind: "dig" }],
        hand: [{ id: "f", subtype: "repair_lantern" }],
      }),
    );
    expect(move).toEqual({ kind: "repair", cardId: "f", targetPlayerId: "a", tool: "lantern" });
  });
});
