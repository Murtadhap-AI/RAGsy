import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WifiOff } from "lucide-react";
import Sidebar from "./components/Sidebar";
import ChatArea from "./components/ChatArea";
import ChatInput from "./components/ChatInput";
import { ToastProvider, useToast } from "./components/Toast";
import { useRAGsy } from "./hooks/useRAGsy";
import { useStream } from "./hooks/useStream";
import { useTheme } from "./hooks/useTheme";
import { friendlyError } from "./lib/messages";
import { LanguageProvider, useI18n } from "./i18n/LanguageProvider";
import "./App.css";

const MOBILE_QUERY = "(max-width: 767px)";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches,
  );

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = (event) => setIsMobile(event.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

let messageCounter = 0;
const nextId = () => `m${++messageCounter}`;

function ChatBotApp() {
  const toast = useToast();
  const { t } = useI18n();
  const rag = useRAGsy();
  const { streaming, start, stop } = useStream();
  const { theme, toggle: toggleTheme } = useTheme();
  const isMobile = useIsMobile();

  const [messages, setMessages] = useState([]);
  const [streamingId, setStreamingId] = useState(null);
  const [warning, setWarning] = useState("");
  const [collapsed, setCollapsed] = useState(false);

  // Below 768px the sidebar is icon-only; above it, the user's choice wins.
  const userToggled = useRef(false);
  useEffect(() => {
    if (!userToggled.current) setCollapsed(isMobile);
  }, [isMobile]);

  const toggleSidebar = useCallback(() => {
    userToggled.current = true;
    setCollapsed((previous) => !previous);
  }, []);

  const patchMessage = useCallback((id, patch) => {
    setMessages((previous) =>
      previous.map((message) =>
        message.id === id
          ? { ...message, ...(typeof patch === "function" ? patch(message) : patch) }
          : message,
      ),
    );
  }, []);

  // Reports success and rethrows on failure; each caller decides how the
  // failure surfaces, so a single upload never raises two toasts.
  const uploadDocument = useCallback(
    async (file, reset = false) => {
      const result = await rag.upload(file, reset);
      toast(t("toast.ready", { name: result.file }), "success");
      setWarning("");
      return result;
    },
    [rag, t, toast],
  );

  const handleSidebarUpload = useCallback(
    async (file, reset = false) => {
      try {
        return await uploadDocument(file, reset);
      } catch (error) {
        toast(friendlyError(t, error, "error.addFile"));
        throw error;
      }
    },
    [t, toast, uploadDocument],
  );

  const handleClearAll = useCallback(async () => {
    try {
      await rag.clearAll();
    } catch (error) {
      toast(friendlyError(t, error, "error.removeDocs"));
    }
  }, [rag, t, toast]);

  // Clears the transcript only — the index stays, so the next question still
  // has documents to answer from.
  const handleNewChat = useCallback(() => {
    stop();
    setMessages([]);
    setStreamingId(null);
    setWarning("");
  }, [stop]);

  const handleSend = useCallback(
    (question, attachments = []) => {
      if (streaming) return;

      if (!rag.hasDocuments) {
        setWarning(t("chat.uploadFirst"));
        return;
      }
      setWarning("");

      const answerId = nextId();
      setMessages((previous) => [
        ...previous,
        { id: nextId(), role: "user", content: question, attachments },
        { id: answerId, role: "assistant", content: "" },
      ]);
      setStreamingId(answerId);

      let received = false;
      let failed = false;

      start(
        question,
        {
          onDelta: (delta) => {
            received = true;
            patchMessage(answerId, (message) => ({
              content: message.content + delta,
            }));
          },
          onError: (message) => {
            failed = true;
            const friendly = friendlyError(t, message, "error.answerFailed");
            // Failing after some text means a truncated answer, not no answer:
            // flag it inline so a partial response is not read as complete.
            patchMessage(answerId, received ? { interrupted: true } : { error: friendly });
            toast(friendly);
          },
          onDone: (completed) => {
            if (failed) return;
            if (!received) {
              patchMessage(answerId, { error: t("error.noAnswer") });
            } else if (!completed) {
              // Body ended without a [DONE] frame — the connection dropped.
              patchMessage(answerId, { interrupted: true });
            }
          },
        },
        rag.activeSources,
      ).finally(() => {
        setStreamingId(null);
        rag.refresh();
      });
    },
    [patchMessage, rag, start, streaming, t, toast],
  );

  const handleStop = useCallback(() => {
    stop();
    if (streamingId) patchMessage(streamingId, { interrupted: true });
    setStreamingId(null);
  }, [patchMessage, stop, streamingId]);

  const offline = rag.online === false;

  return (
    <div className="app">
      <AnimatePresence>
        {offline && (
          <motion.div
            className="offline-banner"
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -40, opacity: 0 }}
            role="alert"
          >
            <WifiOff size={15} />
            <span>{t("error.banner")}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="app__shell">
        <Sidebar
          online={rag.online}
          chunks={rag.chunks}
          files={rag.files}
          formats={rag.formats}
          uploading={rag.uploading}
          selected={rag.selected}
          scopedAll={rag.scopedAll}
          onToggleSource={rag.toggleSource}
          onUpload={handleSidebarUpload}
          onClearAll={handleClearAll}
          onNewChat={handleNewChat}
          hasMessages={messages.length > 0}
          collapsed={collapsed}
          onToggle={toggleSidebar}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <ChatArea
          messages={messages}
          streaming={streaming}
          streamingId={streamingId}
          warning={warning}
          theme={theme}
        >
          <ChatInput
            onSend={handleSend}
            onStop={handleStop}
            onAttach={(file) => uploadDocument(file, false)}
            onAttachError={(message) => toast(friendlyError(t, message, "error.addFile"))}
            formats={rag.formats}
            streaming={streaming}
            disabled={offline}
            placeholder={
              offline
                ? t("chat.placeholderOffline")
                : rag.hasDocuments
                  ? t("chat.placeholder")
                  : t("chat.placeholderNoDocs")
            }
          />
        </ChatArea>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <ChatBotApp />
      </ToastProvider>
    </LanguageProvider>
  );
}
