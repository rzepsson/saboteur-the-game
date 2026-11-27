// Right-hand column: the three goals as you know them, and the move log.

import { AnimatePresence, motion } from "framer-motion";
import type { Tool } from "../../lib/cards.js";
import { useTranslation } from "../../lib/locale.js";
import { PixelIcon } from "../ui/PixelIcon.js";
import type { GoalState, LogEntry } from "./types.js";

export function GoalsPanel({
  goals,
  peekedMap,
}: {
  goals: GoalState[];
  peekedMap: Record<number, string>;
}) {
  const m = useTranslation();
  const ordered = [...goals].sort((a, b) => a.y - b.y);
  const names = [m.game_goal_top(), m.game_goal_middle(), m.game_goal_bottom()];
  return (
    <section className="mine-panel pointer-events-auto flex flex-col gap-2.5 px-4 pb-4 pt-3.5">
      <h2 className="mine-label m-0 font-normal">{m.game_goals_title()}</h2>
      <div className="grid grid-cols-3 gap-2">
        {ordered.map((g, i) => {
          const known = g.revealed ? g.subtype : (peekedMap[g.index] ?? null);
          const peeked = !g.revealed && known !== null;
          const gold = known === "goal_gold";
          return (
            <div key={g.index} className="flex flex-col items-center gap-1">
              <div
                className="relative flex h-14 w-14 items-center justify-center rounded-[4px] border-2 border-[#0b0602]"
                style={{
                  background: gold ? "#3a230f" : known ? "#2a2620" : "#2a180a",
                  boxShadow: `inset 0 0 0 2px ${gold ? "#c98a12" : known ? "#5e574e" : "#4a2c12"}`,
                }}
              >
                {known ? (
                  <PixelIcon name={gold ? "nugget" : "rock"} size={32} className="text-[#9a9286]" />
                ) : (
                  <span className="text-[32px] leading-none text-[#a88e69]">?</span>
                )}
                {peeked && (
                  <span className="absolute -right-2 -top-2 rounded-[2px] border-2 border-[#0b0602] bg-[#e6cfa6] p-px text-[#1c1007]">
                    <PixelIcon name="eye" size={12} />
                  </span>
                )}
              </div>
              <span
                className="text-[16px] leading-none"
                style={{ color: gold ? "#f2b51f" : "#c9ad85" }}
              >
                {names[i]}
              </span>
            </div>
          );
        })}
      </div>
      <p className="m-0 text-[16px] leading-tight text-[#a88e69]">{m.game_goal_note()}</p>
    </section>
  );
}

const DOT: Record<LogEntry["kind"], string> = {
  dig: "#4ade80",
  deadEnd: "#e0533d",
  rockfall: "#9a9286",
  broke: "#e0533d",
  repaired: "#38bdf8",
  map: "#a78bfa",
  pass: "#a78bfa",
  timeout: "#ff9b3d",
  goal: "#f2b51f",
  round: "#f2b51f",
  takeover: "#9a9286",
  returned: "#4ade80",
};

function useLogText() {
  const m = useTranslation();
  const tool = (t: Tool) =>
    t === "pickaxe" ? m.tool_pickaxe() : t === "lantern" ? m.tool_lantern() : m.tool_cart();
  return (e: LogEntry) => {
    const name = e.actor;
    switch (e.kind) {
      case "dig":
        return m.log_dig({ name });
      case "deadEnd":
        return m.log_dead_end({ name });
      case "rockfall":
        return m.log_rockfall({ name });
      case "broke":
        return m.log_broke({ name, target: e.target, tool: tool(e.tool as Tool) });
      case "repaired":
        return m.log_repaired({ name, target: e.target, tool: tool(e.tool as Tool) });
      case "map":
        return m.log_map({ name });
      case "pass":
        return m.log_pass({ name });
      case "timeout":
        return m.log_timeout({ name });
      case "takeover":
        return m.log_takeover({ name });
      case "returned":
        return m.log_returned({ name });
      case "goal":
        return e.gold ? m.log_gold() : m.log_stone();
      case "round":
        return m.log_round({ round: e.round });
    }
  };
}

export function LogPanel({ entries }: { entries: LogEntry[] }) {
  const m = useTranslation();
  const text = useLogText();
  return (
    <section className="mine-panel pointer-events-auto flex min-h-0 flex-col gap-2.5 px-4 pb-4 pt-3.5">
      <h2 className="mine-label m-0 font-normal">{m.game_log_title()}</h2>
      <ol
        className="custom-scroll m-0 flex min-h-0 list-none flex-col gap-2 overflow-y-auto p-0"
        aria-live="polite"
      >
        {entries.length === 0 && (
          <li className="text-[16px] text-[#a88e69]">{m.game_log_empty()}</li>
        )}
        <AnimatePresence initial={false}>
          {entries.slice(0, 8).map((e) => (
            <motion.li
              key={e.id}
              layout
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-start gap-2 text-[16px] leading-tight text-[#e6cfa6]"
            >
              <span
                className="mt-1 h-2.5 w-2.5 shrink-0 border-2 border-[#0b0602]"
                style={{ background: DOT[e.kind] }}
              />
              {text(e)}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </section>
  );
}

// Phone: just the newest entry, as a line above the hand.
export function LatestLogLine({ entry }: { entry: LogEntry | undefined }) {
  const text = useLogText();
  return (
    <AnimatePresence mode="wait">
      {entry && (
        <motion.p
          key={entry.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="m-0 flex items-center gap-2 rounded-[3px] bg-[#0b0602]/80 px-2.5 py-1 text-[16px] text-[#e6cfa6]"
          aria-live="polite"
        >
          <span
            className="h-2.5 w-2.5 shrink-0 border-2 border-[#0b0602]"
            style={{ background: DOT[entry.kind] }}
          />
          {text(entry)}
        </motion.p>
      )}
    </AnimatePresence>
  );
}
