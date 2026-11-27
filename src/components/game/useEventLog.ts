// The backend keeps no move history, so the log is inferred on the client by
// diffing consecutive public game states: whoever was on turn before the change
// made the move. It starts empty when the page loads.

import { useState } from "react";
import { isConnected, type Tool } from "../../lib/cards.js";
import type { GameState } from "./types.js";

type Entry =
  | { kind: "dig"; actor: string; deadEnd: boolean }
  | { kind: "rockfall"; actor: string }
  | { kind: "broke" | "repaired"; actor: string; target: string; tool: Tool }
  | { kind: "quiet"; actor: string }
  | { kind: "goal"; gold: boolean }
  | { kind: "round"; round: number };

export type LogEntry = Entry & { id: number };

const MAX_ENTRIES = 30;
type Placement = GameState["board"][number];
const key = (p: Placement) => `${p.x},${p.y}:${p.subtype}`;

// What happened between two snapshots of the public state.
export function diffStates(prev: GameState, state: GameState): Entry[] {
  const found: Entry[] = [];
  if (state.round !== prev.round) return [{ kind: "round", round: state.round }];

  const actor = state.players.find((p) => p._id === prev.currentPlayerId)?.nickname ?? "?";
  const before = new Set(prev.board.map(key));
  const after = new Set(state.board.map(key));
  const placed = state.board.filter((p) => !before.has(key(p)));
  const removed = prev.board.filter((p) => !after.has(key(p)));
  for (const p of placed) found.push({ kind: "dig", actor, deadEnd: !isConnected(p.subtype) });
  if (removed.length > 0) found.push({ kind: "rockfall", actor });

  for (const p of state.players) {
    const old = prev.players.find((q) => q._id === p._id);
    if (!old) continue;
    for (const t of p.brokenTools)
      if (!old.brokenTools.includes(t))
        found.push({ kind: "broke", actor, target: p.nickname, tool: t as Tool });
    for (const t of old.brokenTools)
      if (!p.brokenTools.includes(t))
        found.push({ kind: "repaired", actor, target: p.nickname, tool: t as Tool });
  }

  const turnPassed =
    state.currentPlayerId !== prev.currentPlayerId || state.deckCount !== prev.deckCount;
  if (found.length === 0 && turnPassed && prev.status === "playing")
    found.push({ kind: "quiet", actor });

  for (const g of state.goals) {
    const old = prev.goals.find((q) => q.index === g.index);
    if (g.revealed && !old?.revealed) found.push({ kind: "goal", gold: g.subtype === "goal_gold" });
  }
  return found;
}

export function useEventLog(state: GameState | null | undefined): LogEntry[] {
  const [log, setLog] = useState<{ seen: GameState | null; entries: LogEntry[]; nextId: number }>({
    seen: null,
    entries: [],
    nextId: 0,
  });

  // Derive new entries during render when a new snapshot arrives.
  if (state && state !== log.seen) {
    const found = log.seen ? diffStates(log.seen, state) : [];
    const numbered = found.map((e, i) => ({ ...e, id: log.nextId + i }) as LogEntry).reverse();
    setLog({
      seen: state,
      entries: [...numbered, ...log.entries].slice(0, MAX_ENTRIES),
      nextId: log.nextId + found.length,
    });
  }
  return log.entries;
}
