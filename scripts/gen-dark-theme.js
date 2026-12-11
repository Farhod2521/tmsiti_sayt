#!/usr/bin/env node
/*
  Tungi (dark) mavzu CSS generatori.

  Sayt ranglari Tailwind klasslarida to'g'ridan-to'g'ri yozilgan (bg-white, text-[#0B1A4F], border-[#EEF2FA] ...).
  Bu skript src/ dagi barcha .js/.jsx fayllardan rang klasslarini yig'adi va har biri uchun
  html.theme-dark ichida ishlaydigan "tungi" rangni hisoblab, src/styles/dark-theme.generated.css ga yozadi:

    - och fonlar   -> to'q fonlar (oq kartochka -> #111B33, sahifa foni -> #0A1226, och ko'k/yashil... -> o'sha tusdagi to'q)
    - to'q matn    -> och matn (darajasi saqlanadi: asosiy matn eng och, ikkinchi darajali — xiraroq)
    - urg'u ranglar (ko'k, qizil, yashil ...) -> to'q fonda o'qiladigan darajada ochroq
    - to'q fonlar (tugmalar, bannerlar) va oq matn — o'zgarmaydi

  Yangi rang qo'shilganda qayta ishga tushiring:   node scripts/gen-dark-theme.js
  Qo'lda tuzatishlar (hujjat matni, hero rasm, body ...) — src/styles/dark-overrides.css da (bu fayl ustidan yoziladi).
*/
const fs = require("fs");
const path = require("path");
const twColors = require("tailwindcss/colors");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "src");
const OUT = path.join(SRC, "styles", "dark-theme.generated.css");
const SCOPE = "html.theme-dark";

// ---------- rang matematikasi ----------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const parseHex = (hex) => {
  let h = hex.replace("#", "");
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a };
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

const fromHsl = ({ h, s, l }) => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
};

const css = ({ r, g, b }, a = 1) =>
  a >= 1 ? `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}` : `rgb(${r} ${g} ${b} / ${+a.toFixed(3)})`;

const BRAND_HUE = 222; // kulrang (rangsiz) ranglar uchun — sayt ko'k-kulrang tusida
const CARD = parseHex("#111b33");
const PAGE = parseHex("#0a1226");

// Fon: oq -> kartochka, sahifa foni (deyarli oq) -> eng to'q, och rangli to'ldirishlar -> kartochkadan ochroq
const mapBg = (c) => {
  const { h, s, l, chroma } = toHsl(c);
  if (l < 0.8) return c; // tugmalar, bannerlar, to'q fonlar — o'zgarmaydi
  if (l >= 0.995) return CARD;
  if (l >= 0.975) return PAGE;
  const t = (0.975 - l) / 0.175;
  const neutral = chroma < 0.02;
  return fromHsl({ h: neutral ? BRAND_HUE : h, s: neutral ? 0.3 : clamp(s * 0.55, 0.25, 0.6), l: 0.17 + t * 0.1 });
};

const isAccent = ({ l, chroma }) => chroma >= 0.3 && l >= 0.3 && l < 0.8;

// Matn: oq/och matn (rangli fonlarda) — o'zgarmaydi; urg'u ranglar — ochroq; qolgani — teskari yorug'lik
const mapText = (c) => {
  const hsl = toHsl(c);
  if (hsl.l >= 0.85) return c;
  if (isAccent(hsl)) return fromHsl({ h: hsl.h, s: Math.min(hsl.s, 0.85), l: clamp(hsl.l + 0.17, 0.64, 0.78) });
  const neutral = hsl.chroma < 0.02;
  return fromHsl({ h: neutral ? BRAND_HUE : hsl.h, s: neutral ? 0.15 : Math.min(hsl.s, 0.35), l: clamp(1.12 - hsl.l, 0.56, 0.92) });
};

// Chegara: och chegaralar -> to'q (kartochkadan biroz ochroq); urg'u — ochroq
const mapBorder = (c) => {
  const hsl = toHsl(c);
  if (isAccent(hsl)) return mapText(c);
  if (hsl.l < 0.75) return c;
  const neutral = hsl.chroma < 0.02;
  return fromHsl({ h: neutral ? BRAND_HUE : hsl.h, s: neutral ? 0.3 : clamp(hsl.s * 0.5, 0.2, 0.45), l: 0.2 + (1 - hsl.l) * 0.35 });
};

// ---------- klasslarni yig'ish ----------
const UTILS = {
  bg: { map: mapBg, decl: (v) => `background-color: ${v}` },
  text: { map: mapText, decl: (v) => `color: ${v}` },
  border: { map: mapBorder, decl: (v) => `border-color: ${v}` },
  "border-x": { map: mapBorder, decl: (v) => `border-left-color: ${v}; border-right-color: ${v}` },
  "border-y": { map: mapBorder, decl: (v) => `border-top-color: ${v}; border-bottom-color: ${v}` },
  "border-t": { map: mapBorder, decl: (v) => `border-top-color: ${v}` },
  "border-r": { map: mapBorder, decl: (v) => `border-right-color: ${v}` },
  "border-b": { map: mapBorder, decl: (v) => `border-bottom-color: ${v}` },
  "border-l": { map: mapBorder, decl: (v) => `border-left-color: ${v}` },
  divide: { map: mapBorder, decl: (v) => `border-color: ${v}`, child: " > :not([hidden]) ~ :not([hidden])" },
  ring: { map: mapBorder, decl: (v) => `--tw-ring-color: ${v}` },
  outline: { map: mapBorder, decl: (v) => `outline-color: ${v}` },
  fill: { map: mapText, decl: (v) => `fill: ${v}` },
  stroke: { map: mapText, decl: (v) => `stroke: ${v}` },
  decoration: { map: mapText, decl: (v) => `text-decoration-color: ${v}` },
  caret: { map: mapText, decl: (v) => `caret-color: ${v}` },
  accent: { map: mapText, decl: (v) => `accent-color: ${v}` },
  from: { map: mapBg, gradient: "from" },
  via: { map: mapBg, gradient: "via" },
  to: { map: mapBg, gradient: "to" },
};

const PSEUDO = {
  hover: ":hover",
  focus: ":focus",
  "focus-visible": ":focus-visible",
  "focus-within": ":focus-within",
  active: ":active",
  disabled: ":disabled",
  checked: ":checked",
  visited: ":visited",
  first: ":first-child",
  last: ":last-child",
  odd: ":nth-child(odd)",
  even: ":nth-child(even)",
};
const GROUP = { "group-hover": ".group:hover ", "group-focus": ".group:focus " };
const SCREENS = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 };
const PALETTE = Object.keys(UTILS).sort((a, b) => b.length - a.length).join("|");
const COLOR =
  "\\[#[0-9A-Fa-f]{3,8}\\]|white|black|transparent|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}";
const TOKEN = new RegExp(
  `(?<![\\w:\\-/\\[#.])((?:(?:[a-z0-9-]+|\\[&[^\\]\\s"'\`]*\\]):)*)(${PALETTE})-(${COLOR})(?:/(\\d{1,3}|\\[[\\d.]+\\]))?(?![\\w\\-\\[/])`,
  "g"
);

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return /\.(jsx?|tsx?)$/.test(e.name) ? [p] : [];
  });

const resolveColor = (raw) => {
  if (raw === "transparent") return null;
  if (raw === "white") return parseHex("#ffffff");
  if (raw === "black") return parseHex("#000000");
  if (raw.startsWith("[#")) return parseHex(raw.slice(1, -1));
  const [name, shade] = raw.split("-");
  const hex = twColors[name] && twColors[name][shade];
  return hex ? parseHex(hex) : undefined;
};

const escapeClass = (cls) => {
  let out = cls.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
  if (/^\d/.test(out)) out = `\\3${out[0]} ${out.slice(1)}`;
  return out;
};

const found = new Map(); // klass -> qoida
const skipped = new Set();
for (const file of walk(SRC)) {
  const text = fs.readFileSync(file, "utf8");
  for (const m of text.matchAll(TOKEN)) {
    const [cls, variantStr, util, colorRaw, opacityRaw] = m;
    if (found.has(cls)) continue;
    const variants = variantStr ? variantStr.slice(0, -1).split(":") : [];
    let screen = null;
    let pseudo = "";
    let pseudoEl = "";
    let group = "";
    let arbitrary = null; // [&_strong]: -> ".klass strong"
    let ok = true;
    for (const v of variants) {
      if (SCREENS[v]) screen = v;
      else if (PSEUDO[v]) pseudo += PSEUDO[v];
      else if (GROUP[v]) group = GROUP[v];
      else if (v.startsWith("[&")) arbitrary = v.slice(1, -1).replace(/_/g, " ");
      else if (v === "placeholder" || v === "after" || v === "before") pseudoEl = `::${v}`;
      else ok = false;
    }
    const color = resolveColor(colorRaw);
    if (!ok || color === undefined) {
      skipped.add(cls);
      continue;
    }
    let alpha = color ? color.a : 0;
    if (opacityRaw) alpha *= opacityRaw.startsWith("[") ? parseFloat(opacityRaw.slice(1, -1)) : parseInt(opacityRaw, 10) / 100;
    const spec = UTILS[util];
    const mapped = color ? spec.map(color) : null;
    const value = mapped ? css(mapped, alpha) : "transparent";
    const value0 = mapped ? css(mapped, 0) : "transparent";
    let decl;
    if (spec.gradient === "from") {
      decl = `--tw-gradient-from: ${value} var(--tw-gradient-from-position); --tw-gradient-to: ${value0} var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to)`;
    } else if (spec.gradient === "via") {
      decl = `--tw-gradient-to: ${value0} var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), ${value} var(--tw-gradient-via-position), var(--tw-gradient-to)`;
    } else if (spec.gradient === "to") {
      decl = `--tw-gradient-to: ${value} var(--tw-gradient-to-position)`;
    } else {
      decl = spec.decl(value);
    }
    const self = `.${escapeClass(cls)}${pseudo}`;
    const target = arbitrary ? arbitrary.replace("&", self) : self;
    const selector = `${SCOPE} ${group}${target}${pseudoEl}${spec.child || ""}`;
    // Tartib: oddiy -> holatli (hover...) -> ekran o'lchami; gradientda from -> via -> to
    const gradOrder = { from: 0, via: 1, to: 2 }[spec.gradient] ?? 0;
    const stateOrder = pseudo || group ? 1 : 0;
    found.set(cls, { selector, decl, screen, order: [screen ? SCREENS[screen] : 0, stateOrder, gradOrder] });
  }
}

const rules = [...found.values()].sort((a, b) => {
  for (let i = 0; i < 3; i += 1) if (a.order[i] !== b.order[i]) return a.order[i] - b.order[i];
  return a.selector.localeCompare(b.selector);
});

let out = "";
let currentScreen = null;
for (const r of rules) {
  if (r.screen !== currentScreen) {
    if (currentScreen) out += "}\n\n";
    if (r.screen) out += `@media (min-width: ${SCREENS[r.screen]}px) {\n`;
    currentScreen = r.screen;
  }
  out += `${r.screen ? "  " : ""}${r.selector} { ${r.decl}; }\n`;
}
if (currentScreen) out += "}\n";

// Faqat ekranda: chop etishda sahifa doim kunduzgi ranglarda chiqadi
const indented = out.split("\n").map((l) => (l ? `  ${l}` : l)).join("\n");
out =
  `/* AVTOMATIK YARATILGAN — qo'lda tahrirlamang. Qayta yaratish: npm run dark-theme (node scripts/gen-dark-theme.js)\n` +
  `   ${rules.length} ta rang klassi. Qo'lda tuzatishlar: dark-overrides.css */\n\n@media screen {\n${indented}}\n`;

fs.writeFileSync(OUT, out);
console.log(`${path.relative(ROOT, OUT)}: ${rules.length} ta qoida`);
if (skipped.size) console.log(`O'tkazib yuborildi (noma'lum variant/rang): ${[...skipped].join(" ")}`);
