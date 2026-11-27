import { lazy, Suspense } from "react";
import { motion } from "framer-motion";
import GamePanel from "../components/GamePanel.js";
import HowToPlayPanel from "../components/HowToPlayPanel.js";
import Footer from "../components/Footer.js";
import { FallbackOnError } from "../components/FallbackOnError.js";
import { SaboteurLogo } from "../components/game/SaboteurLogo.js";
import { useTranslation } from "../lib/locale.js";
import { supportsWebGL } from "../lib/webgl.js";
import { useAmbience } from "../lib/sound.js";

const HomeScene3D = lazy(() => import("../components/board3d/HomeScene3D.js"));

// First screen: the campfire scene fills the window (dwarves at work on the
// right), the create/join form and the short how-to sit in a column on the left.
export default function HomePage() {
  useTranslation(); // subscribes to locale changes so child m.*() calls re-render
  useAmbience();

  return (
    <div className="relative min-h-svh font-game text-[#f3e3c3] lg:h-svh">
      <div className="fixed inset-0" aria-hidden="true">
        {supportsWebGL() && (
          <FallbackOnError fallback={null} label="Home scene">
            <Suspense fallback={null}>
              <HomeScene3D />
            </Suspense>
          </FallbackOnError>
        )}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,6,2,0.92)_0%,rgba(11,6,2,0.75)_38%,rgba(11,6,2,0.1)_70%)] max-lg:bg-[rgba(11,6,2,0.7)]" />
      </div>

      <div className="relative z-10 flex min-h-svh w-full flex-col gap-5 px-4 pb-4 pt-6 sm:px-6 lg:h-svh lg:w-[min(600px,48vw)] lg:overflow-y-auto lg:px-10 lg:pt-10 custom-scroll">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="shrink-0"
        >
          <SaboteurLogo />
        </motion.div>

        <GamePanel />
        <HowToPlayPanel />

        <div className="mt-auto shrink-0 pt-2">
          <Footer />
        </div>
      </div>
    </div>
  );
}
