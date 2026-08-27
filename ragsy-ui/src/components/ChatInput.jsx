import { useCallback, useState } from "react";
import MultimodalInput from "./ui/multimodal-ai-chat-input";
import { acceptAttr, formatList, isSupported } from "../lib/formats";
import { useI18n } from "../i18n/LanguageProvider";
import "./ChatInput.css";

/**
 * Wrapper around the 21st.dev multimodal input: owns the attachment list and
 * translates the component's ({ input, attachments }) payload into the shape
 * App expects, plus the guard that keeps unsupported files off the wire.
 */
export default function ChatInput({
  onSend,
  onStop,
  onAttach,
  onAttachError,
  formats,
  streaming = false,
  disabled = false,
  placeholder = "Ask anything about your documents…",
}) {
  const { t } = useI18n();
  const [attachments, setAttachments] = useState([]);

  const handleUpload = useCallback(
    async (file) => {
      // The backend answers 415 for these anyway; failing here keeps the
      // round-trip (and the file write) out of it entirely.
      if (!isSupported(file.name, formats)) {
        throw new Error(
          `${t("error.unsupported")} (${formatList(formats)})`,
        );
      }
      return onAttach?.(file);
    },
    [formats, onAttach, t],
  );

  const handleSendMessage = useCallback(
    ({ input, attachments: sent }) => {
      const question = input.trim();
      if (!question) return;
      onSend?.(
        question,
        sent.map((attachment) => attachment.name),
      );
    },
    [onSend],
  );

  return (
    <div className="composer">
      <MultimodalInput
        attachments={attachments}
        setAttachments={setAttachments}
        onSendMessage={handleSendMessage}
        onStopGenerating={onStop}
        onUploadFile={handleUpload}
        onUploadError={onAttachError}
        isGenerating={streaming}
        canSend={!disabled}
        accept={acceptAttr(formats)}
        placeholder={placeholder}
        labels={{
          attach: t("composer.attach"),
          send: t("composer.send"),
          stop: t("composer.stop"),
          drop: t("composer.drop"),
          remove: t("composer.remove"),
          inputAria: t("chat.inputAria"),
          tooLarge: t("error.tooLarge"),
          addFailed: t("error.addFile"),
        }}
      />
      <p className="composer__hint">{t("chat.hint")}</p>
    </div>
  );
}
