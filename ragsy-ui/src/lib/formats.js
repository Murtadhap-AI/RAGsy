/*
 * The authoritative list is SUPPORTED_EXTENSIONS on the backend, served by
 * GET / as `supported_formats` — it is wider than the five headline formats
 * (it also takes .csv, .txt, .json, .html, .log, .rst, .tsv, .xlsm …), so the
 * UI reads it from the health probe rather than hardcoding it. This constant
 * is only the fallback for before the first probe answers.
 */
export const FALLBACK_FORMATS = [".pdf", ".docx", ".pptx", ".xlsx", ".md"];

const resolve = (formats) =>
  Array.isArray(formats) && formats.length > 0 ? formats : FALLBACK_FORMATS;

export function acceptAttr(formats) {
  return resolve(formats).join(",");
}

export function extensionOf(name = "") {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

export function isSupported(name, formats) {
  return resolve(formats).includes(extensionOf(name));
}

const ICONS = {
  ".pdf": "📕",
  ".docx": "📘",
  ".pptx": "📙",
  ".xlsx": "📗",
  ".xlsm": "📗",
  ".csv": "📊",
  ".tsv": "📊",
  ".md": "📝",
  ".markdown": "📝",
  ".rst": "📝",
  ".txt": "📄",
  ".log": "🧾",
  ".json": "🧩",
  ".html": "🌐",
  ".htm": "🌐",
};

export function formatIcon(name) {
  return ICONS[extensionOf(name)] ?? "📄";
}

export function formatLabel(name) {
  return (extensionOf(name).replace(".", "") || "file").toUpperCase();
}

/** "PDF · DOCX · PPTX · XLSX · MD · +10 more" — the full list goes in a title. */
export function formatSummary(formats, limit = 5) {
  const all = resolve(formats).map((extension) => extension.replace(".", "").toUpperCase());
  const shown = all.slice(0, limit).join(" · ");
  return all.length > limit ? `${shown} · +${all.length - limit} more` : shown;
}

export function formatList(formats) {
  return resolve(formats).join(", ");
}
