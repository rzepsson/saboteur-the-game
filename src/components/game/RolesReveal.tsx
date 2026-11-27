import { getAvatarUrl } from "../../lib/avatar.js";
import { useGameLabels } from "./labels.js";
import type { PublicPlayer } from "./types.js";

// Every dwarf with their role turned face up — shown on the round-end screen.
export function RolesReveal({ players }: { players: PublicPlayer[] }) {
  const { roleLabel } = useGameLabels();
  return (
    <ul className="m-0 grid w-full list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3">
      {players.map((p) => {
        const sab = p.role === "saboteur";
        return (
          <li
            key={p._id}
            className="flex items-center gap-2 rounded-[4px] border-2 border-[#0b0602] p-1.5 text-left"
            style={{
              background: sab ? "#3a120c" : "#2a180a",
              boxShadow: `inset 0 0 0 2px ${sab ? "#e0533d" : "#4a2c12"}`,
            }}
          >
            <img
              src={getAvatarUrl(p.avatarId)}
              alt=""
              className="h-10 w-10 shrink-0 rounded-[2px] bg-[#3a230f]"
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-[20px] leading-none">{p.nickname}</span>
              <span
                className="text-[16px] leading-none"
                style={{ color: sab ? "#ff8f7d" : "#f2b51f" }}
              >
                {roleLabel(p.role)}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
