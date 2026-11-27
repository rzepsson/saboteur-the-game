import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api.js";
import { useTranslation } from "../lib/locale.js";
import * as messages from "../paraglide/messages.js";
import { useLobbyStore } from "../store/lobbyStore.js";
import { getSessionId } from "../lib/session.js";
import { errorCode } from "../lib/errors.js";
import { AvatarPicker } from "./game/AvatarPicker.js";

type Tab = "create" | "join";

function errorToMessage(err: unknown): string {
  switch (errorCode(err)) {
    case "ROOM_NOT_FOUND":
      return messages.panel_error_not_found();
    case "ROOM_FULL":
      return messages.panel_error_full();
    case "GAME_ALREADY_STARTED":
      return messages.panel_error_started();
    case "RATE_LIMITED":
      return messages.panel_error_rate_limited();
    default:
      return messages.panel_error_generic();
  }
}

export default function GamePanel() {
  const m = useTranslation();
  const navigate = useNavigate();

  const [searchParams] = useSearchParams();
  const initialCode = (searchParams.get("code") ?? "").toUpperCase();

  const { nickname, avatarId, setNickname, setAvatarId } = useLobbyStore();
  const [tab, setTab] = useState<Tab>(initialCode ? "join" : "create");
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const createRoom = useMutation(api.rooms.create);
  const joinRoom = useMutation(api.rooms.join);

  const handleAction = async () => {
    setError(null);

    if (!nickname.trim()) {
      setError(m.panel_nickname_required());
      return;
    }

    if (tab === "join" && !code.trim()) {
      setError(m.panel_code_required());
      return;
    }

    setLoading(true);
    try {
      const sessionId = getSessionId();

      if (tab === "create") {
        const result = await createRoom({ sessionId, nickname: nickname.trim(), avatarId });
        void navigate(`/lobby/${result.code}`);
      } else {
        const result = await joinRoom({ sessionId, nickname: nickname.trim(), avatarId, code });
        void navigate(`/lobby/${result.code}`);
      }
    } catch (err) {
      setError(errorToMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const field =
    "w-full rounded-[4px] border-2 border-[#0b0602] bg-[#120903] text-[#f3e3c3] placeholder-[#a88e69] shadow-[inset_0_0_0_2px_#4a2c12] outline-none transition-shadow focus:shadow-[inset_0_0_0_2px_#f2b51f]";

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mine-panel flex shrink-0 flex-col gap-4 p-5 font-game sm:p-6"
    >
      <div className="grid grid-cols-2 gap-1.5" role="tablist">
        {(["create", "join"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            aria-pressed={tab === t}
            className="mine-seg text-[22px] uppercase tracking-[0.1em]"
            onClick={() => {
              setTab(t);
              setError(null);
            }}
          >
            {t === "create" ? m.panel_create_tab() : m.panel_join_tab()}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <AvatarPicker avatarId={avatarId} onChange={setAvatarId} />
        <input
          type="text"
          value={nickname}
          onChange={(e) => {
            setNickname(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void handleAction();
          }}
          placeholder={m.panel_nickname_placeholder()}
          aria-label={m.panel_nickname_placeholder()}
          maxLength={20}
          className={`${field} min-w-0 flex-1 basis-[220px] px-4 py-3 text-[28px]`}
        />
      </div>

      <AnimatePresence initial={false}>
        {tab === "join" && (
          <motion.div
            key="code-wrap"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden" }}
          >
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleAction();
              }}
              placeholder={m.panel_room_code_placeholder()}
              aria-label={m.panel_room_code_placeholder()}
              maxLength={6}
              className={`${field} px-4 py-3 text-center text-[36px] uppercase tracking-[0.4em]`}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {error && (
          <motion.p
            key="error"
            role="alert"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="m-0 rounded-[4px] border-2 border-[#0b0602] bg-[#3a120c] px-4 py-2 text-center text-[20px] text-[#ff8f7d] shadow-[inset_0_0_0_2px_#e0533d]"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => void handleAction()}
        disabled={loading}
        className="mine-btn mine-btn-gold min-h-16 w-full text-[30px] uppercase tracking-[0.1em]"
      >
        {tab === "create" ? m.panel_create_button() : m.panel_join_button()}
      </button>
    </motion.section>
  );
}
