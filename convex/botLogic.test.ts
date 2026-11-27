import { describe, expect, it } from "vitest";
import { chooseBotMove, type BotView } from "./botLogic";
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
