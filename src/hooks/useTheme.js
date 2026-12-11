import { useCallback, useEffect, useState } from "react";

// Sayt mavzusi: kunduzgi / tungi. Tungi holatda <html> ga "theme-dark" klassi qo'yiladi
// (ranglar: styles/dark-theme.generated.css + styles/dark-overrides.css).
// Tanlov brauzerda saqlanadi; sahifa ochilganda _document.js dagi skript klassni chizishdan oldin qo'yadi.
export const THEME_KEY = "site-theme";
const DARK_CLASS = "theme-dark";
const EVENT = "site-theme-change";

const isDarkNow = () => typeof document !== "undefined" && document.documentElement.classList.contains(DARK_CLASS);

const useTheme = () => {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(isDarkNow());
    const sync = () => setDark(isDarkNow());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);

  const toggle = useCallback(() => {
    const root = document.documentElement;
    const next = !root.classList.contains(DARK_CLASS);
    // Faqat almashtirish paytida ranglar silliq o'tadi (sahifa ochilganda emas)
    root.classList.add("theme-transition");
    root.classList.toggle(DARK_CLASS, next);
    window.setTimeout(() => root.classList.remove("theme-transition"), 350);
    try {
      window.localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch (e) {
      // localStorage yopiq bo'lsa ham mavzu shu sahifada ishlaydi
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { dark, toggle };
};

export default useTheme;
