import { useSoundStore } from "../store/soundStore.js";
import { useTranslation } from "../lib/locale.js";
import { PixelIcon } from "./ui/PixelIcon.js";

// Speaker button that mutes and unmutes every sound (the M key does the same).
export function SoundToggle() {
  const m = useTranslation();
  const { muted, toggleMuted } = useSoundStore();
  const label = muted ? m.sound_unmute() : m.sound_mute();
  return (
    <button
      type="button"
      className="mine-chip pointer-events-auto min-w-10 cursor-pointer justify-center"
      onClick={toggleMuted}
      aria-pressed={muted}
      aria-label={label}
      title={`${label} (M)`}
    >
      <PixelIcon
        name={muted ? "soundOff" : "sound"}
        size={18}
        className={muted ? "text-[#a88e69]" : "text-[#e6cfa6]"}
      />
    </button>
  );
}
