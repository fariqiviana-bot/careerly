import React from "react";

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildPolygonClip(
  variant: "hero" | "footer",
  offset: number,
  extraJagged = false
): string {
  const W = 1412;
  const H = variant === "hero" ? 1210 : 760;
  const r = seededRandom(variant === "hero" ? 7 : 13);
  const amp = variant === "hero" ? 22 : 20;
  const detail = 12;
  const steps = Math.ceil(W / detail);

  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const x = Math.min(W, i * detail);
    const t = x / W;
    const base =
      variant === "hero"
        ? 860 +
          120 * Math.sin(t * Math.PI) -
          170 * Math.exp(-Math.pow((t - 0.08) / 0.08, 2)) -
          210 * Math.exp(-Math.pow((t - 0.93) / 0.07, 2)) +
          40 * Math.sin(t * 19)
        : 380 +
          45 * Math.sin(t * Math.PI * 2.2 + 1) +
          40 * Math.exp(-Math.pow((t - 0.5) / 0.14, 2)) +
          22 * Math.sin(t * 23) -
          70 * Math.exp(-Math.pow((t - 0.1) / 0.07, 2)) -
          230 * Math.exp(-Math.pow((t - 0.85) / 0.09, 2));

    const noise = (r() - 0.5) * amp;
    const fringeBump = extraJagged ? 6 + (i % 3) * 3 : 0;
    const y = Math.max(0, Math.min(H, base + noise + offset + fringeBump));
    pts.push([(x / W) * 100, (y / H) * 100]);
  }

  const poly: Array<[number, number]> = [
    [0, 0],
    ...pts,
    [100, 0],
  ];

  return `polygon(${poly.map(([px, py]) => `${px.toFixed(2)}% ${py.toFixed(2)}%`).join(",")})`;
}

export const HERO_SKY_CLIP = buildPolygonClip("hero", 0, false);
export const HERO_FRINGE_CLIP = buildPolygonClip("hero", 6, true);
export const FOOTER_TOP_CLIP = buildPolygonClip("footer", 0, false);
export const FOOTER_FRINGE_CLIP = buildPolygonClip("footer", 6, true);

export function TornLayer({
  variant,
  children,
  topClassName,
  topStyle,
}: {
  variant: "hero" | "footer";
  children?: React.ReactNode;
  topClassName?: string;
  topStyle?: React.CSSProperties;
}) {
  const fringeClip = variant === "hero" ? HERO_FRINGE_CLIP : FOOTER_FRINGE_CLIP;
  const topClip = variant === "hero" ? HERO_SKY_CLIP : FOOTER_TOP_CLIP;

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[#FBF7EE]"
        style={{
          clipPath: fringeClip,
          filter: variant === "hero" ? "drop-shadow(0 6px 10px rgba(30,45,35,.26))" : undefined,
        }}
      />
      <div
        aria-hidden
        className={topClassName}
        style={{
          clipPath: topClip,
          ...topStyle,
        }}
      >
        {children}
      </div>
    </>
  );
}