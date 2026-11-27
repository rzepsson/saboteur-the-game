// The left half of the lobby: the 3D campfire scene, or a flat row of
// portraits where WebGL is unavailable (and while the 3D chunk loads).

import { lazy, Suspense } from "react";
import { getAvatarUrl } from "../../lib/avatar.js";
import { supportsWebGL } from "../../lib/webgl.js";
import type { LobbySceneProps } from "../board3d/LobbyScene3D.js";
import { FallbackOnError } from "../FallbackOnError.js";

const LobbyScene3D = lazy(() => import("../board3d/LobbyScene3D.js"));

function FlatLineup({ players, myPlayerId, labels }: LobbySceneProps) {
  return (
    <div className="flex h-full flex-wrap content-center justify-center gap-4 p-6">
      {players.map((p) => (
        <div key={p._id} className="flex flex-col items-center gap-1.5">
          <img
            src={getAvatarUrl(p.avatarId)}
            alt=""
            className="h-20 w-20 rounded-[4px] border-2 border-[#0b0602] bg-[#2a180a]"
            style={{ boxShadow: p._id === myPlayerId ? "0 0 0 3px #f2b51f" : "0 0 0 2px #4a2c12" }}
          />
          <span className="text-[20px] leading-none">
            {p.nickname}
            {p.isHost && <span className="ml-1.5 text-[16px] text-[#f2b51f]">{labels.host}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

export function LobbyStage(props: LobbySceneProps) {
  const flat = <FlatLineup {...props} />;
  if (!supportsWebGL()) return flat;
  return (
    <FallbackOnError fallback={flat} label="Lobby scene">
      <Suspense fallback={flat}>
        <LobbyScene3D {...props} />
      </Suspense>
    </FallbackOnError>
  );
}
