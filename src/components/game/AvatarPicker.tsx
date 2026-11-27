import { motion, AnimatePresence } from "framer-motion";
import { getAvatarUrl, AVATARS_COUNT } from "../../lib/avatar.js";

interface AvatarPickerProps {
  avatarId: number;
  onChange: (id: number) => void;
}

const Arrow = ({ flip }: { flip?: boolean }) => (
  <svg
    viewBox="0 0 16 16"
    width={20}
    height={20}
    shapeRendering="crispEdges"
    aria-hidden="true"
    style={flip ? { transform: "scaleX(-1)" } : undefined}
  >
    <path fill="currentColor" d="M10 2h2v2h-2zM8 4h2v2H8zM6 6h2v4H6zM8 10h2v2H8zM10 12h2v2h-2z" />
  </svg>
);

export function AvatarPicker({ avatarId, onChange }: AvatarPickerProps) {
  const prev = () => onChange(avatarId === 1 ? AVATARS_COUNT : avatarId - 1);
  const next = () => onChange(avatarId === AVATARS_COUNT ? 1 : avatarId + 1);

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={prev}
        aria-label="Previous avatar"
        className="mine-btn mine-btn-ghost min-h-11 px-2 pb-2 pt-2"
      >
        <Arrow />
      </button>

      <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[4px] border-2 border-[#0b0602] bg-[#3a230f] shadow-[inset_0_0_0_2px_#6b4220] sm:h-24 sm:w-24">
        <AnimatePresence mode="popLayout">
          <motion.img
            key={avatarId}
            initial={{ opacity: 0, scale: 0.6, y: 10 }}
            animate={{ opacity: 1, scale: 1.08, y: 0 }}
            exit={{ opacity: 0, scale: 0.6, y: -10 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            src={getAvatarUrl(avatarId)}
            alt={`Avatar ${avatarId}`}
            className="h-full w-full object-cover"
          />
        </AnimatePresence>
      </div>

      <button
        type="button"
        onClick={next}
        aria-label="Next avatar"
        className="mine-btn mine-btn-ghost min-h-11 px-2 pb-2 pt-2"
      >
        <Arrow flip />
      </button>
    </div>
  );
}
