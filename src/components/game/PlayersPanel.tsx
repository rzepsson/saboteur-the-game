// Everyone at the table. Desktop: a column of rows with portrait, cards left and
// the three tools; phone: a row of portraits. The current player's portrait is
// ringed by the draining turn timer. Rows become targets for broken/repair cards.

import type { Id } from "../../../convex/_generated/dataModel.js";
import { getAvatarUrl } from "../../lib/avatar.js";
import type { Tool } from "../../lib/cards.js";
import { useTranslation } from "../../lib/locale.js";
import { PixelIcon, ToolIcon } from "../ui/PixelIcon.js";
import { useGameLabels } from "./labels.js";
import type { PublicPlayer, Role } from "./types.js";

const TOOLS: Tool[] = ["pickaxe", "lantern", "cart"];

type Props = {
  players: PublicPlayer[];
  currentPlayerId: Id<"players"> | null;
  myPlayerId: Id<"players">;
  myRole: Role;
  rolesRevealed: boolean;
  targetMode: boolean;
  isMyTurn: boolean;
  repairTarget: Id<"players"> | null;
  timerFraction: number;
  compact: boolean;
  onTargetPlayer: (id: Id<"players">) => void;
};

function Portrait({
  src,
  size,
  current,
  fraction,
}: {
  src: string;
  size: number;
  current: boolean;
  fraction: number;
}) {
  return (
    <span
      className="block shrink-0 rounded-[4px] p-1"
      style={{
        width: size,
        height: size,
        background: current
          ? `conic-gradient(#f2b51f 0 ${fraction * 100}%, #3a230f ${fraction * 100}% 100%)`
          : "#3a230f",
      }}
    >
      <img
        src={src}
        alt=""
        className="block h-full w-full rounded-[2px] bg-[#2a180a]"
        draggable={false}
      />
    </span>
  );
}

export function PlayersPanel(props: Props) {
  const m = useTranslation();
  const { roleLabel } = useGameLabels();
  const toolLabel = (t: Tool) =>
    t === "pickaxe" ? m.tool_pickaxe() : t === "lantern" ? m.tool_lantern() : m.tool_cart();
  const clickable = props.targetMode && props.isMyTurn;

  // Revealed role (or your own, always): a corner badge on the portrait instead
  // of a word, so long names like "Sabotażysta" never push the row wider.
  const roleOf = (p: PublicPlayer): Role => (props.rolesRevealed ? p.role : null);
  const roleBadge = (p: PublicPlayer) => {
    const role = roleOf(p);
    if (!role) return null;
    const sab = role === "saboteur";
    return (
      <span
        className="absolute -left-1.5 -top-1.5 flex items-center justify-center rounded-[2px] border-2 p-px"
        style={{
          borderColor: sab ? "#e0533d" : "#f2b51f",
          background: sab ? "#3a120c" : "#3b2a0e",
        }}
        title={roleLabel(role)}
      >
        <PixelIcon
          name={sab ? "bomb" : "pickaxe"}
          size={14}
          label={roleLabel(role)}
          className={sab ? "text-[#ff8f7d]" : "text-[#f2b51f]"}
        />
      </span>
    );
  };
  const roleRing = (p: PublicPlayer) =>
    roleOf(p) === "saboteur" ? "inset 0 0 0 2px #e0533d" : null;

  if (props.compact) {
    return (
      <div className="pointer-events-auto flex gap-2 overflow-x-auto px-3 pb-1">
        {props.players.map((p) => {
          const current = p._id === props.currentPlayerId;
          const broken = p.brokenTools.length > 0;
          return (
            <button
              key={p._id}
              type="button"
              disabled={!clickable}
              onClick={() => props.onTargetPlayer(p._id)}
              className="flex w-16 shrink-0 flex-col items-center gap-1 disabled:cursor-default"
              aria-label={`${p.nickname}, ${m.game_cards_left({ count: p.handCount })}`}
            >
              <span
                className="relative rounded-[4px]"
                style={{
                  boxShadow: clickable
                    ? "0 0 0 2px #f2b51f"
                    : props.repairTarget === p._id
                      ? "0 0 0 2px #38bdf8"
                      : undefined,
                }}
              >
                <Portrait
                  src={getAvatarUrl(p.avatarId)}
                  size={48}
                  current={current}
                  fraction={props.timerFraction}
                />
                {roleBadge(p)}
                {broken && (
                  <span className="absolute -bottom-1.5 -right-2 rounded-[2px] border-2 border-[#e0533d] bg-[#3a120c] p-px">
                    <ToolIcon tool={p.brokenTools[0] as Tool} broken size={12} />
                  </span>
                )}
              </span>
              <span
                className="max-w-16 truncate text-[16px] leading-none"
                style={{ color: current ? "#f2b51f" : "#c9ad85" }}
              >
                {p.nickname}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <aside className="mine-panel pointer-events-auto flex flex-col gap-2 px-3 py-3.5">
      <h2 className="mine-label m-0 px-1 font-normal">
        {m.game_players_title()} ({props.players.length})
      </h2>
      {props.players.map((p) => {
        const current = p._id === props.currentPlayerId;
        const isMe = p._id === props.myPlayerId;
        const targeted = props.repairTarget === p._id;
        return (
          <button
            key={p._id}
            type="button"
            disabled={!clickable}
            onClick={() => props.onTargetPlayer(p._id)}
            className="flex items-center gap-2.5 rounded-[4px] border-2 border-[#0b0602] py-1.5 pl-1.5 pr-2 text-left enabled:cursor-pointer enabled:hover:brightness-110 disabled:cursor-default"
            style={{
              background: current ? "#2a180a" : "#1c1007",
              boxShadow: targeted
                ? "inset 0 0 0 2px #38bdf8"
                : clickable
                  ? "inset 0 0 0 2px #f2b51f, 0 0 12px rgba(242,181,31,.35)"
                  : current
                    ? "inset 0 0 0 2px #f2b51f"
                    : (roleRing(p) ?? "inset 0 0 0 2px #4a2c12"),
            }}
          >
            <span className="relative shrink-0">
              <Portrait
                src={getAvatarUrl(p.avatarId)}
                size={48}
                current={current}
                fraction={props.timerFraction}
              />
              {roleBadge(p)}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[20px] leading-none">
                <span className="truncate">{p.nickname}</span>
                {isMe && (
                  <span className="rounded-[2px] border-2 border-[#0b0602] bg-[#f2b51f] px-1 pb-0.5 text-[16px] leading-none text-[#1c1007]">
                    {m.lobby_you_badge()}
                  </span>
                )}
                {p.isBot && (
                  <span className="rounded-[2px] bg-[#5b4bb0] px-1 pb-0.5 text-[14px] leading-none text-[#f3e3c3]">
                    {m.lobby_bot_badge()}
                  </span>
                )}
                {p.isHost && (
                  <PixelIcon
                    name="crown"
                    size={14}
                    label={m.lobby_host_badge()}
                    className="shrink-0 text-[#f2b51f]"
                  />
                )}
              </span>
              <span className="flex items-center gap-2 text-[16px] leading-none text-[#c9ad85]">
                <span
                  className="inline-flex items-center gap-1"
                  title={m.game_cards_left({ count: p.handCount })}
                >
                  <PixelIcon name="cards" size={14} />
                  {p.handCount}
                </span>
                <span className="inline-flex gap-1">
                  {TOOLS.map((t) => (
                    <ToolIcon
                      key={t}
                      tool={t}
                      size={16}
                      broken={p.brokenTools.includes(t)}
                      label={toolLabel(t)}
                    />
                  ))}
                </span>
              </span>
            </span>
          </button>
        );
      })}
    </aside>
  );
}
