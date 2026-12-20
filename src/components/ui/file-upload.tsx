"use client";

/**
 * Drag-and-drop uploader for one or more files of a media kind. Checks type
 * and size against the API's media policy (from /public/app-config) before
 * uploading, shows per-file progress, and supports cancel and retry.
 */
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FileUp, Loader2, X } from "@/components/ui/icons";
import type { MediaKind, MediaView } from "@/lib/api/types";
import { formatBytes } from "@/lib/format";
import {
  type UploadProgress,
  uploadErrorMessage,
  uploadFile,
  validateFile,
} from "@/lib/upload/uploader";
import { cn } from "@/lib/utils";
import { useAppConfig } from "@/services/catalog";

interface Item {
  key: string;
  file: File;
  progress: UploadProgress | null;
  error: string | null;
  controller: AbortController;
}

const PHASE_LABEL: Record<UploadProgress["phase"], string> = {
  validating: "Checking",
  uploading: "Uploading",
  finishing: "Finishing",
  processing: "Processing",
  ready: "Done",
  failed: "Failed",
};

export function FileUpload({
  kind,
  multiple = false,
  maxFiles = 1,
  label = "Upload a file",
  hint,
  disabled,
  onUploaded,
}: {
  kind: MediaKind;
  multiple?: boolean;
  maxFiles?: number;
  label?: string;
  hint?: string;
  disabled?: boolean;
  onUploaded: (media: MediaView) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const config = useAppConfig();
  const limit = config.data?.mediaLimits[kind];

  const update = (key: string, patch: Partial<Item>) =>
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );

  const start = (file: File) => {
    const key = `${file.name}-${file.size}-${Date.now()}-${Math.random()}`;
    const controller = new AbortController();
    const invalid = validateFile(file, limit);
    setItems((current) => [
      ...current,
      { key, file, progress: null, error: invalid, controller },
    ]);
    if (invalid) return;
    uploadFile(file, {
      kind,
      limit,
      signal: controller.signal,
      onProgress: (progress) => update(key, { progress }),
    })
      .then((media) => {
        onUploaded(media);
        setItems((current) => current.filter((item) => item.key !== key));
      })
      .catch((error: unknown) =>
        update(key, { error: uploadErrorMessage(error) }),
      );
  };

  const accept = (files: FileList | null) => {
    if (!files || disabled) return;
    const list = Array.from(files).slice(0, multiple ? maxFiles : 1);
    for (const file of list) start(file);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          accept(event.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-strong bg-muted/30 px-4 py-6 text-center transition-colors hover:bg-hover",
          dragging && "border-brand bg-brand/5",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        <FileUp className="h-5 w-5 text-muted-foreground" aria-hidden />
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">
          {hint ??
            (limit
              ? `${limit.mimeTypes.map((m) => m.split("/")[1]?.toUpperCase()).join(", ")} · up to ${formatBytes(limit.maxBytes)}`
              : "Drag a file here or click to browse")}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="sr-only"
          multiple={multiple}
          accept={limit?.mimeTypes.join(",")}
          disabled={disabled}
          onChange={(event) => accept(event.target.files)}
        />
      </label>
      {items.length > 0 && (
        <ul className="space-y-1.5" aria-live="polite">
          {items.map((item) => {
            const percent = item.progress
              ? Math.round(
                  (item.progress.loaded / Math.max(item.progress.total, 1)) *
                    100,
                )
              : 0;
            return (
              <li
                key={item.key}
                className="flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm">{item.file.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {item.error
                        ? "Failed"
                        : item.progress
                          ? `${PHASE_LABEL[item.progress.phase]} ${item.progress.phase === "uploading" ? `${percent}%` : ""}`
                          : "Starting"}
                    </span>
                  </div>
                  {item.error ? (
                    <p className="mt-1 text-xs text-destructive" role="alert">
                      {item.error}
                    </p>
                  ) : (
                    <div
                      className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-valuenow={percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Upload progress for ${item.file.name}`}
                    >
                      <div
                        className="h-full bg-brand transition-[width]"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  )}
                </div>
                {item.error ? (
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setItems((current) =>
                          current.filter((other) => other.key !== item.key),
                        );
                        start(item.file);
                      }}
                    >
                      Retry
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Dismiss"
                      onClick={() =>
                        setItems((current) =>
                          current.filter((other) => other.key !== item.key),
                        )
                      }
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Cancel upload of ${item.file.name}`}
                    onClick={() => item.controller.abort()}
                  >
                    {item.progress?.phase === "processing" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <X className="h-3.5 w-3.5" />
                    )}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
