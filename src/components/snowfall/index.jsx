import { useEffect, useRef } from "react";
import { useRouter } from "next/router";

// Qor yog'ishi effekti: butun sayt ustida turadigan, bosishlarga xalaqit bermaydigan canvas.
// Sayt foni och bo'lgani uchun oq qorlarga yengil ko'kish soya beriladi — aks holda ko'rinmaydi.

const SHADOW = "rgba(60, 100, 160, 0.55)";
const CRYSTAL_R = 32; // qor parchasi sprite radiusi (chizishda kichraytiriladi)
const DOT_R = 8;
const CRYSTAL_SHARE = 0.18; // qorlarning qanchasi 6 qirrali parcha bo'lishi
const HIDDEN_PREFIXES = ["/admin"];

// 6 qirrali qor parchasi — bir marta chiziladi, keyin rasm sifatida qayta ishlatiladi
const makeCrystalSprite = () => {
  const pad = 8;
  const size = (CRYSTAL_R + pad) * 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  g.translate(size / 2, size / 2);
  g.strokeStyle = "#ffffff";
  g.lineCap = "round";
  g.lineWidth = CRYSTAL_R / 7;
  g.shadowColor = SHADOW;
  g.shadowBlur = 5;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -CRYSTAL_R);
    // har bir qirradagi ikki juft shoxcha
    [
      [0.42, 0.3],
      [0.7, 0.22],
    ].forEach(([at, len]) => {
      const y = -CRYSTAL_R * at;
      g.moveTo(0, y);
      g.lineTo(-CRYSTAL_R * len, y - CRYSTAL_R * len);
      g.moveTo(0, y);
      g.lineTo(CRYSTAL_R * len, y - CRYSTAL_R * len);
    });
    g.stroke();
    g.rotate(Math.PI / 3);
  }
  return canvas;
};

// Oddiy dumaloq qor donasi
const makeDotSprite = () => {
  const pad = 5;
  const size = (DOT_R + pad) * 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  g.shadowColor = SHADOW;
  g.shadowBlur = 4;
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(size / 2, size / 2, DOT_R, 0, Math.PI * 2);
  g.fill();
  return canvas;
};

const rand = (min, max) => min + Math.random() * (max - min);

const makeFlake = (w, h, anywhere) => {
  const crystal = Math.random() < CRYSTAL_SHARE;
  const size = crystal ? rand(5, 11) : rand(1, 2.6); // radius, px
  return {
    crystal,
    size,
    x: rand(0, w),
    y: anywhere ? rand(-h * 0.1, h) : rand(-40, -size * 2),
    // kattaroq qor tezroq tushadi
    speed: crystal ? rand(28, 55) : rand(18, 30) + size * 12,
    swayAmp: rand(8, 28),
    swayFreq: rand(0.4, 1.1),
    phase: rand(0, Math.PI * 2),
    rot: rand(0, Math.PI * 2),
    rotSpeed: rand(-0.6, 0.6),
    alpha: crystal ? rand(0.75, 1) : rand(0.55, 0.95),
  };
};

const flakeCount = (w, h) => Math.round(Math.min(140, Math.max(25, (w * h) / 12000)));

const Snowfall = () => {
  const canvasRef = useRef(null);
  const { pathname } = useRouter();
  const hidden = HIDDEN_PREFIXES.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (hidden) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const crystalSprite = makeCrystalSprite();
    const dotSprite = makeDotSprite();

    let w = 0;
    let h = 0;
    let flakes = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = flakeCount(w, h);
      if (flakes.length > target) flakes = flakes.slice(0, target);
      while (flakes.length < target) flakes.push(makeFlake(w, h, true));
    };
    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    let last = performance.now();
    const frame = (now) => {
      // tab yashirilib qaytganda sakrash bo'lmasligi uchun dt cheklanadi
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speed * dt;
        f.x += Math.sin(t * f.swayFreq + f.phase) * f.swayAmp * dt;
        f.rot += f.rotSpeed * dt;

        if (f.y > h + 20 || f.x < -30 || f.x > w + 30) {
          flakes[i] = makeFlake(w, h, false);
          continue;
        }

        const sprite = f.crystal ? crystalSprite : dotSprite;
        const scale = f.size / (f.crystal ? CRYSTAL_R : DOT_R);
        const dw = sprite.width * scale;
        ctx.globalAlpha = f.alpha;
        if (f.crystal) {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rot);
          ctx.drawImage(sprite, -dw / 2, -dw / 2, dw, dw);
          ctx.restore();
        } else {
          ctx.drawImage(sprite, f.x - dw / 2, f.y - dw / 2, dw, dw);
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      ctx.clearRect(0, 0, w, h);
    };
  }, [hidden]);

  if (hidden) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden={"true"}
      className={"fixed inset-0 w-full h-full pointer-events-none z-[45]"}
    />
  );
};

export default Snowfall;
