// Word (.docx) dan olingan hujjat matnidagi inline ranglar (style="color:#1F3864" ...) tungi mavzuda
// to'q fonda ko'rinmay qoladi. Har bir rang yoniga uning tungi muqobili CSS o'zgaruvchisi sifatida yoziladi:
//   color:#1F3864          -> color:#1F3864;--dkc:#7d9be8
//   background:#DEEAF6     -> background:#DEEAF6;--dkb:#17263f
//   border:1px solid #9CC2E5 -> ...;--dkbr:#2c3b58
// O'zgaruvchilar faqat html.theme-dark da (ekranda) ishlatiladi — styles/dark-overrides.css. Kunduzgi ko'rinish
// va chop etish asl ranglarda qoladi, mavzu almashganda HTML qayta chizilmaydi.
// Rang hisobi scripts/gen-dark-theme.js dagi bilan bir xil mantiqda.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const BRAND_HUE = 222;

const parseHex = (hex) => {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}/i.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
};

const toHsl = ({ r, g, b }) => {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l, chroma: 0 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === R) h = ((G - B) / d) % 6;
  else if (max === G) h = (B - R) / d + 2;
  else h = (R - G) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l, chroma: d };
};

const toHex = ({ h, s, l }) => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("")}`;
};

// Matn: rangli (ko'k, qizil, yashil ...) — tusi saqlanib ochroq; rangsiz (qora/kulrang) — teskari yorug'lik
const textColor = (hex) => {
  const c = parseHex(hex);
  if (!c) return null;
  const hsl = toHsl(c);
  if (hsl.chroma >= 0.12) {
    // Ko'k tuslar (to'q ko'k sarlavhalar) — saytning ko'k rangiga moslanadi, aks holda ochilganda binafshaga o'tadi
    const h = hsl.h >= 200 && hsl.h <= 255 ? BRAND_HUE : hsl.h;
    return toHex({ h, s: Math.min(hsl.s, 0.75), l: clamp(hsl.l + 0.3, 0.66, 0.8) });
  }
  if (hsl.l >= 0.85) return null; // och kulrang/oq matn to'q fonda ko'rinadi
  return toHex({ h: hsl.chroma < 0.02 ? BRAND_HUE : hsl.h, s: 0.15, l: clamp(1.12 - hsl.l, 0.56, 0.92) });
};

// Fon (chizmalardagi shakllar): och fon -> o'sha tusdagi to'q; to'q fon o'zgarmaydi
const bgColor = (hex) => {
  const c = parseHex(hex);
  if (!c) return null;
  const hsl = toHsl(c);
  if (hsl.l < 0.8) return null;
  if (hsl.l >= 0.995) return "#111b33";
  const neutral = hsl.chroma < 0.02;
  return toHex({ h: neutral ? BRAND_HUE : hsl.h, s: neutral ? 0.3 : clamp(hsl.s * 0.55, 0.25, 0.6), l: 0.16 + clamp((0.975 - hsl.l) / 0.175, 0, 1) * 0.1 });
};

const borderColor = (hex) => {
  const c = parseHex(hex);
  if (!c) return null;
  const hsl = toHsl(c);
  if (hsl.chroma >= 0.3 && hsl.l >= 0.3 && hsl.l < 0.8) return textColor(hex);
  if (hsl.l < 0.75) return null;
  return toHex({ h: hsl.chroma < 0.02 ? BRAND_HUE : hsl.h, s: 0.3, l: 0.2 + (1 - hsl.l) * 0.35 });
};

const HEX = "#[0-9a-fA-F]{3,8}";
const RULES = [
  { re: new RegExp(`(?:^|;)\\s*color\\s*:\\s*(${HEX})`), map: textColor, prop: "--dkc" },
  { re: new RegExp(`(?:^|;)\\s*background(?:-color)?\\s*:\\s*(${HEX})`), map: bgColor, prop: "--dkb" },
  { re: new RegExp(`(?:^|;)\\s*border(?:-color)?\\s*:[^;]*?(${HEX})`), map: borderColor, prop: "--dkbr" },
];

const addVars = (style) => {
  let extra = "";
  for (const { re, map, prop } of RULES) {
    const m = style.match(re);
    const dark = m && map(m[1]);
    if (dark) extra += `;${prop}:${dark}`;
  }
  return extra ? `${style.replace(/;\s*$/, "")}${extra}` : style;
};

const cache = new Map();

export const withDarkColorVars = (html = "") => {
  if (!html || html.indexOf("style=") === -1) return html;
  const hit = cache.get(html);
  if (hit !== undefined) return hit;
  const out = html.replace(/style="([^"]*)"/g, (all, style) => `style="${addVars(style)}"`);
  if (cache.size > 5000) cache.clear();
  cache.set(html, out);
  return out;
};
