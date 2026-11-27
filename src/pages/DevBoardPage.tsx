// Dev-only sandbox: the 3D board with a fixed mid-game position, no backend.
// Handy for looking at Blockbench model changes without playing a game.
// Mounted at /dev/board in `vp dev` only.

import { lazy, Suspense, useState } from "react";
import { BOARD_BOUNDS, cellKey } from "../lib/board.js";
import { buildBoard, validatePlacement } from "../../convex/gameLogic.js";
import type { BoardPlacement, GoalState } from "../components/game/types.js";

const GameBoard3D = lazy(() => import("../components/board3d/GameBoard3D.js"));

const tile = (x: number, y: number, subtype: string, flipped = false) =>
  ({ x, y, subtype, flipped }) as BoardPlacement;

const PLACEMENTS: BoardPlacement[] = [
  tile(0, 0, "start"),
  tile(1, 0, "path_horizontal"),
  tile(2, 0, "path_cross"),
  tile(3, 0, "path_tee_trl"),
  tile(3, -1, "path_vertical"),
  tile(3, -2, "path_elbow_br"),
  tile(4, -2, "path_horizontal"),
  tile(5, -2, "dead_horizontal"),
  tile(2, 1, "path_vertical"),
  tile(2, 2, "path_elbow_tr"),
  tile(3, 2, "path_horizontal"),
  tile(4, 2, "path_tee_rbl"),
  tile(4, 3, "dead_top"),
  tile(5, 2, "path_horizontal"),
  tile(4, 0, "path_horizontal"),
  tile(5, 0, "path_elbow_tl"),
];

const HELD = "path_cross";

const GOALS = [
  { index: 0, x: 8, y: -2, revealed: false, subtype: null },
  { index: 1, x: 8, y: 0, revealed: false, subtype: null },
  { index: 2, x: 8, y: 2, revealed: true, subtype: "goal_stone" },
] as unknown as GoalState[];

export default function DevBoardPage() {
  const [flipped, setFlipped] = useState(false);
  // Only cells the held card really fits, using the server's own rules.
  const board = buildBoard(
    PLACEMENTS.map((p) => ({ subtype: p.subtype, x: p.x, y: p.y, flipped: p.flipped })),
    GOALS.map((g) => g.subtype ?? "goal_stone"),
  );
  const placeable = new Set<string>();
  for (let x = BOARD_BOUNDS.minX; x <= BOARD_BOUNDS.maxX; x++)
    for (let y = BOARD_BOUNDS.minY; y <= BOARD_BOUNDS.maxY; y++)
      if (validatePlacement(board, HELD, flipped, x, y) === null) placeable.add(cellKey(x, y));
  return (
    <div className="fixed inset-0 z-50 bg-[#140a02]" onDoubleClick={() => setFlipped((f) => !f)}>
      <Suspense fallback={null}>
        <GameBoard3D
          placements={PLACEMENTS}
          goals={GOALS}
          peekedMap={{ 0: "goal_gold" }}
          mode="place"
          placeable={placeable}
          ghost={{ subtype: HELD, flipped }}
          previewCell="6,2"
          onPlace={() => {}}
          onRockfall={() => {}}
          onMapPeek={() => {}}
        />
      </Suspense>
    </div>
  );
}
