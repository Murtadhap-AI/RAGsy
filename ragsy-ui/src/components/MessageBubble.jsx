import { memo, useState } from "react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, Paperclip } from "lucide-react";
import { useI18n } from "../i18n/LanguageProvider";
import "./MessageBubble.css";

function CodeBlock({ children }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const text = String(children ?? "");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard denied — the code is still selectable */
    }
  };

  return (
    <div className="md-code">
      <button
        type="button"
        className="md-code__copy hoverable"
        onClick={copy}
        aria-label={t("composer.copyCode")}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
      </button>
      <pre>{children}</pre>
    </div>
  );
}

// Each block carries dir="auto" so a mixed-language answer aligns every
// paragraph, heading and list to its own script — not just the first one.
const markdownComponents = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  a: (props) => <a {...props} target="_blank" rel="noreferrer noopener" />,
  p: (props) => <p dir="auto" {...props} />,
  ul: (props) => <ul dir="auto" {...props} />,
  ol: (props) => <ol dir="auto" {...props} />,
  li: (props) => <li dir="auto" {...props} />,
  h1: (props) => <h1 dir="auto" {...props} />,
  h2: (props) => <h2 dir="auto" {...props} />,
  h3: (props) => <h3 dir="auto" {...props} />,
  h4: (props) => <h4 dir="auto" {...props} />,
  blockquote: (props) => <blockquote dir="auto" {...props} />,
  table: (props) => (
    <div className="md-table-wrap">
      <table dir="auto" {...props} />
    </div>
  ),
};

function MessageBubble({ message, streaming = false }) {
  const { t } = useI18n();
  const isUser = message.role === "user";

  return (
    <motion.div
      className={`msg msg--${message.role}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {isUser ? (
        <div className="msg__user-bubble">
          {message.attachments?.length > 0 && (
            <ul className="msg__attachments">
              {message.attachments.map((name) => (
                <li key={name}>
                  <Paperclip size={12} />
                  <span>{name}</span>
                </li>
              ))}
            </ul>
          )}
          {/* dir="auto" so an Arabic question aligns right even in the LTR UI */}
          <p className="msg__user-text" dir="auto">
            {message.content}
          </p>
        </div>
      ) : (
        <div className="msg__assistant">
          <div className="msg__markdown" dir="auto">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {message.content}
            </ReactMarkdown>
            {streaming && <span className="msg__cursor" aria-hidden="true" />}
          </div>
          {message.error && <p className="msg__error">{message.error}</p>}
          {message.interrupted && (
            <p className="msg__error">{t("chat.interrupted")}</p>
          )}
        </div>
      )}
    </motion.div>
  );
}

export default memo(MessageBubble);
