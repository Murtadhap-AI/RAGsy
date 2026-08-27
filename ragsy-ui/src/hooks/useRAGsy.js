import { useCallback, useEffect, useRef, useState } from "react";
import { extensionOf } from "../lib/formats";

export const API_BASE =
  import.meta.env.VITE_API_BASE ?? "http://localhost:8000";

const FILES_KEY = "cba-documents";
const SELECTED_KEY = "cba-selected-docs";

/** FastAPI reports failures as {detail: string | [{msg}]} — normalise to text. */
async function readError(response) {
  try {
    const body = await response.json();
    const detail = body?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) return detail.map((d) => d.msg ?? String(d)).join(", ");
    if (detail) return JSON.stringify(detail);
  } catch {
    /* not JSON — fall through to the status line */
  }
  return `${response.status} ${response.statusText}`;
}

export async function fetchHealth(signal) {
  const response = await fetch(`${API_BASE}/`, { signal });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function uploadFile(file, reset = false) {
  const form = new FormData();
  form.append("file", file);
  const url = `${API_BASE}/upload${reset ? "?reset=true" : ""}`;
  const response = await fetch(url, { method: "POST", body: form });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function resetIndex() {
  const response = await fetch(`${API_BASE}/reset`, { method: "POST" });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

function loadStoredFiles() {
  try {
    const raw = localStorage.getItem(FILES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function storeFiles(files) {
  try {
    localStorage.setItem(FILES_KEY, JSON.stringify(files));
  } catch {
    // Blocked storage just means the list is per-tab again.
  }
}

function loadSelected() {
  try {
    const raw = localStorage.getItem(SELECTED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === "string") : [];
  } catch {
    return [];
  }
}

const HEALTH_POLL_MS = 15000;

/**
 * Owns everything that talks to the backend: health polling, uploads, reset,
 * the list of indexed documents, and which of them the next question searches.
 *
 * The document list comes from `GET /` (`documents`), which is authoritative —
 * the Chroma index outlives a page reload, so a memory-only list showed
 * "nothing uploaded" on a reloaded page while the backend still held them. The
 * localStorage copy is only a first-paint cache for before the first probe.
 *
 * Scope selection: an empty `selected` set means "all documents" (the default
 * and today's behaviour). A non-empty set is always a strict subset — toggling
 * the last one off, or every one on, collapses back to "all".
 */
export function useRAGsy() {
  const [online, setOnline] = useState(null); // null = still probing
  const [chunks, setChunks] = useState(0);
  const [formats, setFormats] = useState([]);
  const [files, setFilesState] = useState(loadStoredFiles);
  const [selected, setSelectedState] = useState(() => new Set(loadSelected()));
  const [uploading, setUploading] = useState(false);
  const mounted = useRef(true);
  const reconciled = useRef(false);
  // Document names seen on a previous sync — null until the first one lands, so
  // a freshly uploaded document can be told apart from the initial set.
  const knownRef = useRef(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const setFiles = useCallback((updater) => {
    setFilesState((previous) => {
      const next = typeof updater === "function" ? updater(previous) : updater;
      storeFiles(next);
      return next;
    });
  }, []);

  const setSelected = useCallback((updater) => {
    setSelectedState((previous) => {
      const next = typeof updater === "function" ? updater(previous) : updater;
      try {
        localStorage.setItem(SELECTED_KEY, JSON.stringify([...next]));
      } catch {
        // Blocked storage: the choice still applies for this tab.
      }
      return next;
    });
  }, []);

  // Rebuilds the file list from the backend and keeps the scope selection valid
  // against it: gone documents drop out, and a newly uploaded one joins an
  // existing subset (but does not disturb the "all" default).
  const syncDocuments = useCallback(
    (documents) => {
      const nextFiles = documents.map((d) => ({
        id: d.source,
        name: d.source,
        format: extensionOf(d.source),
        chunks: d.chunks ?? 0,
      }));
      setFiles((previous) => {
        const same =
          previous.length === nextFiles.length &&
          previous.every(
            (f, i) => f.name === nextFiles[i].name && f.chunks === nextFiles[i].chunks,
          );
        return same ? previous : nextFiles;
      });

      const names = new Set(nextFiles.map((f) => f.name));
      const known = knownRef.current; // captured before the updater — must stay pure
      knownRef.current = names;
      setSelected((previous) => {
        const next = new Set([...previous].filter((s) => names.has(s)));
        if (known !== null && previous.size > 0) {
          for (const name of names) {
            if (!known.has(name)) next.add(name);
          }
        }
        if (next.size === names.size) next.clear(); // full selection == "all"
        const unchanged =
          next.size === previous.size && [...next].every((s) => previous.has(s));
        return unchanged ? previous : next;
      });
    },
    [setFiles, setSelected],
  );

  const refresh = useCallback(
    async (signal) => {
      try {
        const data = await fetchHealth(signal);
        if (!mounted.current) return data;
        setOnline(true);
        setChunks(data.indexed_chunks ?? 0);
        setFormats(data.supported_formats ?? []);

        if (Array.isArray(data.documents)) {
          syncDocuments(data.documents);
        } else if (!reconciled.current) {
          // Backend without /documents: fall back to the one-shot reconcile —
          // an empty index means a stored list is stale and cannot answer.
          reconciled.current = true;
          if ((data.indexed_chunks ?? 0) === 0) setFiles([]);
        }
        return data;
      } catch (error) {
        if (error.name === "AbortError") return null;
        if (mounted.current) setOnline(false);
        return null;
      }
    },
    [setFiles, syncDocuments],
  );

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    const timer = setInterval(() => refresh(), HEALTH_POLL_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh]);

  const upload = useCallback(
    async (file, reset = false) => {
      setUploading(true);
      try {
        const result = await uploadFile(file, reset);
        if (mounted.current) {
          setChunks(result.indexed_chunks ?? 0);
          setOnline(true);
          if (reset) {
            knownRef.current = null;
            setSelected(new Set());
          }
          // Optimistic entry so the file shows before the next probe; refresh()
          // just below replaces it with the backend's authoritative list.
          setFiles((previous) => {
            const entry = {
              id: result.file,
              name: result.file,
              format: result.format,
              chunks: 0,
            };
            if (reset) return [entry];
            return [...previous.filter((f) => f.name !== entry.name), entry];
          });
        }
        await refresh();
        return result;
      } finally {
        if (mounted.current) setUploading(false);
      }
    },
    [refresh, setFiles, setSelected],
  );

  const clearAll = useCallback(async () => {
    const result = await resetIndex();
    if (mounted.current) {
      setChunks(0);
      setFiles([]);
      knownRef.current = null;
      setSelected(new Set());
    }
    return result;
  }, [setFiles, setSelected]);

  const toggleSource = useCallback(
    (name) => {
      const allNames = files.map((f) => f.name);
      setSelected((previous) => {
        // From the "all" state, the first toggle narrows to everything-but-this.
        const base = previous.size === 0 ? new Set(allNames) : new Set(previous);
        if (base.has(name)) base.delete(name);
        else base.add(name);
        // Empty or full both mean "search everything".
        if (base.size === 0 || base.size === allNames.length) return new Set();
        return base;
      });
    },
    [files, setSelected],
  );

  return {
    online,
    chunks,
    formats,
    files,
    uploading,
    hasDocuments: chunks > 0,
    selected,
    scopedAll: selected.size === 0,
    activeSources: selected.size === 0 ? null : [...selected],
    toggleSource,
    upload,
    clearAll,
    refresh,
  };
}
