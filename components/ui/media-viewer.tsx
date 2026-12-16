"use client";

/**
 * Media preview: images, videos (with poster) and PDFs. Private media uses
 * short-lived signed URLs; `refresh` fetches a new one when it has expired
 * (staff document links last 60 seconds).
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExternalLink, FileText, RefreshCw } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinners";
import type { MediaView } from "@/lib/api/types";
import { type MediaVariant, mediaSrc } from "@/lib/media";
import { cn } from "@/lib/utils";

function expired(media: MediaView): boolean {
  return media.expiresAt !== null && Date.parse(media.expiresAt) < Date.now();
}

/** Inline preview of one media item (no dialog). */
export function MediaPreview({
  media,
  className,
  alt = "",
  variant = "w720",
}: {
  media: MediaView;
  className?: string;
  alt?: string;
  /** Smallest variant that covers the rendered size; avatars and logos use `w320`. */
  variant?: MediaVariant;
}) {
  if (!media.url) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-md bg-muted text-xs text-muted-foreground",
          className,
        )}
      >
        {media.status === "FAILED" ? "Processing failed" : "Processing…"}
      </div>
    );
  }
  if (media.mime.startsWith("image/")) {
    return (
      // biome-ignore lint/performance/noImgElement: signed URLs from storage cannot go through next/image
      <img
        src={mediaSrc(media, variant)}
        alt={alt}
        className={cn("rounded-md object-cover", className)}
        loading="lazy"
      />
    );
  }
  if (media.mime.startsWith("video/")) {
    return (
      // biome-ignore lint/a11y/useMediaCaption: user-generated reels and auditions have no caption tracks
      <video
        src={media.url}
        poster={media.posterUrl ?? undefined}
        controls
        preload="metadata"
        className={cn("rounded-md bg-black", className)}
      />
    );
  }
  return (
    <a
      href={media.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "flex items-center gap-2 rounded-md border border-border p-3 text-sm hover:bg-hover",
        className,
      )}
    >
      <FileText className="h-4 w-4" aria-hidden /> Open document
      <ExternalLink className="ml-auto h-3.5 w-3.5" aria-hidden />
    </a>
  );
}

/** Thumbnail grid; click opens a dialog. `refresh` re-signs expired links. */
export function MediaGallery({
  items,
  refresh,
  emptyLabel = "No files",
}: {
  items: MediaView[];
  refresh?: (media: MediaView) => Promise<MediaView>;
  emptyLabel?: string;
}) {
  const [open, setOpen] = useState<MediaView | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const show = async (media: MediaView) => {
    if (refresh && (expired(media) || !media.url)) {
      setLoadingId(media.id);
      try {
        setOpen(await refresh(media));
      } finally {
        setLoadingId(null);
      }
    } else setOpen(media);
  };

  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((media, index) => (
          <li key={media.id}>
            <button
              type="button"
              disabled={loadingId === media.id}
              onClick={() => show(media)}
              className="group relative block aspect-square w-full overflow-hidden rounded-md border border-border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-80"
              aria-label={`Open file ${index + 1}`}
            >
              {media.mime.startsWith("image/") &&
              media.url &&
              !expired(media) ? (
                // biome-ignore lint/performance/noImgElement: signed storage URL
                <img
                  src={mediaSrc(media, "w320")}
                  alt=""
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  loading="lazy"
                />
              ) : (
                <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
                  <FileText className="h-5 w-5" aria-hidden />
                  {media.mime.split("/")[1]?.toUpperCase()}
                </span>
              )}
              {loadingId === media.id && (
                <span className="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-[1px]">
                  <Spinner size="sm" aria-label="Opening file" />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <Dialog
        open={open !== null}
        onOpenChange={(next) => !next && setOpen(null)}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Preview</DialogTitle>
          </DialogHeader>
          {open && (
            <div className="space-y-3">
              {open.mime === "application/pdf" && open.url ? (
                <iframe
                  title="Document preview"
                  src={open.url}
                  className="h-[65vh] w-full rounded-md border border-border"
                  sandbox="allow-same-origin"
                />
              ) : (
                <MediaPreview
                  media={open}
                  className="max-h-[65vh] w-full object-contain"
                />
              )}
              <div className="flex justify-end gap-2">
                {refresh && (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={refreshing}
                    onClick={async () => {
                      setRefreshing(true);
                      try {
                        setOpen(await refresh(open));
                      } finally {
                        setRefreshing(false);
                      }
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Refresh link
                  </Button>
                )}
                {open.url && (
                  <Button variant="outline" size="sm" asChild>
                    <a
                      href={open.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open in new tab
                    </a>
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
