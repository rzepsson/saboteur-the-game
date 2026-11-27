import { GameBackground } from "./GameBackground.js";

// Full-screen centred panel used for loading / starting states.
export function CenterCard({ text }: { text: string }) {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center overflow-hidden font-game">
      <GameBackground />
      <div className="mine-panel relative z-10 px-10 py-8 text-center" role="status">
        <p className="m-0 text-[32px] text-[#f3e3c3]">{text}</p>
      </div>
    </div>
  );
}
