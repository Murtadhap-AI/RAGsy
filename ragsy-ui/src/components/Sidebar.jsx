import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, FileUp, Loader2, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import SidebarMenu from "./SidebarMenu";
import { acceptAttr, formatIcon, formatLabel, formatList, formatSummary } from "../lib/formats";
import { useI18n } from "../i18n/LanguageProvider";
import "./Sidebar.css";

export default function Sidebar({
  online,
  chunks,
  files,
  formats,
  uploading,
  selected,
  scopedAll,
  onToggleSource,
  onUpload,
  onClearAll,
  onNewChat,
  hasMessages,
  collapsed,
  onToggle,
  theme,
  onToggleTheme,
}) {
  const { t } = useI18n();
  const [dragOver, setDragOver] = useState(false);
  const [resetBeforeUpload, setResetBeforeUpload] = useState(false);
  const [clearing, setClearing] = useState(false);
  const inputRef = useRef(null);
  const dragDepth = useRef(0);

  const handleFiles = useCallback(
    async (fileList) => {
      const picked = Array.from(fileList ?? []).filter(Boolean);
      if (picked.length === 0) return;

      // Only the first upload of a batch may reset, or each file would wipe
      // the one before it.
      let reset = resetBeforeUpload;
      for (const file of picked) {
        try {
          await onUpload(file, reset);
        } catch {
          // Already reported as a toast; keep going with the rest of the batch.
        }
        reset = false;
      }
      setResetBeforeUpload(false);
    },
    [onUpload, resetBeforeUpload],
  );

  const handleDrop = (event) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragOver(false);
    handleFiles(event.dataTransfer.files);
  };

  const handleClearAll = async () => {
    setClearing(true);
    try {
      await onClearAll();
    } finally {
      setClearing(false);
    }
  };

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? t("sidebar.expand") : t("sidebar.collapse");

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      className="sr-only"
      accept={acceptAttr(formats)}
      multiple
      onChange={(event) => {
        handleFiles(event.target.files);
        event.target.value = "";
      }}
    />
  );

  return (
    <aside className={`sidebar${collapsed ? " sidebar--collapsed" : ""}`}>
      <header className="sidebar__head">
        {!collapsed && (
          <span className="sidebar__logo">
            <span className="sidebar__logo-mark" aria-hidden="true">
              <Bot size={17} />
            </span>
            <span className="sidebar__logo-text">{t("app.name")}</span>
          </span>
        )}
        {/* Always rendered — hiding this while collapsed left no way back open. */}
        <button
          type="button"
          className="sidebar__toggle hoverable"
          onClick={onToggle}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          title={toggleLabel}
        >
          <ToggleIcon size={17} />
        </button>
      </header>

      {collapsed ? (
        <div className="sidebar__rail">
          <button
            type="button"
            className="sidebar__rail-btn hoverable"
            onClick={onNewChat}
            disabled={!hasMessages}
            aria-label={t("sidebar.newChat")}
            title={t("sidebar.newChat")}
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            className="sidebar__rail-btn hoverable"
            onClick={() => inputRef.current?.click()}
            aria-label={t("sidebar.uploadTitle")}
            title={t("sidebar.uploadTitle")}
          >
            {uploading ? <Loader2 size={18} className="spin" /> : <FileUp size={18} />}
          </button>

          <div className="sidebar__rail-foot">
            <SidebarMenu
              collapsed
              online={online}
              chunks={chunks}
              theme={theme}
              onToggleTheme={onToggleTheme}
              onClearAll={handleClearAll}
              clearing={clearing}
            />
          </div>

          {fileInput}
        </div>
      ) : (
        <>
          <section className="sidebar__section sidebar__section--tight">
            <button
              type="button"
              className="sidebar__new-chat hoverable"
              onClick={onNewChat}
              disabled={!hasMessages}
            >
              <Plus size={15} />
              <span>{t("sidebar.newChat")}</span>
            </button>
          </section>

          <section className="sidebar__section">
            <h2 className="label">{t("sidebar.documents")}</h2>

            <div
              className={`dropzone${dragOver ? " is-over" : ""}`}
              onDragEnter={(event) => {
                if (!event.dataTransfer?.types?.includes("Files")) return;
                dragDepth.current += 1;
                setDragOver(true);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={() => {
                dragDepth.current = Math.max(0, dragDepth.current - 1);
                if (dragDepth.current === 0) setDragOver(false);
              }}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  inputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={t("dropzone.aria")}
            >
              {uploading ? (
                <Loader2 size={20} className="spin dropzone__icon" />
              ) : (
                <FileUp size={20} className="dropzone__icon" />
              )}
              <p className="dropzone__title">
                {uploading ? t("dropzone.busy") : t("dropzone.idle")}
              </p>
              <p className="dropzone__formats" title={formatList(formats)}>
                {formatSummary(formats)}
              </p>
            </div>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={resetBeforeUpload}
                onChange={(event) => setResetBeforeUpload(event.target.checked)}
              />
              <span>{t("dropzone.reset")}</span>
            </label>

            {fileInput}
          </section>

          <section className="sidebar__section sidebar__files">
            <h2 className="label">
              {t("sidebar.indexed")}{" "}
              {files.length > 0 && <span>({files.length})</span>}
            </h2>
            {files.length === 0 ? (
              <p className="sidebar__empty">{t("sidebar.empty")}</p>
            ) : (
              <>
                <ul className="filelist">
                  <AnimatePresence initial={false}>
                    {files.map((file) => {
                      // An empty selection means "all" — every box reads as ticked.
                      const checked = scopedAll || selected.has(file.name);
                      return (
                        <motion.li
                          key={file.id}
                          className="filelist__item"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          <label
                            className={`filelist__pick${checked ? "" : " is-muted"}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => onToggleSource(file.name)}
                              aria-label={t("sidebar.includeDoc", { name: file.name })}
                            />
                            <span className="filelist__icon" aria-hidden="true">
                              {formatIcon(file.name)}
                            </span>
                            <span className="filelist__meta">
                              <span className="filelist__name" title={file.name}>
                                {file.name}
                              </span>
                              <span className="filelist__sub">
                                {formatLabel(file.name)}
                              </span>
                            </span>
                          </label>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
                {files.length > 1 && (
                  <p className="filelist__scope">
                    {scopedAll
                      ? t("sidebar.scopeAll")
                      : t("sidebar.scopeSome", {
                          count: selected.size,
                          total: files.length,
                        })}
                  </p>
                )}
              </>
            )}
          </section>

          <footer className="sidebar__foot">
            <SidebarMenu
              online={online}
              chunks={chunks}
              theme={theme}
              onToggleTheme={onToggleTheme}
              onClearAll={handleClearAll}
              clearing={clearing}
            />
          </footer>
        </>
      )}
    </aside>
  );
}
