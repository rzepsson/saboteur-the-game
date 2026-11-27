import { m } from "../../paraglide/messages.js";
import { useLocale } from "../../lib/locale.js";

export function SaboteurLogo() {
  useLocale();
  return (
    <div className="flex flex-col items-center gap-2 text-center font-game">
      <h1
        className="m-0 font-normal text-[#f2b51f]"
        style={{
          fontSize: "clamp(3rem, 7vw, 5rem)",
          letterSpacing: "0.08em",
          lineHeight: 1,
          textShadow: "0 4px 0 #0b0602",
          userSelect: "none",
        }}
      >
        {m.game_title()}
      </h1>
      <svg
        viewBox="0 0 160 8"
        width={160}
        height={8}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect x="0" y="3" width="64" height="2" fill="#6b4220" />
        <rect x="70" y="1" width="6" height="6" fill="#a3703c" />
        <rect x="80" y="0" width="8" height="8" fill="#f2b51f" />
        <rect x="92" y="1" width="6" height="6" fill="#a3703c" />
        <rect x="104" y="3" width="56" height="2" fill="#6b4220" />
      </svg>
    </div>
  );
}
