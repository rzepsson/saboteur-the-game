import { locales } from "../paraglide/runtime.js";
import { useLocale } from "../lib/locale.js";

// Floats in the top-right corner by default; pages with their own chrome
// (lobby, game) place it inline with `floating={false}`.
export function LanguageSwitcher({ floating = true }: { floating?: boolean }) {
  const { locale, setLocale } = useLocale();

  return (
    <div
      className={floating ? "fixed top-3 right-3 sm:top-4 sm:right-4 z-50 font-game" : "font-game"}
    >
      <div className="flex overflow-hidden rounded-[4px] border-2 border-[#0b0602] bg-[#2a180a] shadow-[inset_0_0_0_2px_#4a2c12,0_4px_0_#0b0602]">
        {locales.map((lang) => (
          <button
            key={lang}
            type="button"
            onClick={() => setLocale(lang)}
            aria-pressed={locale === lang}
            className={[
              "min-h-10 cursor-pointer px-3 pb-1.5 pt-1 text-[18px] uppercase tracking-[0.12em] transition-colors",
              locale === lang
                ? "bg-[#f2b51f] text-[#1c1007]"
                : "text-[#c9ad85] hover:text-[#f3e3c3]",
            ].join(" ")}
          >
            {lang}
          </button>
        ))}
      </div>
    </div>
  );
}
