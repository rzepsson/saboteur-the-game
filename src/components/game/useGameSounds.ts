// Turns what happens in the game into sounds: every new move-log entry, the
// start of your turn, the last seconds of your timer and the end of a round.

import { useEffect, useRef } from "react";
import { play, type SoundName } from "../../lib/sound.js";
import type { GameState, LogEntry, Role } from "./types.js";

const ENTRY_SOUND: Record<LogEntry["kind"], (e: LogEntry) => SoundName> = {
  dig: () => "dig",
  deadEnd: () => "deadEnd",
  rockfall: () => "rockfall",
  broke: () => "broke",
  repaired: () => "repaired",
  map: () => "map",
  pass: () => "pass",
  timeout: () => "pass",
  goal: (e) => (e.gold ? "goalGold" : "goalStone"),
  round: () => "start",
  takeover: () => "takeover",
  returned: () => "join",
};

// Gap between sounds when several entries arrive at once (a dig and a goal).
const STAGGER_MS = 280;
const TICK_FROM_SECONDS = 5;

type Props = {
  log: LogEntry[] | undefined;
  isMyTurn: boolean;
  remaining: number;
  status: GameState["status"] | undefined;
  winningTeam: "miners" | "saboteurs" | undefined;
  myRole: Role;
};

export function useGameSounds({ log, isMyTurn, remaining, status, winningTeam, myRole }: Props) {
  // Newest entry already accounted for; undefined until the log first loads,
  // so the history present on page load stays silent.
  const seen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!log) return;
    const newest = log[0]?.id ?? null;
    if (seen.current === undefined) {
      seen.current = newest;
      return;
    }
    const cut = log.findIndex((e) => e.id === seen.current);
    const fresh = (cut === -1 ? log : log.slice(0, cut)).slice(0, 3).reverse();
    seen.current = newest;
    // Not cancelled on the next update: a quick follow-up must not cut these off.
    fresh.forEach((e, i) => window.setTimeout(() => play(ENTRY_SOUND[e.kind](e)), i * STAGGER_MS));
  }, [log]);

  const wasMyTurn = useRef(isMyTurn);
  useEffect(() => {
    if (isMyTurn && !wasMyTurn.current) {
      const t = window.setTimeout(() => play("yourTurn"), STAGGER_MS);
      wasMyTurn.current = isMyTurn;
      return () => window.clearTimeout(t);
    }
    wasMyTurn.current = isMyTurn;
  }, [isMyTurn]);

  useEffect(() => {
    if (isMyTurn && remaining > 0 && remaining <= TICK_FROM_SECONDS) play("tick");
  }, [isMyTurn, remaining]);

  const prevStatus = useRef(status);
  useEffect(() => {
    if (prevStatus.current === "playing" && status === "round_end" && winningTeam && myRole) {
      const mine = myRole === "miner" ? "miners" : "saboteurs";
      const t = window.setTimeout(
        () => play(winningTeam === mine ? "roundWin" : "roundLose"),
        STAGGER_MS * 2,
      );
      prevStatus.current = status;
      return () => window.clearTimeout(t);
    }
    prevStatus.current = status;
  }, [status, winningTeam, myRole]);
}
