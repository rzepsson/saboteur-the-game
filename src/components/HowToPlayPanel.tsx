import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "../lib/locale.js";

type TipDef = {
  titleFn: () => string;
  descFn: () => string;
  step: number;
};

const PixelChevronLeft = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M16 4h-2v2h-2v2h-2v2H8v4h2v2h2v2h2v2h2v-2h-2v-2h-2v-2h-2v-4h2V8h2V6h2z" />
  </svg>
);

const PixelChevronRight = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M8 4h2v2h2v2h2v2h2v4h-2v2h-2v2h-2v2H8v-2h2v-2h2v-2h2v-4h-2V8h-2V6H8z" />
  </svg>
);

export default function HowToPlayPanel() {
  const m = useTranslation();
  const [current, setCurrent] = useState(0);

  // TIPS lives inside the component so lambdas close over the reactive `m` from useTranslation
  const TIPS: TipDef[] = [
    { titleFn: () => m.tip_1_title(), descFn: () => m.tip_1_desc(), step: 1 },
    { titleFn: () => m.tip_2_title(), descFn: () => m.tip_2_desc(), step: 2 },
    { titleFn: () => m.tip_3_title(), descFn: () => m.tip_3_desc(), step: 3 },
  ];

  const tip = TIPS[current];

  /* Reset auto-advance timer whenever user manually navigates */
  useEffect(() => {
    const id = setInterval(() => setCurrent((c) => (c + 1) % TIPS.length), 5000);
    return () => clearInterval(id);
  }, [current]);

  const navButton = "mine-btn mine-btn-wood min-h-11 px-2.5 pb-2 pt-2";

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
      className="mine-panel flex shrink-0 flex-col gap-3 p-5 font-game sm:p-6"
      aria-roledescription="carousel"
    >
      <h2 className="mine-label m-0 font-normal">{m.how_to_play_title()}</h2>

      <div className="min-h-[120px]" aria-live="polite">
        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            className="flex flex-col gap-1.5"
          >
            <p className="m-0 text-[16px] uppercase tracking-[0.12em] text-[#f2b51f]">
              {m.tip_step_prefix()} {tip.step}
            </p>
            <h3 className="m-0 text-[28px] font-normal leading-tight text-[#f3e3c3]">
              {tip.titleFn()}
            </h3>
            <p className="m-0 text-[20px] leading-snug text-[#c9ad85]">{tip.descFn()}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setCurrent((c) => Math.max(0, c - 1))}
          disabled={current === 0}
          aria-label="Previous tip"
          className={navButton}
        >
          <PixelChevronLeft className="h-5 w-5" />
        </button>
        <div className="flex flex-1 items-center justify-center gap-2">
          {TIPS.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCurrent(i)}
              aria-label={`Go to tip ${i + 1}`}
              aria-current={i === current}
              className="h-3 cursor-pointer border-2 border-[#0b0602] transition-[width] duration-200"
              style={{
                width: i === current ? 32 : 14,
                background: i === current ? "#f2b51f" : "#4a2c12",
              }}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setCurrent((c) => Math.min(TIPS.length - 1, c + 1))}
          disabled={current === TIPS.length - 1}
          aria-label="Next tip"
          className={navButton}
        >
          <PixelChevronRight className="h-5 w-5" />
        </button>
      </div>
    </motion.section>
  );
}
