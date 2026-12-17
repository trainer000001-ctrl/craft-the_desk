import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, FileUp, Globe, Mic, Plus, Sparkles, Square, Wand2, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { detectCaptureType } from '@craft/core';

interface UniversalCaptureProps {
  compact?: boolean;
  hideInboxLink?: boolean;
  onCaptured?: (inboxId: string) => void;
}

const MULTIMODAL_MIME_RE = /^(application\/pdf|image\/(png|jpeg|webp))$/i;
const PUBLIC_URL_RE = /^https?:\/\/[^\s]+$/i;

export function UniversalCapture({
  compact = false,
  hideInboxLink = false,
  onCaptured,
}: UniversalCaptureProps) {
  const {
    captureToInbox,
    captureMultimodalFile,
    captureVoiceAudio,
    captureLiveUrl,
    aiAvailable,
    navigate,
  } = useWorkspace();

  const [input, setInput] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedFileName, setAttachedFileName] = useState<string | undefined>(undefined);
  const [runAi, setRunAi] = useState(true);
  const [fetchLiveUrl, setFetchLiveUrl] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const isBinaryMultimodal = useMemo(() => {
    if (!attachedFile) return false;
    return (
      MULTIMODAL_MIME_RE.test(attachedFile.type) ||
      /\.(pdf|png|jpe?g|webp)$/i.test(attachedFile.name)
    );
  }, [attachedFile]);

  const isUrlInput = useMemo(() => PUBLIC_URL_RE.test(input.trim()), [input]);

  const preview = useMemo(() => {
    if (!input.trim() && !attachedFileName) return null;
    return detectCaptureType(input || attachedFileName || '', attachedFileName);
  }, [input, attachedFileName]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setAttachedFile(file);
    setAttachedFileName(file.name);
    setValidationError(null);
    try {
      if (file.type.startsWith('text/') || /\.(md|txt|json|csv|ts|js)$/i.test(file.name)) {
        const text = await file.text();
        setInput(text.slice(0, 6000));
      } else {
        setInput((prev) =>
          prev.trim()
            ? prev
            : `Vision capture queued for ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`
        );
      }
    } catch {
      setInput((prev) => prev || `Uploaded file: ${file.name}`);
    }
  };

  const toggleVoiceRecording = async () => {
    setValidationError(null);
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setValidationError('Voice recording requires a browser microphone with MediaRecorder support.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) return;
        setTranscribing(true);
        const res = await captureVoiceAudio(blob);
        setTranscribing(false);
        if (res.transcript) {
          setInput((prev) => (prev.trim() ? `${prev.trim()}\n\n${res.transcript}` : res.transcript || ''));
        } else if (res.error) {
          setValidationError(res.error);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setValidationError('Microphone permission denied or unavailable on this device.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() && !attachedFile) {
      setValidationError('Enter a note, paste a URL, record voice, or attach a PDF/image before capturing.');
      return;
    }
    setValidationError(null);
    setSubmitting(true);

    let createdId: string | null = null;
    if (attachedFile && isBinaryMultimodal) {
      createdId = await captureMultimodalFile(attachedFile, input.trim() || undefined);
    } else if (isUrlInput && fetchLiveUrl) {
      createdId = await captureLiveUrl(input.trim());
    } else {
      createdId = await captureToInbox(input, {
        fileName: attachedFileName,
        runAiExtraction: runAi && Boolean(aiAvailable),
      });
    }

    setInput('');
    setAttachedFile(null);
    setAttachedFileName(undefined);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setSubmitting(false);

    if (createdId && onCaptured) {
      onCaptured(createdId);
    }
  };

  return (
    <section
      aria-label="Universal Capture"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
      className={`border transition-colors ${
        isDragging
          ? 'border-[var(--craft-accent)] bg-[var(--craft-surface-raised)]'
          : 'border-[var(--craft-border-strong)] bg-[var(--craft-surface)]'
      } ${compact ? 'p-4' : 'p-4 md:p-5'}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div className="flex items-baseline gap-3">
          <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-accent)]">
            UNIVERSAL CAPTURE
          </h2>
          <span className="text-xs text-[var(--craft-text-secondary)]">
            Drop PDF/Image, paste a live URL, record voice, or capture a note.
          </span>
        </div>
        {preview && (
          <span className="font-mono text-[11px] text-[var(--craft-lime)]">
            {isBinaryMultimodal
              ? 'Vision Mode · PDF / Image extraction'
              : isUrlInput && fetchLiveUrl
                ? 'Live URL Reader · url_context extraction'
                : `Detected: ${preview.type} · queues in Inbox`}
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor={compact ? 'modal-capture-input' : 'desk-capture-input'} className="sr-only">
            Write a thought, paste a URL, or drop a PDF/image document
          </label>
          <textarea
            id={compact ? 'modal-capture-input' : 'desk-capture-input'}
            rows={compact ? 4 : 2}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (validationError) setValidationError(null);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
            placeholder="Write a research note, paste a public URL (arXiv/GitHub/article), record voice, or drop a PDF/screenshot..."
            className="flex-1 resize-none border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3.5 py-2.5 text-sm text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)] focus:border-[var(--craft-accent)] focus:outline-none"
          />

          <div className="flex sm:flex-col gap-2 shrink-0">
            <button
              type="submit"
              disabled={submitting || transcribing}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {submitting
                ? isBinaryMultimodal
                  ? 'Reading Vision...'
                  : isUrlInput && fetchLiveUrl
                    ? 'Fetching URL...'
                    : 'Capturing...'
                : 'Capture'}
            </button>

            <div className="flex gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.md,.txt,.json,.csv"
                onChange={(e) => void handleFiles(e.target.files)}
                className="hidden"
                aria-label="Upload PDF, image, or text file to Universal Capture"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach PDF, image, or Markdown file"
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 border border-[var(--craft-border)] bg-[var(--craft-surface-raised)] text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:border-[var(--craft-border-strong)] whitespace-nowrap cursor-pointer"
              >
                <FileUp className="h-3.5 w-3.5" />
                PDF/Img
              </button>

              <button
                type="button"
                onClick={() => void toggleVoiceRecording()}
                disabled={transcribing}
                aria-label={recording ? 'Stop voice recording' : 'Record voice note'}
                className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 border text-xs whitespace-nowrap cursor-pointer ${
                  recording
                    ? 'border-[var(--craft-danger)] bg-[var(--craft-danger)]/15 text-[var(--craft-danger)]'
                    : 'border-[var(--craft-border)] bg-[var(--craft-surface-raised)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:border-[var(--craft-border-strong)]'
                }`}
              >
                {recording ? <Square className="h-3 w-3" /> : <Mic className="h-3.5 w-3.5" />}
                {transcribing ? 'Transcribing...' : recording ? 'Stop' : 'Voice'}
              </button>
            </div>
          </div>
        </div>

        {validationError && (
          <p role="alert" className="text-xs text-[var(--craft-danger)]">
            {validationError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--craft-text-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            {isUrlInput ? (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-[var(--craft-lime)]">
                <input
                  type="checkbox"
                  checked={fetchLiveUrl}
                  onChange={(e) => setFetchLiveUrl(e.target.checked)}
                  className="accent-[var(--craft-accent)]"
                />
                <Globe className="h-3 w-3" />
                <span>Fetch & extract live webpage (url_context)</span>
              </label>
            ) : (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={runAi}
                  onChange={(e) => setRunAi(e.target.checked)}
                  className="accent-[var(--craft-accent)]"
                />
                <Wand2 className="h-3 w-3 text-[var(--craft-text-secondary)]" />
                <span>Run AI extraction after capture</span>
              </label>
            )}

            {attachedFileName && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[var(--craft-text)] border border-[var(--craft-border)] px-2 py-0.5 bg-[var(--craft-bg)]">
                {isBinaryMultimodal && <Sparkles className="h-3 w-3 text-[var(--craft-accent)]" />}
                <span>{attachedFileName}</span>
                <button
                  type="button"
                  aria-label="Remove attached file"
                  onClick={() => {
                    setAttachedFile(null);
                    setAttachedFileName(undefined);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>

          {!hideInboxLink && (
            <button
              type="button"
              onClick={() => navigate('inbox')}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer"
            >
              Review Inbox queue
              <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
