import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "convex/react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "../../convex/_generated/api.js";
import type { Id } from "../../convex/_generated/dataModel.js";
import { useTranslation } from "../lib/locale.js";
import { getSessionId } from "../lib/session.js";
import { actionKind, isPathCard, type Tool } from "../lib/cards.js";
import { validCells } from "../lib/placement.js";
import { useCountdown } from "../lib/useCountdown.js";
import { useMediaQuery } from "../lib/useMediaQuery.js";
import type { BoardMode } from "../components/game/GameBoard.js";
import { Board } from "../components/board3d/Board.js";
import { GameBackground } from "../components/game/GameBackground.js";
import { CenterCard } from "../components/game/CenterCard.js";
import { GameHeader } from "../components/game/GameHeader.js";
import { PlayersPanel } from "../components/game/PlayersPanel.js";
import { HandDock } from "../components/game/HandDock.js";
import { GoalsPanel, LatestLogLine, LogPanel } from "../components/game/SidePanels.js";
import { RoundEndOverlay } from "../components/game/RoundEndOverlay.js";
import { useGameSounds } from "../components/game/useGameSounds.js";
import { play } from "../lib/sound.js";
import { FinishedOverlay } from "../components/game/FinishedOverlay.js";
import type { SelectedKind } from "../components/game/types.js";

const HEARTBEAT_INTERVAL_MS = 10_000;

export default function GamePage() {
  const m = useTranslation();
  const { code } = useParams<{ code: string }>();
  const codeStr = code ?? "";
  const navigate = useNavigate();
  const sessionId = useRef(getSessionId()).current;

  const room = useQuery(api.rooms.get, { code: codeStr });
  const myPlayer = useQuery(api.rooms.getMyPlayer, { code: codeStr, sessionId });
  const state = useQuery(api.games.getGameState, { code: codeStr });
  const myHand = useQuery(api.games.getMyHand, { code: codeStr, sessionId });
  const myRole = useQuery(api.games.getMyRole, { code: codeStr, sessionId });
  const logQuery = useQuery(api.games.getGameLog, { code: codeStr });
  const log = logQuery ?? [];

  const playCard = useMutation(api.games.playCard);
  const continueGame = useMutation(api.games.continueGame);
  const returnToLobby = useMutation(api.games.returnToLobby);
  const sendHeartbeat = useMutation(api.rooms.heartbeat);

  const [selectedCardId, setSelectedCardId] = useState<Id<"gameCards"> | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [repairTarget, setRepairTarget] = useState<Id<"players"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const roomId = room?._id;

  useEffect(() => {
    if (!roomId) return;
    const id = setInterval(() => void sendHeartbeat({ sessionId, roomId }), HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(id);
  }, [roomId, sendHeartbeat, sessionId]);

  useEffect(() => {
    if (room === null) {
      void navigate("/", { replace: true });
      return;
    }
    if (room && room.status === "waiting") {
      void navigate(`/lobby/${codeStr}`, { replace: true });
    }
  }, [room, navigate, codeStr]);

  useEffect(() => {
    if (myPlayer === null) void navigate("/", { replace: true });
  }, [myPlayer, navigate]);

  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 2500);
    return () => clearTimeout(id);
  }, [error]);

  const remaining = useCountdown(state?.turnDeadline ?? 0, state?.status === "playing");
  const compact = !useMediaQuery("(min-width: 1024px)");

  // Keyboard: R flips the held tunnel, Esc puts the card back, 1–9 pick a card.
  const hand = myHand?.hand;
  const canAct = !!myHand?.isMyTurn && state?.status === "playing";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") {
        setSelectedCardId(null);
        setFlipped(false);
        setRepairTarget(null);
      } else if (e.key === "r" || e.key === "R") {
        setFlipped((f) => !f);
      } else if (canAct && hand && /^[1-9]$/.test(e.key)) {
        const card = hand[Number(e.key) - 1];
        if (!card) return;
        setRepairTarget(null);
        setFlipped(false);
        setSelectedCardId((prev) => (prev === card._id ? null : card._id));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canAct, hand]);

  useGameSounds({
    log: logQuery,
    isMyTurn: canAct,
    remaining,
    status: state?.status,
    winningTeam: state?.roundResult?.winningTeam,
    myRole: myRole?.role ?? null,
  });

  // Loading
  if (
    room === undefined ||
    myPlayer === undefined ||
    state === undefined ||
    myHand === undefined ||
    myRole === undefined
  ) {
    return <CenterCard text={m.game_loading()} />;
  }
  if (!state || !myHand || !myRole) {
    return <CenterCard text={m.game_starting()} />;
  }

  const isHost = myPlayer?.isHost ?? false;
  const isMyTurn = myHand.isMyTurn && state.status === "playing";
  const rolesRevealed = state.status !== "playing";

  const selectedCard = myHand.hand.find((c) => c._id === selectedCardId) ?? null;
  const selectedKind: SelectedKind = selectedCard
    ? isPathCard(selectedCard.subtype)
      ? "place"
      : actionKind(selectedCard.subtype)
    : null;
  const boardMode: BoardMode =
    selectedKind === "place"
      ? "place"
      : selectedKind === "rockfall"
        ? "rockfall"
        : selectedKind === "map"
          ? "map"
          : "idle";

  // Only cells the held card really fits (server rules), none with a broken tool.
  const myBroken = state.players.find((p) => p._id === myRole.myPlayerId)?.brokenTools ?? [];
  const placeable =
    boardMode === "place" && selectedCard && myBroken.length === 0
      ? validCells(state.board, state.goals, selectedCard.subtype, flipped)
      : new Set<string>();
  const placeBlocked =
    boardMode !== "place"
      ? null
      : myBroken.length > 0
        ? "broken"
        : placeable.size === 0
          ? "nofit"
          : null;

  const peekedMap: Record<number, string> = {};
  for (const p of myRole.peekedGoals) peekedMap[p.index] = p.subtype;

  const targetMode = selectedKind === "broken" || selectedKind === "repair";
  const currentPlayer = state.players.find((p) => p._id === state.currentPlayerId);
  const currentPlayerName = currentPlayer?.nickname ?? "—";
  const turnSeconds = room?.settings.turnTimeLimitSeconds ?? 60;

  // Screen edges the HTML panels cover; the board frames itself in the rest.
  const insets = compact
    ? { top: 150, right: 0, bottom: 250, left: 0 }
    : { top: 100, right: 288, bottom: 236, left: 288 };

  const clearSelection = () => {
    setSelectedCardId(null);
    setFlipped(false);
    setRepairTarget(null);
  };

  const doPlay = async (move: Parameters<typeof playCard>[0]["move"]) => {
    try {
      await playCard({ sessionId, code: codeStr, move });
      clearSelection();
    } catch {
      play("error");
      setError(m.game_error_invalid_move());
    }
  };

  const handleSelect = (cardId: Id<"gameCards">) => {
    if (!isMyTurn) return;
    play("select");
    setRepairTarget(null);
    setFlipped(false);
    setSelectedCardId((prev) => (prev === cardId ? null : cardId));
  };

  const onTargetPlayer = (pid: Id<"players">) => {
    if (!selectedCard) return;
    if (selectedKind === "broken") {
      void doPlay({ kind: "broken", cardId: selectedCard._id, targetPlayerId: pid });
    } else if (selectedKind === "repair") {
      setRepairTarget(pid);
    }
  };

  const onPickRepairTool = (tool: Tool) => {
    if (!selectedCard || !repairTarget) return;
    void doPlay({ kind: "repair", cardId: selectedCard._id, targetPlayerId: repairTarget, tool });
  };

  return (
    <div className="fixed inset-0 z-20 overflow-hidden font-game text-[#f3e3c3]">
      <GameBackground />

      <div
        className="absolute inset-0 z-10 flex items-center justify-center"
        style={{ padding: `${insets.top}px ${insets.right}px ${insets.bottom}px ${insets.left}px` }}
      >
        <Board
          placements={state.board}
          goals={state.goals}
          peekedMap={peekedMap}
          mode={boardMode}
          placeable={placeable}
          ghost={
            selectedKind === "place" && selectedCard
              ? { subtype: selectedCard.subtype, flipped }
              : null
          }
          insets={insets}
          round={state.round}
          onPlace={(x, y) =>
            selectedCard && void doPlay({ kind: "place", cardId: selectedCard._id, x, y, flipped })
          }
          onRockfall={(x, y) =>
            selectedCard && void doPlay({ kind: "rockfall", cardId: selectedCard._id, x, y })
          }
          onMapPeek={(goalIndex) =>
            selectedCard && void doPlay({ kind: "map", cardId: selectedCard._id, goalIndex })
          }
        />
      </div>

      <GameHeader
        round={state.round}
        numberOfRounds={state.numberOfRounds}
        deckCount={state.deckCount}
        status={state.status}
        isMyTurn={isMyTurn}
        currentPlayerName={currentPlayerName}
        remaining={remaining}
        turnSeconds={turnSeconds}
        myRole={myRole.role}
        compact={compact}
      />

      <div
        className={
          compact
            ? "pointer-events-none absolute inset-x-0 top-[68px] z-20"
            : "custom-scroll pointer-events-none absolute left-6 top-[100px] z-20 max-h-[calc(100%-340px)] w-[256px] overflow-y-auto"
        }
      >
        <PlayersPanel
          players={state.players}
          currentPlayerId={state.currentPlayerId}
          myPlayerId={myRole.myPlayerId}
          myRole={myRole.role}
          rolesRevealed={rolesRevealed}
          targetMode={targetMode}
          isMyTurn={isMyTurn}
          repairTarget={repairTarget}
          timerFraction={Math.max(0, Math.min(1, remaining / turnSeconds))}
          compact={compact}
          onTargetPlayer={onTargetPlayer}
        />
      </div>

      {compact ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-[226px] z-20 flex justify-center">
          <LatestLogLine entry={log[0]} />
        </div>
      ) : (
        <div className="pointer-events-none absolute bottom-[250px] right-6 top-[100px] z-20 flex w-[256px] flex-col gap-4">
          <GoalsPanel goals={state.goals} peekedMap={peekedMap} />
          <LogPanel entries={log} />
        </div>
      )}

      {/* Error toast */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            role="alert"
            className="absolute bottom-[270px] left-1/2 z-30 -translate-x-1/2 rounded-[4px] border-2 border-[#0b0602] bg-[#b8392a] px-5 py-2 text-[20px] text-[#fff5e8] shadow-[0_4px_0_#0b0602]"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      <HandDock
        hand={myHand.hand}
        selectedCardId={selectedCardId}
        selectedKind={selectedKind}
        flipped={flipped}
        isMyTurn={isMyTurn}
        repairTarget={repairTarget}
        players={state.players}
        currentPlayerName={currentPlayerName}
        placeBlocked={placeBlocked}
        compact={compact}
        onSelect={handleSelect}
        onFlip={() => setFlipped((f) => !f)}
        onPass={() => selectedCard && void doPlay({ kind: "pass", cardId: selectedCard._id })}
        onCancel={clearSelection}
        onPickRepairTool={onPickRepairTool}
      />

      {/* Round end / finished overlays */}
      <AnimatePresence>
        {state.status === "round_end" && state.roundResult && (
          <RoundEndOverlay
            roundResult={state.roundResult}
            players={state.players}
            isHost={isHost}
            onContinue={() => void continueGame({ sessionId, code: codeStr })}
          />
        )}

        {state.status === "finished" && (
          <FinishedOverlay
            players={state.players}
            isHost={isHost}
            onReturn={() => void returnToLobby({ sessionId, code: codeStr })}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
