import { useTranslation } from "../../lib/locale.js";
import { PixelIcon } from "../ui/PixelIcon.js";
import { Overlay } from "./Overlay.js";
import { RolesReveal } from "./RolesReveal.js";
import { useGameLabels } from "./labels.js";
import type { PublicPlayer, RoundResult } from "./types.js";

type Props = {
  roundResult: RoundResult;
  players: PublicPlayer[];
  isHost: boolean;
  onContinue: () => void;
};

// Shown between rounds: who won and why, every player's role, and (for the host)
// a button to skip the delay into the next round.
export function RoundEndOverlay({ roundResult, players, isHost, onContinue }: Props) {
  const m = useTranslation();
  const { teamLabel } = useGameLabels();
  const miners = roundResult.winningTeam === "miners";
  const title = m.game_round_won({ team: teamLabel(roundResult.winningTeam) });

  return (
    <Overlay label={title}>
      <PixelIcon name={miners ? "nugget" : "rock"} size={64} className="text-[#9a9286]" />
      <h2
        className="m-0 text-[40px] font-normal leading-none"
        style={{ color: miners ? "#f2b51f" : "#ff8f7d" }}
      >
        {title}
      </h2>
      <p className="m-0 text-[24px] text-[#e6cfa6]">
        {roundResult.reason === "gold_reached" ? m.game_reason_gold() : m.game_reason_blocked()}
      </p>
      <RolesReveal players={players} />
      {isHost ? (
        <button
          type="button"
          onClick={onContinue}
          className="mine-btn mine-btn-gold mt-1 min-w-56 text-[28px]"
        >
          {m.game_continue()}
        </button>
      ) : (
        <p className="m-0 text-[20px] text-[#c9ad85]">{m.game_next_round_soon()}</p>
      )}
    </Overlay>
  );
}
