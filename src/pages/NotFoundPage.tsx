import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useTranslation } from "../lib/locale.js";

export default function NotFoundPage() {
  const m = useTranslation();
  return (
    <div className="flex h-svh flex-col items-center justify-center px-4 font-game">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="mine-panel flex flex-col items-center gap-5 px-10 py-10 text-center"
      >
        <p className="m-0 text-[96px] leading-none text-[#f2b51f]">404</p>
        <p className="m-0 text-[36px] text-[#f3e3c3]">{m.not_found_title()}</p>
        <Link to="/" className="mine-btn mine-btn-gold text-[24px] no-underline">
          {m.not_found_back()}
        </Link>
      </motion.div>
    </div>
  );
}
