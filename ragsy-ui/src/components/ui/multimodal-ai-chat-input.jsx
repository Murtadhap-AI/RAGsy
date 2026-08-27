'use client';
/*
 * Based on the 21st.dev "Multimodal AI Chat Input" component
 * (aghasisahakyan1/multimodal-ai-chat-input), adapted for this app:
 *
 *  - the registry ships a light theme (bg-white / text-black); every colour is
 *    now a CSS variable from index.css, so it follows the dark/light toggle
 *  - its `uploadFile` was a mock (setTimeout + URL.createObjectURL); uploads
 *    now go through the injected `onUploadFile`, i.e. the real POST /upload
 *  - `accept` is a prop fed from the backend's own format list, instead of the
 *    hardcoded image/video/audio list
 *  - the built-in SuggestedActions ("brainstorm a new hobby") were dropped
 *  - LAYOUT: the registry floats the attach/send buttons on top of the
 *    textarea and relies on `pb-10` to keep them clear of the text. At one
 *    line the box is too short and the paperclip lands on the placeholder, so
 *    the controls now sit in their own row below the textarea — overlap is
 *    structurally impossible at any height.
 */
import React, { useCallback, useEffect, useRef, useState, memo } from 'react';

import equal from 'fast-deep-equal';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2 as LoaderIcon, X as XIcon } from 'lucide-react';
import { cva } from 'class-variance-authority';
import { twMerge } from 'tailwind-merge';

const clsx = (...args) => args.filter(Boolean).join(' ');

const cn = (...inputs) => twMerge(clsx(inputs));

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--composer-bg)] disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--send-bg)] text-[var(--send-fg)] hover:bg-[var(--accent)] hover:text-white',
        destructive: 'bg-[var(--error)] text-white',
        outline:
          'border border-[var(--border)] bg-transparent text-[var(--text)] hover:bg-[var(--surface-hover)]',
        secondary: 'bg-[var(--bubble-user)] text-[var(--text)]',
        ghost:
          'text-[var(--text-dim)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
        link: 'text-[var(--accent)] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-md px-3',
        lg: 'h-11 rounded-md px-8',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

const Button = React.forwardRef(({ className, variant, size, ...props }, ref) => (
  <button
    className={cn(buttonVariants({ variant, size, className }))}
    ref={ref}
    {...props}
  />
));
Button.displayName = 'Button';

const StopIcon = ({ size = 16 }) => (
  <svg height={size} width={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <rect x="3" y="3" width="10" height="10" rx="1.5" />
  </svg>
);

const PaperclipIcon = ({ size = 16 }) => (
  <svg
    height={size}
    width={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
  </svg>
);

const ArrowUpIcon = ({ size = 16 }) => (
  <svg
    height={size}
    width={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 19V5M5 12l7-7 7 7" />
  </svg>
);

const FORMAT_ICONS = {
  pdf: '📕',
  docx: '📘',
  pptx: '📙',
  xlsx: '📗',
  xlsm: '📗',
  csv: '📊',
  tsv: '📊',
  md: '📝',
  markdown: '📝',
  rst: '📝',
  txt: '📄',
  log: '🧾',
  json: '🧩',
  html: '🌐',
  htm: '🌐',
};

const PreviewAttachment = ({ attachment, isUploading = false }) => {
  const { name } = attachment;
  const extension = name?.split('.').pop()?.toLowerCase() ?? '';

  return (
    <div data-testid="input-attachment-preview" className="flex flex-col gap-1">
      <div className="relative flex h-14 w-[70px] flex-col items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        <span className="text-base leading-none" aria-hidden="true">
          {FORMAT_ICONS[extension] ?? '📄'}
        </span>
        <span className="mt-1 text-[10px] font-semibold tracking-wide text-[var(--text-dim)]">
          {extension.toUpperCase() || 'FILE'}
        </span>

        {isUploading && (
          <div
            data-testid="input-attachment-loader"
            className="absolute inset-0 flex items-center justify-center bg-[var(--composer-bg)]/75 text-[var(--accent)]"
          >
            <LoaderIcon className="size-4 animate-spin" />
          </div>
        )}
      </div>
      <div className="max-w-[70px] truncate text-[11px] text-[var(--text-dim)]" title={name}>
        {name}
      </div>
    </div>
  );
};

function PureAttachmentsButton({ fileInputRef, disabled, label }) {
  return (
    <Button
      data-testid="attachments-button"
      type="button"
      className="size-8 rounded-full p-0 [&_svg]:size-[17px]"
      onClick={(event) => {
        event.preventDefault();
        fileInputRef.current?.click();
      }}
      disabled={disabled}
      variant="ghost"
      aria-label={label}
      title={label}
    >
      <PaperclipIcon size={17} />
    </Button>
  );
}

const AttachmentsButton = memo(
  PureAttachmentsButton,
  (prev, next) => prev.disabled === next.disabled && prev.label === next.label
);

function PureStopButton({ onStop, label }) {
  return (
    <Button
      data-testid="stop-button"
      type="button"
      className="size-8 rounded-full bg-[var(--accent)] p-0 text-white hover:bg-[var(--accent-hover)] hover:text-white [&_svg]:size-[14px]"
      onClick={(event) => {
        event.preventDefault();
        onStop();
      }}
      aria-label={label}
      title={label}
    >
      <StopIcon size={14} />
    </Button>
  );
}

const StopButton = memo(
  PureStopButton,
  (prev, next) => prev.onStop === next.onStop && prev.label === next.label
);

function PureSendButton({
  submitForm,
  input,
  uploadQueue,
  attachments,
  canSend,
  isGenerating,
  label,
}) {
  const isDisabled =
    uploadQueue.length > 0 || !canSend || isGenerating || input.trim().length === 0;

  return (
    <Button
      data-testid="send-button"
      type="button"
      className="size-8 rounded-full p-0 disabled:bg-[var(--send-disabled-bg)] disabled:text-[var(--send-disabled-fg)] [&_svg]:size-[16px]"
      onClick={(event) => {
        event.preventDefault();
        submitForm();
      }}
      disabled={isDisabled}
      aria-label={label}
      title={label}
    >
      <ArrowUpIcon size={16} />
    </Button>
  );
}

const SendButton = memo(PureSendButton, (prevProps, nextProps) => {
  if (prevProps.input !== nextProps.input) return false;
  if (prevProps.label !== nextProps.label) return false;
  if (prevProps.canSend !== nextProps.canSend) return false;
  if (prevProps.isGenerating !== nextProps.isGenerating) return false;
  if (prevProps.uploadQueue.length !== nextProps.uploadQueue.length) return false;
  if (prevProps.attachments.length > 0 && !equal(prevProps.attachments, nextProps.attachments))
    return false;
  return true;
});

const MAX_TEXTAREA_PX = 220;

function PureMultimodalInput({
  attachments,
  setAttachments,
  onSendMessage,
  onStopGenerating,
  onUploadFile,
  onUploadError,
  isGenerating,
  canSend = true,
  accept,
  placeholder = 'Send a message...',
  maxFileSizeMb = 25,
  labels = {},
  className,
}) {
  const {
    attach = 'Attach a document',
    send = 'Send message',
    stop = 'Stop generating',
    drop = 'Drop to attach',
    remove = 'Remove {name}',
    inputAria = 'Message the assistant',
    tooLarge = '{name} is larger than {size} MB',
    addFailed = "Couldn't add that file.",
  } = labels;
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragDepth = useRef(0);

  const [input, setInput] = useState('');
  const [uploadQueue, setUploadQueue] = useState([]);
  const [isDragging, setIsDragging] = useState(false);

  const adjustHeight = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    // An empty <textarea> reports its *wrapped placeholder* as scrollHeight, so
    // on any width where the placeholder wraps (mobile, a narrow window) the box
    // used to balloon to 3–4 rows before a single character was typed. Stay one
    // row until there is real content, then grow to fit it.
    if (!textarea.value) {
      textarea.style.overflowY = 'hidden';
      return;
    }
    const next = Math.min(textarea.scrollHeight, MAX_TEXTAREA_PX);
    textarea.style.height = `${next}px`;
    textarea.style.overflowY = textarea.scrollHeight > MAX_TEXTAREA_PX ? 'auto' : 'hidden';
  };

  const resetHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.rows = 1;
      adjustHeight();
    }
  }, []);

  useEffect(() => {
    if (textareaRef.current) adjustHeight();
  }, [input]);

  const handleInput = (event) => setInput(event.target.value);

  const processFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || []);
      if (files.length === 0) return;

      const maxBytes = maxFileSizeMb * 1024 * 1024;
      const oversized = files.filter((file) => file.size > maxBytes);
      const valid = files.filter((file) => file.size <= maxBytes);

      for (const file of oversized) {
        onUploadError?.(
          tooLarge.replace('{name}', file.name).replace('{size}', String(maxFileSizeMb))
        );
      }
      if (valid.length === 0) return;

      setUploadQueue((queue) => [...queue, ...valid.map((file) => file.name)]);

      for (const file of valid) {
        try {
          // Real indexing round-trip — the registry's mock returned a blob URL.
          const indexed = await onUploadFile(file);
          setAttachments((current) => [
            ...current,
            {
              name: indexed?.file ?? file.name,
              contentType: file.type || 'application/octet-stream',
              size: file.size,
              chunks: indexed?.indexed_chunks,
            },
          ]);
        } catch (error) {
          onUploadError?.(error?.message || addFailed);
        } finally {
          setUploadQueue((queue) => queue.filter((name) => name !== file.name));
        }
      }
    },
    [addFailed, maxFileSizeMb, onUploadError, onUploadFile, setAttachments, tooLarge]
  );

  const handleFileChange = useCallback(
    async (event) => {
      const files = event.target.files;
      // Clear first so picking the same file twice still fires a change event.
      if (fileInputRef.current) fileInputRef.current.value = '';
      await processFiles(files);
    },
    [processFiles]
  );

  const handleRemoveAttachment = useCallback(
    (attachmentToRemove) => {
      setAttachments((current) =>
        current.filter((item) => item.name !== attachmentToRemove.name)
      );
    },
    [setAttachments]
  );

  const submitForm = useCallback(() => {
    if (input.trim().length === 0) return;

    onSendMessage({ input, attachments });

    setInput('');
    setAttachments([]);
    resetHeight();
    textareaRef.current?.focus();
  }, [input, attachments, onSendMessage, setAttachments, resetHeight]);

  const isAttachmentDisabled = isGenerating || uploadQueue.length > 0;
  const isBusy = !canSend || isGenerating || uploadQueue.length > 0;

  return (
    <div
      className={cn(
        'relative flex w-full flex-col gap-1.5 rounded-[24px] border px-3 py-2 transition-colors',
        'border-[var(--border)] bg-[var(--composer-bg)] shadow-[var(--shadow)]',
        'focus-within:border-[var(--focus-border)]',
        isDragging && 'border-[var(--accent)]',
        className
      )}
      onDragEnter={(event) => {
        if (!event.dataTransfer?.types?.includes('Files')) return;
        dragDepth.current += 1;
        setIsDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setIsDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        dragDepth.current = 0;
        setIsDragging(false);
        if (!isAttachmentDisabled) processFiles(event.dataTransfer.files);
      }}
    >
      <input
        type="file"
        className="pointer-events-none fixed -top-4 -start-4 size-0.5 opacity-0"
        ref={fileInputRef}
        multiple
        onChange={handleFileChange}
        tabIndex={-1}
        disabled={isAttachmentDisabled}
        accept={accept}
      />

      <AnimatePresence>
        {(attachments.length > 0 || uploadQueue.length > 0) && (
          <motion.div
            data-testid="attachments-preview"
            className="flex flex-row items-end gap-2.5 overflow-x-auto px-1 pt-1 pb-1"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            {attachments.map((attachment) => (
              <div key={attachment.name} className="group relative">
                <PreviewAttachment attachment={attachment} />
                <Button
                  type="button"
                  variant="destructive"
                  className="absolute top-[-6px] end-[-6px] z-20 flex size-5 items-center justify-center rounded-full p-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [&_svg]:size-3"
                  onClick={() => handleRemoveAttachment(attachment)}
                  aria-label={remove.replace('{name}', attachment.name)}
                >
                  <XIcon />
                </Button>
              </div>
            ))}
            {uploadQueue.map((filename, index) => (
              <PreviewAttachment
                key={`upload-${filename}-${index}`}
                attachment={{ name: filename, contentType: '', size: 0 }}
                isUploading
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <textarea
        data-testid="multimodal-input"
        ref={textareaRef}
        placeholder={placeholder}
        value={input}
        onChange={handleInput}
        rows={1}
        autoFocus
        dir="auto"
        disabled={!canSend || uploadQueue.length > 0}
        aria-label={inputAria}
        className={cn(
          'w-full resize-none border-none bg-transparent px-2 pt-1 pb-0.5 text-[15px] leading-relaxed',
          'text-[var(--text)] placeholder:text-[var(--text-dim)]',
          'focus:outline-none disabled:cursor-not-allowed disabled:opacity-60'
        )}
        onPaste={(event) => {
          const files = Array.from(event.clipboardData?.files ?? []);
          if (files.length > 0 && !isAttachmentDisabled) {
            event.preventDefault();
            processFiles(files);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (!isBusy && input.trim().length > 0) submitForm();
          }
        }}
      />

      {/* Controls live in their own row: the registry floated them over the
          textarea, which collided with the placeholder at one line. */}
      <div className="flex items-center justify-between gap-2">
        <AttachmentsButton
          fileInputRef={fileInputRef}
          disabled={isAttachmentDisabled}
          label={attach}
        />

        {isGenerating ? (
          <StopButton onStop={onStopGenerating} label={stop} />
        ) : (
          <SendButton
            submitForm={submitForm}
            input={input}
            uploadQueue={uploadQueue}
            attachments={attachments}
            canSend={canSend}
            isGenerating={isGenerating}
            label={send}
          />
        )}
      </div>

      <AnimatePresence>
        {isDragging && (
          <motion.div
            className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[24px] bg-[var(--accent-soft)] text-sm font-semibold text-[var(--accent)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {drop}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const MultimodalInput = memo(PureMultimodalInput);

export { PureMultimodalInput, MultimodalInput };
export default MultimodalInput;
