// Picks the board renderer: the 3D board when WebGL works, otherwise (or while
// the 3D chunk is still loading, or if it crashes) the original 2D board.

import { lazy, Suspense } from "react";
import { supportsWebGL } from "../../lib/webgl.js";
import { FallbackOnError } from "../FallbackOnError.js";
import { GameBoard } from "../game/GameBoard.js";
import type { GameBoard3DProps } from "./GameBoard3D.js";

const GameBoard3D = lazy(() => import("./GameBoard3D.js"));

export function Board(props: GameBoard3DProps & { prefer2D?: boolean }) {
  const board2D = (
    <GameBoard
      placements={props.placements}
      goals={props.goals}
      peekedMap={props.peekedMap}
      mode={props.mode}
      placeable={props.placeable}
      onPlace={props.onPlace}
      onRockfall={props.onRockfall}
      onMapPeek={props.onMapPeek}
    />
  );
  if (props.prefer2D || !supportsWebGL()) return board2D;
  return (
    <FallbackOnError fallback={board2D} label="3D board">
      <Suspense fallback={board2D}>
        <GameBoard3D {...props} />
      </Suspense>
    </FallbackOnError>
  );
}
