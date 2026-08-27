import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "cba-theme";

function readInitial() {
  // index.html already resolved and stamped this before first paint; read it
  // back rather than recomputing, so the hook and the DOM cannot disagree.
  if (typeof document !== "undefined") {
    const stamped = document.documentElement.getAttribute("data-theme");
    if (stamped === "dark" || stamped === "light") return stamped;
  }
  return "dark";
}

export function useTheme() {
  const [theme, setThemeState] = useState(readInitial);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Private mode / blocked storage: the theme still applies for this tab.
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#ffffff" : "#0d0d0d");
  }, [theme]);

  // Follow the OS only while the user has not made an explicit choice.
  useEffect(() => {
    let stored = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      /* unreadable storage counts as "no explicit choice" */
    }
    if (stored) return undefined;

    const mql = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (event) => setThemeState(event.matches ? "light" : "dark");
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  const toggle = useCallback(() => {
    setThemeState((current) => (current === "dark" ? "light" : "dark"));
  }, []);

  return { theme, setTheme: setThemeState, toggle };
}
