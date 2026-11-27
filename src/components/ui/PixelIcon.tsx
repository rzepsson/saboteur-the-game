// 16×16 pixel icons drawn with crisp SVG paths, in the style of the textures.
// Most use currentColor; a few carry fixed accent colours (lantern glow, gold).

export type IconName =
  | "pickaxe"
  | "lantern"
  | "cart"
  | "map"
  | "rock"
  | "cards"
  | "crown"
  | "eye"
  | "eyeOff"
  | "rotate"
  | "trash"
  | "close"
  | "nugget"
  | "bomb"
  | "slash"
  | "sound"
  | "soundOff";

const SPEAKER = "M1 6h3v4H1zM4 5h2v6H4zM6 3h2v10H6z";

const PATHS: Record<IconName, { d: string; fill?: string }[]> = {
  sound: [{ d: `${SPEAKER}M10 6h1v4h-1zM12 4h1v8h-1zM14 2h1v12h-1z` }],
  soundOff: [
    { d: SPEAKER },
    {
      d: "M10 5h1v1h-1zM14 5h1v1h-1zM11 6h1v1h-1zM13 6h1v1h-1zM12 7h1v2h-1zM11 9h1v1h-1zM13 9h1v1h-1zM10 10h1v1h-1zM14 10h1v1h-1z",
      fill: "#e0533d",
    },
  ],
  pickaxe: [{ d: "M2 2h9v2H2zM11 3h2v2h-2zM13 5h1v2h-1zM1 4h2v2H1zM7 4h2v10H7z" }],
  lantern: [
    { d: "M6 1h4v1H6zM5 2h6v2H5zM5 4h1v8H5zM10 4h1v8h-1zM4 12h8v2H4z" },
    { d: "M7 6h2v4H7z", fill: "#f2b51f" },
  ],
  cart: [{ d: "M1 4h14v2H1zM2 6h12v5H2zM3 12h3v2H3zM10 12h3v2h-3z" }],
  map: [{ d: "M1 3h4v11H1zM6 2h4v11H6zM11 3h4v11h-4z" }],
  rock: [{ d: "M5 3h6v1H5zM3 4h10v2H3zM2 6h12v6H2zM3 12h10v1H3z" }],
  cards: [{ d: "M5 1h9v11H5zM2 4h2v9h9v2H2z" }],
  crown: [{ d: "M2 5h2v2H2zM7 3h2v2H7zM12 5h2v2h-2zM2 7h12v5H2zM2 13h12v2H2z" }],
  eye: [
    {
      d: "M5 4h6v1H5zM3 5h2v1H3zM11 5h2v1h-2zM1 6h2v4H1zM13 6h2v4h-2zM3 10h2v1H3zM11 10h2v1h-2zM5 11h6v1H5zM6 6h4v4H6z",
    },
  ],
  eyeOff: [
    {
      d: "M5 4h6v1H5zM3 5h2v1H3zM11 5h2v1h-2zM1 6h2v4H1zM13 6h2v4h-2zM3 10h2v1H3zM11 10h2v1h-2zM5 11h6v1H5z",
    },
    { d: "M1 1h2v2H1zM3 3h2v2H3zM5 5h2v2H5zM7 7h2v2H7zM9 9h2v2H9zM11 11h2v2h-2zM13 13h2v2h-2z" },
  ],
  rotate: [
    {
      d: "M2 4h9v2H2zM11 2h1v6h-1zM12 3h1v4h-1zM13 4h1v2h-1zM5 10h9v2H5zM4 8h1v6H4zM3 9h1v4H3zM2 10h1v2H2z",
    },
  ],
  trash: [
    { d: "M3 3h10v2H3zM6 1h4v2H6zM4 6h8v9H4z" },
    { d: "M6 8h1v5H6zM9 8h1v5H9z", fill: "#1c1007" },
  ],
  close: [
    {
      d: "M3 3h2v2H3zM5 5h2v2H5zM7 7h2v2H7zM9 9h2v2H9zM11 11h2v2h-2zM11 3h2v2h-2zM9 5h2v2H9zM5 9h2v2H5zM3 11h2v2H3z",
    },
  ],
  nugget: [
    { d: "M6 4h4v1H6zM4 5h8v2H4zM3 7h10v4H3zM4 11h8v1H4z", fill: "#f2b51f" },
    { d: "M5 6h2v1H5z", fill: "#fff3a0" },
  ],
  bomb: [
    { d: "M5 5h6v1H5zM4 6h8v6H4zM3 7h1v4H3zM12 7h1v4h-1zM5 12h6v1H5zM7 3h2v2H7zM9 2h2v1H9z" },
    { d: "M11 0h2v2h-2zM13 1h1v1h-1z", fill: "#ff9b3d" },
    { d: "M5 7h2v2H5z", fill: "#8e939a" },
  ],
  slash: [
    {
      d: "M1 14h2v1H1zM3 12h2v2H3zM5 10h2v2H5zM7 8h2v2H7zM9 6h2v2H9zM11 4h2v2h-2zM13 2h2v2h-2z",
      fill: "#e0533d",
    },
  ],
};

type Props = {
  name: IconName;
  size?: number;
  // Accessible name; omit for decorative icons.
  label?: string;
  className?: string;
};

export function PixelIcon({ name, size = 16, label, className }: Props) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {PATHS[name].map((p, i) => (
        <path key={i} d={p.d} fill={p.fill ?? "currentColor"} />
      ))}
    </svg>
  );
}

// A tool icon, crossed out in red when broken.
export function ToolIcon({
  tool,
  broken,
  size = 16,
  label,
}: {
  tool: "pickaxe" | "lantern" | "cart";
  broken?: boolean;
  size?: number;
  label?: string;
}) {
  return (
    <span className={`relative inline-flex ${broken ? "text-[#ff8f7d]" : "text-[#e6cfa6]"}`}>
      <PixelIcon name={tool} size={size} label={label} />
      {broken && <PixelIcon name="slash" size={size} className="absolute inset-0" />}
    </span>
  );
}
