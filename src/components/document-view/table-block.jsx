import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";

/*
  Hujjat ichidagi katta (keng) jadval:
   - gorizontal + vertikal scroll (keng jadvalda balandlik cheklanadi — pastdagi scrollbar doim ko'rinadi)
   - kichraytirish / kattalashtirish (CSS zoom) va "sig'dirish" — jadval ekran eniga to'liq sig'adi
   - to'liq ekran (Fullscreen API; bo'lmasa — iOS — fixed overlay)
  Tor jadvallar oldingidek ko'rinadi, panel faqat jadval sig'may qolganda chiqadi.
*/

const ZOOM_MIN = 0.3;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;

const LABELS = {
  uz: { out: "Kichraytirish", in: "Kattalashtirish", fit: "Sig'dirish", reset: "100%", full: "To'liq ekran", exit: "Yopish", hint: "Jadval keng — surib ko'ring" },
  kr: { out: "Кичрайтириш", in: "Катталаштириш", fit: "Сиғдириш", reset: "100%", full: "Тўлиқ экран", exit: "Ёпиш", hint: "Жадвал кенг — суриб кўринг" },
  ru: { out: "Уменьшить", in: "Увеличить", fit: "Вместить", reset: "100%", full: "Во весь экран", exit: "Закрыть", hint: "Таблица широкая — прокрутите" },
};

const round = (z) => Math.round(z * 100) / 100;
const clampZoom = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, round(z)));

const fullscreenElement = () =>
  typeof document === "undefined" ? null : document.fullscreenElement || document.webkitFullscreenElement || null;

const TableBlock = ({ html, lang, style }) => {
  const t = LABELS[lang] || LABELS.uz;
  const wrapRef = useRef(null);
  const scrollRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [wide, setWide] = useState(false);
  const [full, setFull] = useState(false); // native fullscreen yoki overlay
  const [overlay, setOverlay] = useState(false); // Fullscreen API yo'q bo'lsa

  // Jadval konteynerdan kengmi — panel va balandlik cheklovi shunga qarab
  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setWide(el.scrollWidth > el.clientWidth + 2);
  }, []);

  useLayoutEffect(measure, [measure, html, zoom, full]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [measure]);

  // Ekran eniga sig'dirish: 100% da o'lchab, keyin nisbatini olamiz
  const fit = useCallback(() => {
    setZoom(1);
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      if (el.scrollWidth > el.clientWidth) setZoom(clampZoom(Math.floor((el.clientWidth / el.scrollWidth) * 100) / 100));
    });
  }, []);

  // To'liq ekran
  useEffect(() => {
    const onChange = () => setFull(fullscreenElement() === wrapRef.current);
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  useEffect(() => {
    if (!overlay) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && setOverlay(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [overlay]);

  const toggleFull = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (overlay) return setOverlay(false);
    if (fullscreenElement()) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(el)).catch(() => setOverlay(true));
    } else {
      setOverlay(true);
    }
  };

  const isFull = full || overlay;
  const showBar = wide || zoom !== 1 || isFull;

  return (
    <div
      ref={wrapRef}
      className={clsx("lex-table-wrap", wide && "is-wide", isFull && "is-full", overlay && "is-overlay")}
      style={isFull ? undefined : style}
    >
      {showBar && (
        <div className={"lex-table-bar print:hidden"}>
          <button type={"button"} onClick={() => setZoom((z) => clampZoom(z - ZOOM_STEP))} title={t.out} aria-label={t.out} disabled={zoom <= ZOOM_MIN}>
            −
          </button>
          <button type={"button"} onClick={() => setZoom(1)} title={t.reset} className={"lex-table-zoom"}>
            {Math.round(zoom * 100)}%
          </button>
          <button type={"button"} onClick={() => setZoom((z) => clampZoom(z + ZOOM_STEP))} title={t.in} aria-label={t.in} disabled={zoom >= ZOOM_MAX}>
            +
          </button>
          <button type={"button"} onClick={fit} title={t.fit}>
            ⇔ <span className={"lex-table-label"}>{t.fit}</span>
          </button>
          <button type={"button"} onClick={toggleFull} title={isFull ? t.exit : t.full}>
            {isFull ? "✕" : "⛶"} <span className={"lex-table-label"}>{isFull ? t.exit : t.full}</span>
          </button>
          {wide && !isFull && <span className={"lex-table-hint"}>{t.hint}</span>}
        </div>
      )}
      <div ref={scrollRef} className={"lex-table-scroll"} tabIndex={wide ? 0 : undefined}>
        <div className={"lex-table-zoombox"} style={zoom !== 1 ? { zoom } : undefined} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
};

export default React.memo(TableBlock);
