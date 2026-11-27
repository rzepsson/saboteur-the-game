// Cells where a tunnel card can legally go, computed with the server's own rules
// (convex/gameLogic is pure and shared), so the board only lights up real moves.

import { buildBoard, validatePlacement } from "../../convex/gameLogic.js";
import { BOARD_BOUNDS, cellKey } from "./board.js";

type Placement = { x: number; y: number; subtype: string; flipped: boolean };
type Goal = { subtype: string | null };

export function validCells(
  placements: Placement[],
  goals: Goal[],
  subtype: string,
  flipped: boolean,
): Set<string> {
  const board = buildBoard(
    placements.map((p) => ({ subtype: p.subtype, x: p.x, y: p.y, flipped: p.flipped })),
    // Face-down or not, every goal has the same edges.
    goals.map((g) => g.subtype ?? "goal_stone"),
  );
  const cells = new Set<string>();
  for (let x = BOARD_BOUNDS.minX; x <= BOARD_BOUNDS.maxX; x++)
    for (let y = BOARD_BOUNDS.minY; y <= BOARD_BOUNDS.maxY; y++)
      if (validatePlacement(board, subtype, flipped, x, y) === null) cells.add(cellKey(x, y));
  return cells;
}
