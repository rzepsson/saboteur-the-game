import { getAvatarUrl } from "../../lib/avatar.js";
import { useTranslation } from "../../lib/locale.js";
import { PixelIcon } from "../ui/PixelIcon.js";
import { Overlay } from "./Overlay.js";
import { useGameLabels } from "./labels.js";
import type { PublicPlayer } from "./types.js";

type Props = {
  players: PublicPlayer[];
  isHost: boolean;
  onReturn: () => void;
};

// Final game-over screen: winner(s) by gold, full standings, and (host only) a
// button back to the lobby.
export function FinishedOverlay({ players, isHost, onReturn }: Props) {
  const m = useTranslation();
  const { roleLabel } = useGameLabels();

  const sorted = [...players].sort((a, b) => (b.totalGold ?? 0) - (a.totalGold ?? 0));
  const topGold = sorted[0]?.totalGold ?? 0;
  const winners = sorted.filter((p) => (p.totalGold ?? 0) === topGold);

  return (
    <Overlay label={m.game_finished_title()}>
      <h2 className="m-0 text-[48px] font-normal leading-none text-[#f2b51f]">
        {m.game_finished_title()}
      </h2>
      <p className="m-0 text-[24px] text-[#e6cfa6]">
        {winners.length === 1
          ? m.game_winner({ name: winners[0].nickname, gold: topGold })
          : m.game_tie({ gold: topGold })}
      </p>
      <h3 className="mine-label m-0 mt-1 font-normal">{m.game_standings()}</h3>
      <ol className="m-0 flex w-full list-none flex-col gap-2 p-0">
        {sorted.map((p, i) => {
          const winner = (p.totalGold ?? 0) === topGold;
          return (
            <li
              key={p._id}
              className="flex items-center gap-3 rounded-[4px] border-2 border-[#0b0602] px-2 py-1.5"
              style={{
                background: winner ? "#3b2a0e" : "#2a180a",
                boxShadow: `inset 0 0 0 2px ${winner ? "#f2b51f" : "#4a2c12"}`,
              }}
            >
              <span className="w-7 text-right text-[24px] text-[#c9ad85]">{i + 1}.</span>
              <img
                src={getAvatarUrl(p.avatarId)}
                alt=""
                className="h-10 w-10 rounded-[2px] bg-[#3a230f]"
              />
              <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                <span className="truncate text-[20px] leading-none">{p.nickname}</span>
                <span
                  className="text-[16px] leading-none"
                  style={{ color: p.role === "saboteur" ? "#ff8f7d" : "#c9ad85" }}
                >
                  {roleLabel(p.role)}
                </span>
              </span>
              <span className="flex items-center gap-1.5 text-[24px] text-[#f2b51f]">
                <PixelIcon name="nugget" size={20} />
                {m.game_gold_amount({ gold: p.totalGold ?? 0 })}
              </span>
            </li>
          );
        })}
      </ol>
      {isHost && (
        <button
          type="button"
          onClick={onReturn}
          className="mine-btn mine-btn-gold mt-1 min-w-56 text-[28px]"
        >
          {m.game_return_lobby()}
        </button>
      )}
    </Overlay>
  );
}
