import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { DEFAULT_LANGUAGE, LANGUAGES, translations } from "./translations";

const STORAGE_KEY = "cba-lang";

const LanguageContext = createContext(null);

function readInitial() {
  // index.html stamps lang/dir before first paint; read it back so the hook
  // and the document can never disagree.
  if (typeof document !== "undefined") {
    const stamped = document.documentElement.getAttribute("lang");
    if (stamped && LANGUAGES[stamped]) return stamped;
  }
  return DEFAULT_LANGUAGE;
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readInitial);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("lang", lang);
    // dir on <html> flips every logical CSS property at once — no RTL
    // stylesheet, and the browser handles bidi text runs itself.
    root.setAttribute("dir", LANGUAGES[lang].dir);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Blocked storage: the choice still applies for this tab.
    }
  }, [lang]);

  const setLang = useCallback((next) => {
    if (LANGUAGES[next]) setLangState(next);
  }, []);

  /**
   * A deliberate, "commit" language change: persist the choice and do a full
   * reload. index.html re-stamps <html lang/dir> before first paint and React
   * remounts fresh, so the whole app — RTL layout, every string, and the
   * open session — switches together instead of morphing live.
   */
  const switchLanguage = useCallback(
    (next) => {
      if (!LANGUAGES[next] || next === lang) return;
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* fall through — the reload still carries the intent via the arg */
      }
      window.location.reload();
    },
    [lang],
  );

  const value = useMemo(() => {
    const table = translations[lang] ?? translations[DEFAULT_LANGUAGE];
    const fallback = translations[DEFAULT_LANGUAGE];

    /** t("some.key", { name: "x" }) — missing keys fall back to English. */
    const t = (key, vars) => {
      const template = table[key] ?? fallback[key] ?? key;
      if (!vars) return template;
      return template.replace(/\{(\w+)\}/g, (match, name) =>
        Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
      );
    };

    return { lang, dir: LANGUAGES[lang].dir, languages: LANGUAGES, setLang, switchLanguage, t };
  }, [lang, setLang, switchLanguage]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useI18n() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useI18n must be used inside <LanguageProvider>");
  return context;
}
