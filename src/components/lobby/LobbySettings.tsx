import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api.js";
import { GAME_RULES } from "../../lib/gameRules.js";
import { useTranslation } from "../../lib/locale.js";
import type { Room, RoomSettings } from "../../types/game.js";

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

function Segmented<T extends number>({
  label,
  options,
  value,
  format = String,
  isDisabled,
  onPick,
}: {
  label: string;
  options: readonly T[];
  value: T;
  format?: (v: T) => string;
  isDisabled: (v: T) => boolean;
  onPick: (v: T) => void;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[20px] text-[#e6cfa6]">{label}</legend>
      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            className="mine-seg"
            aria-pressed={opt === value}
            disabled={isDisabled(opt)}
            onClick={() => opt !== value && onPick(opt)}
          >
            {format(opt)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

// Room settings as segmented pickers: every option visible at once instead of
// +/- steppers. Only the host can change them.
export function LobbySettings({
  room,
  isHost,
  sessionId,
}: {
  room: Room;
  isHost: boolean;
  sessionId: string;
}) {
  const m = useTranslation();
  const updateSettings = useMutation(api.rooms.updateSettings);
  const { maxPlayers, numberOfRounds, turnTimeLimitSeconds, enableBrokenToolPenalty } =
    room.settings;
  const playerCount = room.players.length;

  const update = (partial: Partial<RoomSettings>) => {
    void updateSettings({
      sessionId,
      roomId: room._id,
      settings: { ...room.settings, ...partial },
    });
  };

  return (
    <section className="flex flex-col gap-4 [@media(max-height:800px)]:gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="mine-label m-0 font-normal">{m.lobby_settings_title()}</h2>
        {!isHost && <span className="text-[16px] text-[#a88e69]">{m.lobby_host_only_hint()}</span>}
      </div>

      <Segmented
        label={`${m.lobby_max_players_label()} (${playerCount}/${maxPlayers})`}
        options={range(GAME_RULES.minPlayers, GAME_RULES.maxPlayers)}
        value={maxPlayers}
        isDisabled={(n) => !isHost || n < Math.max(GAME_RULES.minPlayers, playerCount)}
        onPick={(n) => update({ maxPlayers: n })}
      />
      <Segmented
        label={m.lobby_rounds_label()}
        options={range(GAME_RULES.minRounds, GAME_RULES.maxRounds)}
        value={numberOfRounds}
        isDisabled={() => !isHost}
        onPick={(n) => update({ numberOfRounds: n })}
      />
      <Segmented
        label={m.lobby_turn_time_label()}
        options={GAME_RULES.validTurnTimes}
        value={turnTimeLimitSeconds as (typeof GAME_RULES.validTurnTimes)[number]}
        format={(s) => `${s} s`}
        isDisabled={() => !isHost}
        onPick={(s) => update({ turnTimeLimitSeconds: s })}
      />

      <label
        className={`flex items-center gap-3.5 ${isHost ? "cursor-pointer" : "cursor-not-allowed"}`}
      >
        <input
          type="checkbox"
          className="m-0 h-6 w-6 shrink-0 accent-[#f2b51f]"
          checked={enableBrokenToolPenalty}
          disabled={!isHost}
          onChange={(e) => update({ enableBrokenToolPenalty: e.target.checked })}
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-[20px] text-[#e6cfa6]">{m.lobby_broken_tool_penalty_label()}</span>
          <span className="text-[16px] leading-tight text-[#a88e69]">
            {m.lobby_broken_tool_penalty_desc()}
          </span>
        </span>
      </label>
    </section>
  );
}
