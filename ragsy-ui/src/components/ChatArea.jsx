import { useEffect, useLayoutEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bot } from "lucide-react";
import MessageBubble from "./MessageBubble";
import GradientTracingBackground from "./GradientTracingBackground";
import { useI18n } from "../i18n/LanguageProvider";
import "./ChatArea.css";

export default function ChatArea({
  messages,
  streaming,
  streamingId,
  warning,
  theme,
  children,
}) {
  const { t } = useI18n();
  const scrollRef = useRef(null);
  const bottomRef = useRef(null);
  const pinnedToBottom = useRef(true);

  // Only auto-scroll while the user is already at the bottom, so scrolling up
  // to re-read something is not yanked back by every incoming token.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      pinnedToBottom.current = distance < 80;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    if (!pinnedToBottom.current) return;
    bottomRef.current?.scrollIntoView({
      behavior: messages.length > 1 ? "smooth" : "auto",
      block: "end",
    });
  }, [messages, streaming]);

  const isEmpty = messages.length === 0;

  return (
    <main className="chat">
      <div className="chat__mesh" aria-hidden="true" />
      <GradientTracingBackground theme={theme} />

      <div className="chat__scroll" ref={scrollRef}>
        {isEmpty ? (
          <motion.div
            className="chat__empty"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="chat__empty-icon" aria-hidden="true">
              <Bot size={28} />
            </span>
            <h2 className="chat__empty-title">{t("chat.emptyTitle")}</h2>
          </motion.div>
        ) : (
          <div className="chat__messages">
            <AnimatePresence initial={false}>
              {messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  streaming={streaming && message.id === streamingId}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat__composer">
        <AnimatePresence>
          {warning && (
            <motion.p
              className="chat__warning"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              role="status"
            >
              {warning}
            </motion.p>
          )}
        </AnimatePresence>
        {children}
      </div>
    </main>
  );
}
