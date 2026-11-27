import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation } from "convex/react";
import { motion } from "framer-motion";
import { api } from "../../convex/_generated/api.js";
import type { Id } from "../../convex/_generated/dataModel.js";
import { LobbySettings } from "../components/lobby/LobbySettings.js";
import { LobbyStage } from "../components/lobby/LobbyStage.js";
import { RoomCodePanel } from "../components/lobby/RoomCodePanel.js";
import { LanguageSwitcher } from "../components/LanguageSwitcher.js";
import { SoundToggle } from "../components/SoundToggle.js";
import { useTranslation } from "../lib/locale.js";
import { getSessionId } from "../lib/session.js";
import { play, useAmbience } from "../lib/sound.js";

const HEARTBEAT_INTERVAL_MS = 10_000;

export default function LobbyPage() {
  const m = useTranslation();
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const sessionId = useRef(getSessionId()).current;

  // M2: no cast — Convex infers the return type directly from the query definition
  const room = useQuery(api.rooms.get, { code: code ?? "" });
  // C1 fix: getMyPlayer returns only our own identity — sessionId stays on the client,
  // never broadcast to other subscribers via the get query
  const myPlayer = useQuery(api.rooms.getMyPlayer, { code: code ?? "", sessionId });

  const leaveRoom = useMutation(api.rooms.leave);
  const sendHeartbeat = useMutation(api.rooms.heartbeat);
  const kickPlayer = useMutation(api.rooms.kickPlayer);
  const transferHost = useMutation(api.rooms.transferHost);
  const startGame = useMutation(api.games.startGame);
  const addBot = useMutation(api.rooms.addBot);

  const [kickingPlayer, setKickingPlayer] = useState<Id<"players"> | null>(null);
  const [transferringTo, setTransferringTo] = useState<Id<"players"> | null>(null);
  const [starting, setStarting] = useState(false);

  const isHost = myPlayer?.isHost ?? false;
  const playerCount = room?.players.length ?? 0;
  const canStart = isHost && playerCount >= 3;
  const roomId = room?._id;

  /* Track if the user was ever in this room (to distinguish link visits from kicks) */
  const wasEverInRoom = useRef(false);
  useEffect(() => {
    if (myPlayer !== undefined && myPlayer !== null) {
      wasEverInRoom.current = true;
    }
  }, [myPlayer]);

  /* Redirect when player is absent from the room:
   * - never was here (direct link visit) → send to join form with pre-filled code
   * - was here but disappeared (kicked / host cleanup) → send to home */
  useEffect(() => {
    if (room === undefined || room === null) return;
    if (myPlayer === undefined) return; // still loading identity
    if (myPlayer !== null) return; // still in room
    if (wasEverInRoom.current) {
      void navigate("/", { replace: true });
    } else {
      void navigate(`/?code=${room.code}`, { replace: true });
    }
  }, [room, myPlayer, navigate]);

  /* Periodic keep-alive — cron removes players after 45 s of silence */
  useEffect(() => {
    if (!roomId) return;
    const id = setInterval(() => {
      void sendHeartbeat({ sessionId, roomId });
    }, HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(id);
  }, [roomId, sendHeartbeat, sessionId]);

  /* When the host starts the game, every client moves to the game page */
  useEffect(() => {
    if (room && room.status === "playing") {
      play("start");
      void navigate(`/game/${room.code}`, { replace: true });
    }
  }, [room, navigate]);

  useAmbience();

  /* A pop when someone sits down at the fire, a lower one when they leave */
  const seenCount = useRef<number | null>(null);
  useEffect(() => {
    if (room === undefined || room === null) return;
    const count = room.players.length;
    if (seenCount.current !== null && count !== seenCount.current)
      play(count > seenCount.current ? "join" : "leave");
    seenCount.current = count;
  }, [room]);

  const [addingBot, setAddingBot] = useState(false);
  const handleAddBot = () => {
    if (!room || addingBot) return;
    setAddingBot(true);
    addBot({ sessionId, roomId: room._id })
      .catch(console.error)
      .finally(() => setAddingBot(false));
  };

  const handleStart = () => {
    if (!canStart || starting) return;
    setStarting(true);
    startGame({ sessionId, code: room?.code ?? "" })
      .catch(console.error)
      .finally(() => setStarting(false));
  };

  const handleLeave = async () => {
    if (room) {
      await leaveRoom({ sessionId, roomId: room._id });
    }
    void navigate("/");
  };

  // C1 fix: target identified by document _id, not sessionId
  const handleKick = (targetPlayerId: Id<"players">) => {
    if (!room || kickingPlayer) return;
    setKickingPlayer(targetPlayerId);
    kickPlayer({ sessionId, roomId: room._id, targetPlayerId })
      .catch(console.error)
      .finally(() => setKickingPlayer(null));
  };

  const handleTransferHost = (targetPlayerId: Id<"players">) => {
    if (!room || transferringTo) return;
    setTransferringTo(targetPlayerId);
    transferHost({ sessionId, roomId: room._id, targetPlayerId })
      .catch(console.error)
      .finally(() => setTransferringTo(null));
  };

  /* ── Loading ── */
  if (room === undefined) {
    return (
      <div className="relative h-svh flex items-center justify-center font-game">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="relative z-10 bg-[#ede0c0] border-4 border-[#5a360a] rounded-xl shadow-[8px_8px_0_rgba(0,0,0,0.6)] px-10 py-8 text-center"
        >
          <p className="text-[#1e0e04] font-bold text-3xl sm:text-4xl tracking-widest">
            {m.lobby_loading()}
          </p>
        </motion.div>
      </div>
    );
  }

  /* ── Room not found ── */
  if (room === null) {
    return (
      <div className="relative h-svh flex flex-col items-center justify-center gap-8 font-game px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="relative z-10 text-center flex flex-col items-center gap-6 bg-[#ede0c0] border-4 border-[#5a360a] rounded-xl shadow-[8px_8px_0_rgba(0,0,0,0.6)] px-10 py-10"
        >
          <p className="text-4xl sm:text-5xl font-game font-bold text-[#1e0e04]">
            {m.lobby_not_found_title()}
          </p>
          <Link
            to="/"
            className="px-8 py-4 bg-[#22c55e] text-white font-bold text-xl sm:text-2xl rounded-xl border-4 border-[#14532d] shadow-[0px_6px_0px_#166534] hover:shadow-[0px_4px_0px_#166534] hover:translate-y-0.5 transition-all uppercase tracking-widest"
          >
            {m.lobby_return_home()}
          </Link>
        </motion.div>
      </div>
    );
  }

  const sceneLabels = {
    you: m.lobby_you_badge(),
    host: m.lobby_host_badge(),
    bot: m.lobby_bot_badge(),
    freeSeat: m.lobby_free_seat(),
    addBot: m.lobby_add_bot(),
    makeHost: m.lobby_make_host(),
    kick: m.lobby_kick(),
    confirm: m.lobby_confirm_action(),
  };
  const roomFull = playerCount >= room.settings.maxPlayers;

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#0b0602] font-game text-[#f3e3c3] lg:flex-row">
      <section
        aria-label={m.lobby_scene_subtitle()}
        className="relative h-[44svh] shrink-0 lg:h-auto lg:min-w-0 lg:flex-1"
      >
        <LobbyStage
          players={room.players}
          myPlayerId={myPlayer?._id ?? null}
          maxPlayers={room.settings.maxPlayers}
          isHost={isHost}
          labels={sceneLabels}
          onMakeHost={(id) => !transferringTo && handleTransferHost(id)}
          onKick={(id) => !kickingPlayer && handleKick(id)}
          onAddBot={isHost && !roomFull ? handleAddBot : undefined}
        />
        <div className="pointer-events-none absolute left-4 top-3 flex flex-col gap-1 lg:left-8 lg:top-6">
          <span className="text-[40px] leading-none text-[#f2b51f] lg:text-[48px]">Saboteur</span>
          <span className="hidden text-[16px] text-[#c9ad85] sm:inline lg:text-[20px]">
            {m.lobby_scene_subtitle()} ({playerCount}/{room.settings.maxPlayers})
          </span>
        </div>
        <div className="absolute right-3 top-3 flex items-center gap-2 lg:right-6 lg:top-6">
          <SoundToggle />
          <LanguageSwitcher floating={false} />
        </div>
        {isHost && (
          <button
            type="button"
            className="mine-btn mine-btn-wood absolute bottom-3 left-3 min-h-11 px-3.5 pb-2.5 pt-2 text-[20px] lg:bottom-6 lg:left-8"
            onClick={handleAddBot}
            disabled={roomFull || addingBot}
          >
            <span aria-hidden="true" className="text-[24px] leading-none">
              +
            </span>
            {m.lobby_add_bot()}
          </button>
        )}
      </section>

      <motion.aside
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="mine-panel custom-scroll m-3 mt-0 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5 lg:m-0 lg:w-[440px] lg:flex-none lg:rounded-none lg:p-7 [@media(max-height:800px)]:gap-3 lg:[@media(max-height:800px)]:p-5"
      >
        <RoomCodePanel
          code={room.code}
          onLeave={() => void handleLeave()}
          leaveLabel={m.lobby_leave_button()}
        />
        <div className="h-0.5 shrink-0 bg-[#4a2c12]" />
        <LobbySettings room={room} isHost={isHost} sessionId={sessionId} />

        <div className="mt-auto flex flex-col gap-2 pt-1">
          {isHost ? (
            <>
              {!canStart && (
                <p className="m-0 text-center text-[20px] text-[#ff9b3d]">
                  {m.lobby_min_players_hint()}
                </p>
              )}
              <button
                type="button"
                className="mine-btn mine-btn-gold min-h-14 text-[28px]"
                disabled={!canStart || starting}
                onClick={handleStart}
              >
                {starting ? m.game_starting() : m.lobby_start_button()}
                <svg
                  viewBox="0 0 16 16"
                  width="22"
                  height="22"
                  shapeRendering="crispEdges"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M4 2h2v12H4zM6 3h2v10H6zM8 4h2v8H8zM10 5h2v6h-2zM12 7h1v2h-1z"
                  />
                </svg>
              </button>
            </>
          ) : (
            <p className="m-0 rounded-[4px] border-2 border-dashed border-[#6b4220] px-4 py-3 text-center text-[24px] text-[#c9ad85]">
              {m.lobby_waiting_label()}
            </p>
          )}
        </div>
      </motion.aside>
    </div>
  );
}
