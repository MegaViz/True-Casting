"use client";

/**
 * Shared pagination bar with rows-per-page selector, range summary, and
 * previous/next controls for both client-sliced tables and cursor-paged APIs.
 */
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { OptionSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export interface TablePaginationProps {
  /** 0-based page index. */
  pageIndex: number;
  pageSize: number;
  pageSizeOptions?: readonly number[];
  /** Count of rows currently displayed on this page. */
  currentCount: number;
  /** Known total row count (client-side arrays). Omit for keyset cursors. */
  totalItems?: number;
  /** Whether a next page exists (used when `totalItems` is omitted). */
  hasNextPage?: boolean;
  /** Loading state when fetching the next cursor page. */
  isFetchingNext?: boolean;
  onPageChange: (nextPageIndex: number) => void;
  onPageSizeChange: (nextPageSize: number) => void;
  className?: string;
}

export function TablePagination({
  pageIndex,
  pageSize,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  currentCount,
  totalItems,
  hasNextPage,
  isFetchingNext = false,
  onPageChange,
  onPageSizeChange,
  className,
}: TablePaginationProps) {
  const totalPages =
    totalItems !== undefined
      ? Math.max(1, Math.ceil(totalItems / pageSize))
      : undefined;
  const canPrevious = pageIndex > 0;
  const canNext =
    totalPages !== undefined
      ? pageIndex + 1 < totalPages
      : Boolean(hasNextPage);

  const start = currentCount === 0 ? 0 : pageIndex * pageSize + 1;
  const end = currentCount === 0 ? 0 : pageIndex * pageSize + currentCount;

  const sizeOptions = pageSizeOptions.map((size) => ({
    value: String(size),
    label: `${size} rows`,
  }));

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 border-t border-border bg-surface-raised/40 px-4 py-2.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <p className="tabular-nums">
        {totalItems !== undefined ? (
          totalItems === 0 ? (
            "0 rows"
          ) : (
            <>
              Showing{" "}
              <span className="font-medium text-foreground">
                {start}–{end}
              </span>{" "}
              of{" "}
              <span className="font-medium text-foreground">
                {totalItems.toLocaleString("en-IN")}
              </span>
            </>
          )
        ) : currentCount === 0 ? (
          "0 rows"
        ) : (
          <>
            Showing{" "}
            <span className="font-medium text-foreground">
              {start}–{end}
            </span>
          </>
        )}
      </p>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="flex items-center gap-1.5">
          <span className="hidden sm:inline">Rows</span>
          <OptionSelect
            value={String(pageSize)}
            onValueChange={(value) => onPageSizeChange(Number(value))}
            options={sizeOptions}
            aria-label="Rows per page"
            className="h-control-sm w-28 text-xs"
          />
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!canPrevious || isFetchingNext}
            onClick={() => onPageChange(pageIndex - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden sm:inline">Prev</span>
          </Button>
          <span className="min-w-16 px-2 text-center font-medium tabular-nums text-foreground">
            {totalPages !== undefined
              ? `${pageIndex + 1} / ${totalPages}`
              : `Page ${pageIndex + 1}`}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={isFetchingNext}
            disabled={!canNext}
            onClick={() => onPageChange(pageIndex + 1)}
            aria-label="Next page"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
