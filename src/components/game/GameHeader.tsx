// Top of the game screen: round and deck (left), whose turn with a draining
// timer bar (centre), your secret role with a hide toggle (right).

import { useState } from "react";
import { useTranslation } from "../../lib/locale.js";
import { PixelIcon } from "../ui/PixelIcon.js";
import { SoundToggle } from "../SoundToggle.js";
import { useGameLabels } from "./labels.js";
import type { GameState, Role } from "./types.js";

type Props = {
  round: number;
  numberOfRounds: number;
  deckCount: number;
  status: GameState["status"];
  isMyTurn: boolean;
  currentPlayerName: string;
  remaining: number;
  turnSeconds: number;
  myRole: Role;
  compact: boolean;
};

export function GameHeader(props: Props) {
  const m = useTranslation();
  const { roleLabel } = useGameLabels();
  const [roleHidden, setRoleHidden] = useState(false);
  const fraction = Math.max(0, Math.min(1, props.remaining / Math.max(1, props.turnSeconds)));
  const urgent = props.remaining <= 10;
  const barColor = urgent ? "#ff9b3d" : props.isMyTurn ? "#f2b51f" : "#c9ad85";
  const saboteur = props.myRole === "saboteur";

  return (
    <header className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-start justify-between gap-2 lg:inset-x-6 lg:top-4">
      <div className="pointer-events-auto flex items-center gap-2">
        {!props.compact && (
          <span className="mr-2 text-[32px] leading-none text-[#f2b51f]">Saboteur</span>
        )}
        <span className="mine-chip">
          {props.compact
            ? `${props.round}/${props.numberOfRounds}`
            : m.game_round_of({ current: props.round, total: props.numberOfRounds })}
        </span>
        <span className="mine-chip" title={m.game_deck_count({ count: props.deckCount })}>
          <PixelIcon name="cards" size={16} />
          {props.deckCount}
        </span>
      </div>

      {props.status === "playing" && (
        <div
          className="mine-panel pointer-events-auto flex flex-col items-center gap-1.5 px-4 pb-2.5 pt-2 lg:px-7"
          style={
            props.isMyTurn
              ? {
                  boxShadow:
                    "inset 0 0 0 2px #f2b51f, 0 0 32px rgba(242,181,31,.25), 0 6px 0 #0b0602",
                }
              : undefined
          }
          role="status"
        >
          <span
            className="whitespace-nowrap leading-none"
            style={{
              fontSize: props.compact ? 22 : 32,
              color: props.isMyTurn ? "#f2b51f" : "#f3e3c3",
            }}
          >
            {props.isMyTurn
              ? m.game_your_turn()
              : m.game_waiting_turn({ name: props.currentPlayerName })}
          </span>
          <span
            className="flex items-center gap-2.5 text-[20px] leading-none"
            style={{ color: urgent ? "#ff9b3d" : "#e6cfa6" }}
          >
            <span
              className="block h-2.5 overflow-hidden rounded-[2px] bg-[#0b0602]"
              style={{ width: props.compact ? 56 : 200 }}
            >
              <span
                className="block h-full transition-[width] duration-1000 ease-linear"
                style={{ width: `${fraction * 100}%`, background: barColor }}
              />
            </span>
            <span className="whitespace-nowrap">
              {m.game_seconds({ seconds: props.remaining })}
            </span>
          </span>
        </div>
      )}

      <div className="pointer-events-auto flex items-center gap-2">
        <SoundToggle />
        <button
          type="button"
          className="mine-chip pointer-events-auto cursor-pointer"
          onClick={() => setRoleHidden((h) => !h)}
          aria-label={roleHidden ? m.game_show_role() : m.game_hide_role()}
          style={{
            boxShadow: `inset 0 0 0 2px ${roleHidden ? "#4a2c12" : saboteur ? "#e0533d" : "#c98a12"}`,
          }}
        >
          {roleHidden ? (
            <PixelIcon name="eyeOff" size={18} />
          ) : (
            <>
              <PixelIcon
                name={saboteur ? "bomb" : "pickaxe"}
                size={18}
                className={saboteur ? "text-[#ff8f7d]" : "text-[#e6cfa6]"}
              />
              {!props.compact && <span>{m.game_you_are()}:</span>}
              <span
                className={props.compact ? "sr-only" : undefined}
                style={{ color: saboteur ? "#ff8f7d" : "#f2b51f" }}
              >
                {roleLabel(props.myRole)}
              </span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
