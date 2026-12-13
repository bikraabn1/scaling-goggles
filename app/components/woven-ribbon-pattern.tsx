import type { CSSProperties } from "react";

type Pt = readonly [number, number];
type Bezier = readonly [Pt, Pt, Pt, Pt];

interface RibbonSpec {
  a: Bezier;
  b: Bezier;
  steps: number;
}

const WOVEN_RIBBONS: readonly RibbonSpec[] = [
  // Broad full-bleed base fans
  {
    a: [[-80, -80], [260, -100], [640, -80], [1080, -40]],
    b: [[-80, 620], [280, 520], [660, 480], [1080, 560]],
    steps: 13,
  },
  {
    a: [[-80, 460], [280, 420], [660, 440], [1080, 480]],
    b: [[-80, 1080], [280, 1060], [680, 1080], [1080, 1080]],
    steps: 13,
  },
  // Upper-left wide bowl & fan into (145, 345)
  {
    a: [[-40, -30], [180, 110], [410, 115], [640, 35]],
    b: [[60, 245], [255, 285], [465, 265], [680, 180]],
    steps: 6,
  },
  {
    a: [[-40, 95], [25, 155], [90, 235], [145, 345]],
    b: [[-40, 385], [25, 365], [85, 355], [145, 345]],
    steps: 6,
  },
  // Center diagonal wedge & lower-center wide plume
  {
    a: [[360, 445], [470, 490], [575, 550], [670, 620]],
    b: [[235, 525], [350, 625], [465, 720], [585, 810]],
    steps: 6,
  },
  {
    a: [[365, 595], [405, 745], [470, 900], [560, 1040]],
    b: [[555, 675], [605, 805], [680, 925], [785, 1040]],
    steps: 6,
  },
  // Bottom-right sweeping wave
  {
    a: [[645, 885], [780, 875], [915, 815], [1040, 735]],
    b: [[735, 1040], [855, 1015], [955, 970], [1040, 915]],
    steps: 5,
  },
  // Left cascading ribbon & bottom-left plume
  {
    a: [[145, 345], [115, 515], [50, 680], [-40, 825]],
    b: [[275, 490], [210, 630], [125, 765], [25, 905]],
    steps: 6,
  },
  {
    a: [[245, 625], [160, 765], [150, 905], [185, 1040]],
    b: [[355, 795], [415, 890], [485, 970], [565, 1040]],
    steps: 6,
  },
  // Center double-arch ribbons from (145, 345)
  {
    a: [[145, 345], [315, 320], [495, 370], [650, 515]],
    b: [[275, 490], [395, 470], [520, 480], [650, 515]],
    steps: 6,
  },
  {
    a: [[145, 345], [315, 200], [555, 200], [740, 345]],
    b: [[145, 345], [335, 295], [545, 330], [730, 455]],
    steps: 6,
  },
  // Right-side main vertical S-stream & top-right plume
  {
    a: [[555, -40], [695, 190], [665, 485], [855, 790]],
    b: [[785, -40], [875, 175], [805, 455], [995, 775]],
    steps: 7,
  },
  {
    a: [[815, -40], [795, 135], [875, 285], [1040, 410]],
    b: [[1040, -40], [985, 115], [1000, 240], [1040, 315]],
    steps: 5,
  },
];

function lerpPt(p: Pt, q: Pt, t: number): Pt {
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
}

function fmt(n: number): string {
  return n.toFixed(1);
}

const WOVEN_RIBBON_PATHS = WOVEN_RIBBONS.map(({ a, b, steps }) => {
  const outline = `M${fmt(a[0][0])},${fmt(a[0][1])} C${fmt(a[1][0])},${fmt(a[1][1])} ${fmt(a[2][0])},${fmt(a[2][1])} ${fmt(a[3][0])},${fmt(a[3][1])} L${fmt(b[3][0])},${fmt(b[3][1])} C${fmt(b[2][0])},${fmt(b[2][1])} ${fmt(b[1][0])},${fmt(b[1][1])} ${fmt(b[0][0])},${fmt(b[0][1])} Z`;
  const lines: string[] = [];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const p0 = lerpPt(a[0], b[0], t);
    const p1 = lerpPt(a[1], b[1], t);
    const p2 = lerpPt(a[2], b[2], t);
    const p3 = lerpPt(a[3], b[3], t);
    lines.push(
      `M${fmt(p0[0])},${fmt(p0[1])} C${fmt(p1[0])},${fmt(p1[1])} ${fmt(p2[0])},${fmt(p2[1])} ${fmt(p3[0])},${fmt(p3[1])}`
    );
  }
  return { outline, inner: lines.join(" ") };
});

function buildSvgDataUri(fillColor: string, strokeColor: string): string {
  const body = WOVEN_RIBBON_PATHS.map(
    (ribbon) =>
      `<path d="${ribbon.outline}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="0.52" stroke-linejoin="round"/><path d="${ribbon.inner}" fill="none" stroke="${strokeColor}" stroke-width="0.4"/>`
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice"><rect width="1000" height="1000" fill="${fillColor}"/>${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const NAVY_LIGHT_URI = buildSvgDataUri("#092053", "rgba(212,222,242,0.07)");
const NAVY_DARK_URI = buildSvgDataUri("#071942", "rgba(212,222,242,0.065)");
const SURFACE_LIGHT_URI = buildSvgDataUri("#f7f9fc", "rgba(9,32,83,0.065)");
const SURFACE_DARK_URI = buildSvgDataUri("#06122e", "rgba(168,184,216,0.065)");

export function WovenRibbonPattern({ variant }: { variant: "navy" | "surface" }) {
  const style = (
    variant === "navy"
      ? { "--lh-img-light": NAVY_LIGHT_URI, "--lh-img-dark": NAVY_DARK_URI }
      : { "--lh-img-light": SURFACE_LIGHT_URI, "--lh-img-dark": SURFACE_DARK_URI }
  ) as CSSProperties;

  return (
    <div
      data-testid="lh-woven-pattern"
      aria-hidden="true"
      className="lh-woven-bg pointer-events-none absolute inset-0 -z-10 h-full w-full select-none"
      style={style}
    />
  );
}
