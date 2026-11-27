import { m } from "../paraglide/messages.js";
import { useLocale } from "../lib/locale.js";

export default function Footer() {
  useLocale();

  return <p className="m-0 font-game text-[16px] text-[#a88e69]">{m.footer_fan_note()}</p>;
}
