import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Moon, Settings, Sun, Trash2 } from "lucide-react";
import { useI18n } from "../i18n/LanguageProvider";
import "./SidebarMenu.css";

const PANEL_W = 224;

/**
 * The sidebar's bottom-corner controls: a read-only status chip, and — beside
 * it — a small settings button that opens a menu with language, theme and
 * clear-all (what used to be three stacked buttons).
 *
 * Language is a deliberate pick, not a toggle: choosing the other one reloads
 * the app so the whole thing (RTL, every string, the session) commits to that
 * language at once — see LanguageProvider.switchLanguage.
 *
 * The menu is a fixed-position portal so it escapes the sidebar's
 * `overflow: hidden` (which the collapse animation needs).
 */
export default function SidebarMenu({
  online,
  chunks,
  theme,
  onToggleTheme,
  onClearAll,
  clearing = false,
  collapsed = false,
}) {
  const { t, dir, lang, languages, switchLanguage } = useI18n();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const panelId = useId();

  const ready = online && chunks > 0;
  const state =
    online === null ? "probing" : !online ? "offline" : ready ? "ready" : "idle";
  const statusText =
    state === "offline" ? t("status.offline") : ready ? t("status.ready") : t("status.none");
  const statusTitle =
    state === "probing"
      ? t("status.probing")
      : state === "offline"
        ? t("status.offlineTitle")
        : ready
          ? t("status.readyTitle")
          : t("status.noneTitle");

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      const clamp = (v) => Math.min(Math.max(v, 8), window.innerWidth - PANEL_W - 8);
      setPos({
        bottom: window.innerHeight - r.top + 8,
        ...(dir === "rtl"
          ? { left: clamp(r.left) }
          : { right: clamp(window.innerWidth - r.right) }),
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, dir]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointerDown = (event) => {
      if (
        !triggerRef.current?.contains(event.target) &&
        !panelRef.current?.contains(event.target)
      ) {
        close();
      }
    };
    const onKeyDown = (event) => event.key === "Escape" && close();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  const ThemeIcon = theme === "dark" ? Sun : Moon;
  const themeLabel = theme === "dark" ? t("theme.toLight") : t("theme.toDark");

  return (
    <div className={`sidebar-menu${collapsed ? " sidebar-menu--rail" : ""}`}>
      {!collapsed && (
        <span
          className={`sidebar-menu__status sidebar-menu__status--${state}`}
          title={statusTitle}
        >
          <span className="sidebar-menu__dot" aria-hidden="true" />
          <span>{statusText}</span>
        </span>
      )}

      <button
        ref={triggerRef}
        type="button"
        className="sidebar-menu__trigger hoverable"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("menu.open")}
        title={t("menu.open")}
        data-state={state}
      >
        <Settings size={collapsed ? 18 : 16} aria-hidden="true" />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={panelRef}
              id={panelId}
              role="menu"
              dir={dir}
              className="sidebar-menu__panel"
              style={pos}
              initial={{ opacity: 0, y: 6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="sidebar-menu__label">{t("menu.language")}</p>
              {Object.entries(languages).map(([code, meta]) => {
                const active = code === lang;
                return (
                  <button
                    key={code}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={`sidebar-menu__row${active ? " is-active" : ""}`}
                    onClick={() => {
                      if (active) return;
                      setOpen(false);
                      switchLanguage(code);
                    }}
                  >
                    <span>{meta.native}</span>
                    {active && <Check size={15} aria-hidden="true" />}
                  </button>
                );
              })}

              <div className="sidebar-menu__divider" role="separator" />

              <button
                type="button"
                role="menuitem"
                className="sidebar-menu__row"
                onClick={onToggleTheme}
              >
                <span>{themeLabel}</span>
                <ThemeIcon size={15} aria-hidden="true" />
              </button>

              <div className="sidebar-menu__divider" role="separator" />

              <button
                type="button"
                role="menuitem"
                className="sidebar-menu__row sidebar-menu__row--danger"
                disabled={clearing || chunks === 0}
                onClick={async () => {
                  setOpen(false);
                  await onClearAll();
                }}
              >
                <span>{t("sidebar.clearAll")}</span>
                {clearing ? (
                  <Loader2 size={15} className="spin" aria-hidden="true" />
                ) : (
                  <Trash2 size={15} aria-hidden="true" />
                )}
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
