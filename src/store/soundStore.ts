import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SoundStore {
  muted: boolean;
  toggleMuted: () => void;
}

// Remembered per browser, like the nickname and avatar.
export const useSoundStore = create<SoundStore>()(
  persist(
    (set) => ({
      muted: false,
      toggleMuted: () => set((s) => ({ muted: !s.muted })),
    }),
    { name: "saboteur-sound" },
  ),
);
