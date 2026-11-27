import { motion } from "framer-motion";
import type { ReactNode } from "react";

// Dimmed backdrop + framed panel shared by the round-end and game-over screens.
export function Overlay({ children, label }: { children: ReactNode; label: string }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-40 flex items-center justify-center bg-[#0b0602]/75 p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
        className="mine-panel custom-scroll flex max-h-[90svh] w-full max-w-xl flex-col items-center gap-4 overflow-y-auto px-6 py-7 text-center text-[#f3e3c3] sm:px-8"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
