// Bottom of the game screen: a hint bar for the selected card (with flip,
// discard and cancel) and the hand fanned out like real cards.

import { AnimatePresence, motion } from "framer-motion";
import type { Id } from "../../../convex/_generated/dataModel.js";
import { toolsOf, type Tool } from "../../lib/cards.js";
import { useTranslation } from "../../lib/locale.js";
import { PixelIcon } from "../ui/PixelIcon.js";
import { GameCard } from "./GameCard.js";
import type { HandCard, PublicPlayer, SelectedKind } from "./types.js";

type Props = {
  hand: HandCard[];
  selectedCardId: Id<"gameCards"> | null;
  selectedKind: SelectedKind;
  flipped: boolean;
  isMyTurn: boolean;
  repairTarget: Id<"players"> | null;
  players: PublicPlayer[];
  currentPlayerName: string;
  // Why the selected tunnel can't go anywhere, if it can't.
  placeBlocked: "broken" | "nofit" | null;
  compact: boolean;
  onSelect: (cardId: Id<"gameCards">) => void;
  onFlip: () => void;
  onPass: () => void;
  onCancel: () => void;
  onPickRepairTool: (tool: Tool) => void;
};

export function HandDock(props: Props) {
  const m = useTranslation();
  const { hand, selectedCardId, selectedKind, isMyTurn, compact } = props;
  const selected = hand.find((c) => c._id === selectedCardId) ?? null;
  const cardWidth = compact ? 84 : 116;
  const spread = Math.min(7, 30 / Math.max(1, hand.length));

  const toolName = (t: Tool) =>
    t === "pickaxe" ? m.tool_pickaxe() : t === "lantern" ? m.tool_lantern() : m.tool_cart();
  const repairTools =
    selected && props.repairTarget
      ? toolsOf(selected.subtype).filter((t) =>
          (props.players.find((p) => p._id === props.repairTarget)?.brokenTools ?? []).includes(t),
        )
      : [];

  let hint: React.ReactNode;
  if (!isMyTurn) hint = m.game_waiting_turn({ name: props.currentPlayerName });
  else if (!selected) hint = m.game_hand_title();
  else if (selectedKind === "place")
    hint =
      props.placeBlocked === "broken" ? (
        <span className="text-[#ff8f7d]">{m.game_cant_dig()}</span>
      ) : props.placeBlocked === "nofit" ? (
        <span className="text-[#ff9b3d]">{m.game_no_fit()}</span>
      ) : (
        m.game_place_hint()
      );
  else if (selectedKind === "broken") hint = m.game_target_hint();
  else if (selectedKind === "repair")
    hint = props.repairTarget ? m.game_pick_tool() : m.game_repair_hint();
  else if (selectedKind === "map") hint = m.game_map_hint();
  else hint = m.game_rockfall_hint();

  const small = "min-h-11 px-3 pb-2.5 pt-2 text-[20px]";

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center">
      <div className="mine-panel pointer-events-auto mx-3 flex max-w-[calc(100%-24px)] flex-wrap items-center justify-center gap-2.5 py-2 pl-4 pr-2">
        <span className={`${compact ? "text-[16px]" : "text-[20px]"} leading-tight text-[#e6cfa6]`}>
          {hint}
        </span>
        {selected &&
          selectedKind === "repair" &&
          props.repairTarget &&
          repairTools.map((t) => (
            <button
              key={t}
              type="button"
              className={`mine-btn mine-btn-wood ${small}`}
              onClick={() => props.onPickRepairTool(t)}
            >
              <PixelIcon name={t} size={18} />
              {toolName(t)}
            </button>
          ))}
        {selected && selectedKind === "place" && (
          <button
            type="button"
            className={`mine-btn mine-btn-wood ${small}`}
            onClick={props.onFlip}
            aria-keyshortcuts="R"
          >
            <PixelIcon name="rotate" size={18} />
            {!compact && m.game_flip()}
            {!compact && <kbd className="text-[16px] text-[#c9ad85]">R</kbd>}
          </button>
        )}
        {selected && (
          <>
            <button
              type="button"
              className={`mine-btn mine-btn-wood ${small}`}
              onClick={props.onPass}
              aria-label={m.game_pass()}
            >
              <PixelIcon name="trash" size={18} />
              {!compact && m.game_pass()}
            </button>
            <button
              type="button"
              className={`mine-btn mine-btn-ghost ${small}`}
              onClick={props.onCancel}
              aria-keyshortcuts="Escape"
              aria-label={m.game_cancel()}
            >
              {compact ? <PixelIcon name="close" size={18} /> : m.game_cancel()}
              {!compact && <kbd className="text-[16px] text-[#a88e69]">Esc</kbd>}
            </button>
          </>
        )}
      </div>

      <div
        className={`pointer-events-auto flex w-full justify-center-safe gap-1.5 bg-gradient-to-b from-transparent to-[#0b0602]/90 px-3 ${
          compact ? "overflow-x-auto pb-3 pt-7" : "pb-3 pt-8"
        }`}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {hand.map((card, i) => {
            const offset = i - (hand.length - 1) / 2;
            return (
              <motion.div
                key={card._id}
                layout
                initial={{ opacity: 0, y: 60 }}
                animate={{
                  opacity: 1,
                  y: compact ? 0 : offset * offset * 1.6,
                  rotate: compact ? 0 : offset * spread * 0.45,
                }}
                exit={{ opacity: 0, y: -80, scale: 0.8 }}
                transition={{ type: "spring", stiffness: 380, damping: 28 }}
                className="shrink-0"
              >
                <GameCard
                  subtype={card.subtype}
                  width={cardWidth}
                  flipped={card._id === selectedCardId ? props.flipped : false}
                  selected={card._id === selectedCardId}
                  disabled={!isMyTurn}
                  onClick={() => props.onSelect(card._id)}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
