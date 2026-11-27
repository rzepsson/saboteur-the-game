import { useEffect, useState } from "react";
import { useTranslation } from "../../lib/locale.js";

async function copyToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const el = document.createElement("textarea");
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    document.body.removeChild(el);
  }
}

// Room code as big letter tiles, with copy-link (the way most people invite
// friends) and copy-code buttons.
export function RoomCodePanel({
  code,
  onLeave,
  leaveLabel,
}: {
  code: string;
  onLeave: () => void;
  leaveLabel: string;
}) {
  const m = useTranslation();
  const [copied, setCopied] = useState<"link" | "code" | null>(null);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const copy = async (what: "link" | "code") => {
    await copyToClipboard(what === "link" ? `${window.location.origin}/lobby/${code}` : code);
    setCopied(what);
  };

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="mine-label m-0 font-normal">{m.lobby_code_label()}</h2>
        <button
          type="button"
          className="mine-btn mine-btn-ghost min-h-10 px-3 pb-2 pt-1.5 text-[18px]"
          onClick={onLeave}
        >
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M2 1h8v2H4v10h6v2H2zM9 7h4v2H9zM12 5h1v6h-1zM13 6h1v4h-1z"
            />
          </svg>
          {leaveLabel}
        </button>
      </div>
      <div className="flex gap-2" aria-label={code}>
        {code.split("").map((ch, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="flex h-[52px] w-11 items-center justify-center rounded-[4px] border-2 border-[#0b0602] bg-[#f3e3c3] text-[40px] leading-none text-[#1c1007]"
            style={{ boxShadow: "inset 0 -4px 0 #c9ad85" }}
          >
            {ch}
          </span>
        ))}
      </div>
      <div className="flex gap-2.5">
        <button
          type="button"
          className="mine-btn mine-btn-wood min-h-11 flex-1 pb-2.5 pt-2 text-[20px]"
          onClick={() => void copy("link")}
        >
          <svg
            viewBox="0 0 16 16"
            width="18"
            height="18"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <path fill="currentColor" d="M2 6h2v6h6v2H2zM6 2h8v8H6z" />
          </svg>
          {copied === "link" ? m.lobby_copied() : m.lobby_copy_link()}
        </button>
        <button
          type="button"
          className="mine-btn mine-btn-ghost min-h-11 pb-2.5 pt-2 text-[20px]"
          onClick={() => void copy("code")}
        >
          {copied === "code" ? m.lobby_copied() : m.lobby_copy_code()}
        </button>
      </div>
      <p className="m-0 text-[16px] leading-tight text-[#a88e69] [@media(max-height:800px)]:hidden">
        {m.lobby_link_hint()}
      </p>
    </section>
  );
}
