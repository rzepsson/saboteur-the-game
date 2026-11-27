// A card in the hand: wooden frame, art, optional one-line rule and a name band
// coloured by kind. Tunnel art is a top-down render of the same Blockbench tile
// used on the board, turned to match the card (and its flip).

import { motion } from "framer-motion";
import crossArt from "../../assets/cards/cross.png";
import deadElbowArt from "../../assets/cards/dead_elbow.png";
import deadOneArt from "../../assets/cards/dead_one.png";
import deadStraightArt from "../../assets/cards/dead_straight.png";
import elbowArt from "../../assets/cards/elbow.png";
import straightArt from "../../assets/cards/straight.png";
import teeArt from "../../assets/cards/tee.png";
import {
  actionKind,
  isConnected,
  isPathCard,
  toolsOf,
  tunnelArt,
  type TunnelShape,
} from "../../lib/cards.js";
import { useTranslation } from "../../lib/locale.js";
import { PixelIcon } from "../ui/PixelIcon.js";

const ART: Record<TunnelShape, string> = {
  cross: crossArt,
  straight: straightArt,
  elbow: elbowArt,
  tee: teeArt,
  dead_one: deadOneArt,
  dead_straight: deadStraightArt,
  dead_elbow: deadElbowArt,
};

const KIND_STYLE = {
  tunnel: { band: "#6b4220", tint: "#2a180a" },
  broken: { band: "#b8392a", tint: "#3a120c" },
  repair: { band: "#1f6f99", tint: "#0d2a3a" },
  map: { band: "#5b4bb0", tint: "#221a40" },
  rockfall: { band: "#5e574e", tint: "#2a2620" },
} as const;

type Props = {
  subtype: string;
  width: number;
  flipped?: boolean;
  selected?: boolean;
  disabled?: boolean;
  showRule?: boolean;
  onClick?: () => void;
};

function useCardText(subtype: string) {
  const m = useTranslation();
  if (isPathCard(subtype)) {
    return isConnected(subtype)
      ? { title: m.card_tunnel(), rule: m.rule_tunnel() }
      : { title: m.card_dead_end(), rule: m.rule_dead_end() };
  }
  const kind = actionKind(subtype);
  if (kind === "broken") return { title: m.card_broken(), rule: m.rule_broken() };
  if (kind === "repair") return { title: m.card_repair(), rule: m.rule_repair() };
  if (kind === "map") return { title: m.card_map(), rule: m.rule_map() };
  return { title: m.card_rockfall(), rule: m.rule_rockfall() };
}

function CardArt({ subtype, flipped, size }: { subtype: string; flipped: boolean; size: number }) {
  if (isPathCard(subtype)) {
    const { shape, rotation } = tunnelArt(subtype, flipped);
    return (
      <motion.img
        src={ART[shape]}
        alt=""
        draggable={false}
        className="h-full w-full object-cover"
        style={{ imageRendering: "pixelated" }}
        animate={{ rotate: rotation }}
        transition={{ type: "spring", stiffness: 300, damping: 24 }}
      />
    );
  }
  const kind = actionKind(subtype);
  const icon = size * 0.62;
  if (kind === "map") return <PixelIcon name="map" size={icon} className="text-[#e6cfa6]" />;
  if (kind === "rockfall") return <PixelIcon name="rock" size={icon} className="text-[#9a9286]" />;
  const tools = toolsOf(subtype);
  const each = tools.length > 1 ? icon * 0.6 : icon;
  return (
    <div className="relative flex flex-wrap items-center justify-center gap-0.5 text-[#e6cfa6]">
      {tools.map((t) => (
        <PixelIcon key={t} name={t} size={each} />
      ))}
      {kind === "broken" && <PixelIcon name="slash" size={icon} className="absolute" />}
      {kind === "repair" && (
        <span
          className="absolute -bottom-1 -right-2 flex items-center justify-center rounded-[2px] border-2 border-[#0b0602] bg-[#38bdf8] font-bold leading-none text-[#0b0602]"
          style={{ width: icon * 0.42, height: icon * 0.42, fontSize: icon * 0.36 }}
        >
          +
        </span>
      )}
    </div>
  );
}

export function GameCard({
  subtype,
  width,
  flipped = false,
  selected = false,
  disabled = false,
  showRule = false,
  onClick,
}: Props) {
  const { title, rule } = useCardText(subtype);
  const kind = isPathCard(subtype) ? "tunnel" : (actionKind(subtype) ?? "rockfall");
  const style = KIND_STYLE[kind];
  const height = Math.round(width * 1.4);
  const art = width - 16;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`${title}: ${rule}`}
      title={rule}
      className="flex shrink-0 flex-col gap-1.5 rounded-[6px] border-2 border-[#0b0602] p-1.5 text-left text-[#f3e3c3] transition-[transform,box-shadow] duration-150 enabled:cursor-pointer enabled:hover:-translate-y-2 disabled:cursor-not-allowed"
      style={{
        width,
        height,
        background: "linear-gradient(180deg, #a3703c, #7d4f27)",
        boxShadow: selected
          ? "0 0 0 3px #f2b51f, 0 0 24px 4px rgba(242,181,31,.45), 0 10px 0 #0b0602"
          : "0 6px 0 #0b0602",
        transform: selected ? "translateY(-20px)" : undefined,
        filter: disabled && !selected ? "saturate(.6) brightness(.8)" : undefined,
      }}
    >
      <span
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[3px] border-2 border-[#0b0602]"
        style={{ background: style.tint, height: art }}
      >
        <CardArt subtype={subtype} flipped={flipped} size={art} />
      </span>
      {showRule && (
        <span className="px-0.5 text-center text-[16px] leading-[1.05] text-[#1c1007]">{rule}</span>
      )}
      <span
        className="truncate rounded-[3px] border-2 border-[#0b0602] px-1.5 pb-1 pt-0.5 leading-none"
        style={{ background: style.band, fontSize: width >= 140 ? 20 : 16 }}
      >
        {title}
      </span>
    </button>
  );
}
