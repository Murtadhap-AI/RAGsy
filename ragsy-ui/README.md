# RAGsy 💊 — Pharma Assistant UI

React + Vite frontend for the AdvanceRAG FastAPI backend.

## Run

```bash
# 1. backend (from the repo root)
python -m uvicorn api:app --reload    # http://localhost:8000

# 2. frontend (from this folder)
npm install
npm run dev                           # http://localhost:5173
```

The API base URL defaults to `http://localhost:8000`. Override it with
`VITE_API_BASE` in a `.env` file if the backend runs elsewhere.

> `npm install` may report that `esbuild`'s install script was skipped. Vite
> needs it — run `npm approve-scripts esbuild` once, then `npm install` again.

## Backend endpoints used

| Endpoint           | Purpose                                       |
| ------------------ | --------------------------------------------- |
| `GET /`            | Health check, chunk count, supported formats  |
| `POST /upload`     | Index a document (`?reset=true` clears first) |
| `POST /reset`      | Clear the whole index ("Clear All")           |
| `POST /ask/stream` | SSE streaming answers — used for all chat     |

`POST /ask` (non-streaming) exists on the backend but the UI does not use it.

## Structure

```
src/
  components/
    ui/multimodal-ai-chat-input.jsx   21st.dev registry component, adapted
    Sidebar.jsx        upload dropzone, file list, reset, status pill
    ChatArea.jsx       message list, empty state, header, scroll handling
    MessageBubble.jsx  user pill + assistant markdown with streaming cursor
    ChatInput.jsx      wrapper over the 21st.dev input + attachment handling
    StatusBadge.jsx    health dot / status pill
    Toast.jsx          toast notifications
  hooks/
    useRAGsy.js        health polling, upload, reset, session file list
    useStream.js       SSE reader for /ask/stream + cancellation
  lib/
    formats.js         supported extensions, icons, labels
    utils.js           cn() helper for the registry component
  index.css            RAGsy design tokens and hand-written styles
  tailwind.css         Tailwind v4 + shadcn theme vars (registry components)
```

## Styling

RAGsy is hand-written CSS driven by the tokens in `index.css`. Tailwind is
present **only** to support components pulled from the shadcn / 21st.dev
registry, which ship as utility classes.

Because everything Tailwind emits lives in a cascade layer, RAGsy's own base
element resets are wrapped in `@layer base` in `index.css`. Left unlayered they
would outrank every Tailwind utility — a bare `button { border: none }` would
silently strip registry components of their styling.

## The 21st.dev component

`src/components/ui/multimodal-ai-chat-input.jsx` came from:

```bash
npx shadcn@latest add "https://21st.dev/r/aghasisahakyan1/multimodal-ai-chat-input?api_key=$API_KEY_21ST"
```

It needed four changes to be usable here, all marked in the file header:

- it ships a **light** theme (`bg-white`, `text-black`) — repainted onto the
  dark tokens
- its `uploadFile` was a **mock** (`setTimeout` + `URL.createObjectURL`) —
  replaced with the injected `onUploadFile`, i.e. the real `POST /upload`
- `accept` was hardcoded to `image/*,video/*,audio/*,.pdf` — now a prop fed
  from the backend's own format list
- its built-in suggested actions ("brainstorm ideas for a new hobby") were
  dropped; the empty state in `ChatArea` carries pharma-relevant prompts

Re-running the `add` command will overwrite the file and restore all four.

## Notes

- **CORS**: `api.py` had no `CORSMiddleware`, so every browser call was blocked.
  It has been added for `localhost:5173` / `127.0.0.1:5173` — add your own
  origin there if you serve the UI from elsewhere.
- **Supported formats** are read from `GET /`, not hardcoded. The backend
  accepts far more than the five headline types: `.csv`, `.txt`, `.json`,
  `.html`, `.htm`, `.log`, `.rst`, `.tsv`, `.xlsm`, `.markdown` as well.
  `FALLBACK_FORMATS` in `lib/formats.js` is only used before the first probe.
- **SSE parsing**: network chunks can split mid-line and mid-UTF-8-sequence
  (very visible with Arabic answers), so `useStream.js` buffers partial lines
  and decodes with `{ stream: true }` rather than decoding each chunk alone.
- **Empty index**: `/ask/stream` returns a plain `400` *before* the stream
  opens, so the reader checks `response.ok` first and surfaces the detail.
- **Truncated answers**: a stream that ends without a `[DONE]` frame is marked
  `[Response interrupted]` rather than being shown as a complete answer.
- Dark mode only, no theme toggle. Sidebar collapses to an icon rail below
  768px.
