"use client";

/**
 * Data table on TanStack Table + shared table primitives: server cursor
 * pagination or client-side pagination with a rows-per-page selector,
 * legacy "load more" support, sorting, column visibility, expandable rows,
 * row click, and loading / empty / error states.
 */
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
  type VisibilityState,
} from "@tanstack/react-table";
import { Fragment, type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  type EmptyIllustration,
  EmptyState,
} from "@/components/ui/empty-state";
import {
  ChevronDown,
  Columns3,
  SortAsc,
  SortDesc,
} from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DEFAULT_PAGE_SIZE_OPTIONS,
  TablePagination,
  type TablePaginationProps,
} from "@/components/ui/table-pagination";
import { errorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

export interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => unknown;
  /** Server/cursor pagination props (used by `useCursorPagination`). */
  pagination?: Omit<TablePaginationProps, "currentCount" | "className">;
  /** Enable client-side pagination + rows-per-page selector on `data`. */
  paginate?:
    | boolean
    | {
        defaultPageSize?: number;
        pageSizeOptions?: readonly number[];
      };
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onRowClick?: (row: T) => void;
  getRowId?: (row: T) => string;
  /** Optional expanded row renderer keyed by `getRowId`. */
  expandedRowId?: string | null;
  renderExpandedRow?: (row: T) => ReactNode;
  empty?: {
    title: string;
    description?: string;
    illustration?: EmptyIllustration;
  };
  /** Show the column visibility menu. */
  columnToggle?: boolean;
  caption?: string;
  /** Stack labeled cells on narrow screens; opt in for applicant tables. */
  mobileCards?: boolean;
  className?: string;
}

const SKELETON_CELL_WIDTHS = [
  "w-4/5 max-w-44",
  "w-24",
  "w-20",
  "w-16",
  "w-28",
  "w-14",
];

export function DataTable<T>({
  columns,
  data,
  isLoading,
  error,
  onRetry,
  pagination,
  paginate,
  hasMore,
  isLoadingMore,
  onLoadMore,
  onRowClick,
  getRowId,
  expandedRowId,
  renderExpandedRow,
  empty,
  columnToggle,
  caption,
  className,
  mobileCards = false,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [visibility, setVisibility] = useState<VisibilityState>({});
  const [retrying, setRetrying] = useState(false);

  const clientPaged = Boolean(paginate) && !pagination;
  const defaultClientSize =
    typeof paginate === "object" && paginate.defaultPageSize
      ? paginate.defaultPageSize
      : 25;
  const clientSizeOptions =
    typeof paginate === "object" && paginate.pageSizeOptions
      ? paginate.pageSizeOptions
      : DEFAULT_PAGE_SIZE_OPTIONS;

  const [clientPage, setClientPage] = useState({
    pageIndex: 0,
    pageSize: defaultClientSize,
  });

  // Clamp client page index when `data.length` shrinks after filtering.
  useEffect(() => {
    if (!clientPaged) return;
    const maxIndex = Math.max(
      0,
      Math.ceil(data.length / clientPage.pageSize) - 1,
    );
    if (clientPage.pageIndex > maxIndex) {
      setClientPage((prev) => ({ ...prev, pageIndex: maxIndex }));
    }
  }, [clientPaged, data.length, clientPage.pageIndex, clientPage.pageSize]);

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      columnVisibility: visibility,
      ...(clientPaged ? { pagination: clientPage } : {}),
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setVisibility,
    ...(clientPaged ? { onPaginationChange: setClientPage } : {}),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    ...(clientPaged ? { getPaginationRowModel: getPaginationRowModel() } : {}),
    getRowId: getRowId ? (row) => getRowId(row) : undefined,
  });

  if (error && data.length === 0) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-border bg-card p-8 text-center"
      >
        <p className="text-sm font-medium text-foreground">
          Could not load this list
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {errorMessage(error)}
        </p>
        {onRetry && (
          <div className="mt-4 flex justify-center">
            <Button
              variant="outline"
              size="sm"
              loading={retrying}
              onClick={async () => {
                setRetrying(true);
                try {
                  await Promise.resolve(onRetry());
                } finally {
                  setRetrying(false);
                }
              }}
            >
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  const visibleRows = table.getRowModel().rows;
  const visibleColumnCount = table.getVisibleLeafColumns().length;
  const skeletonRows = pagination?.pageSize
    ? Math.min(8, pagination.pageSize)
    : clientPaged
      ? Math.min(8, clientPage.pageSize)
      : 6;

  return (
    <div className={cn("space-y-2.5", className)}>
      {columnToggle && (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Columns3 className="h-3.5 w-3.5" /> Columns
                <ChevronDown className="h-3 w-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {table
                .getAllLeafColumns()
                .filter((column) => column.getCanHide())
                .map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) =>
                      column.toggleVisibility(!!value)
                    }
                  >
                    {typeof column.columnDef.header === "string"
                      ? column.columnDef.header
                      : column.id}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <Table
            className={mobileCards ? "max-sm:block max-sm:min-w-0" : undefined}
          >
            {caption && <caption className="sr-only">{caption}</caption>}
            <TableHeader
              className={cn(
                "bg-surface-raised/60",
                mobileCards && "max-sm:hidden",
              )}
            >
              {table.getHeaderGroups().map((group) => (
                <TableRow
                  key={group.id}
                  className="hover:bg-transparent border-border"
                >
                  {group.headers.map((header) => {
                    const sortable = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    return (
                      <TableHead
                        key={header.id}
                        aria-sort={
                          sorted === "asc"
                            ? "ascending"
                            : sorted === "desc"
                              ? "descending"
                              : undefined
                        }
                        className="h-9 px-3.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase whitespace-nowrap"
                      >
                        {header.isPlaceholder ? null : sortable ? (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 uppercase whitespace-nowrap hover:text-foreground focus-visible:outline-none max-sm:min-h-11 max-sm:min-w-11"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                            {sorted === "asc" ? (
                              <SortAsc className="h-3 w-3" animated={false} />
                            ) : sorted === "desc" ? (
                              <SortDesc className="h-3 w-3" animated={false} />
                            ) : null}
                          </button>
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody
              className={cn(
                "[&_tr:nth-child(odd)]:bg-transparent",
                mobileCards && "max-sm:block",
              )}
            >
              {isLoading && data.length === 0
                ? Array.from({ length: skeletonRows }, (_v, i) => (
                    <TableRow
                      key={`skeleton-row-${i}`}
                      className="hover:bg-transparent"
                    >
                      {table.getVisibleLeafColumns().map((column, colIdx) => (
                        <TableCell key={column.id} className="px-3.5 py-3">
                          <Skeleton
                            className={cn(
                              "h-4",
                              SKELETON_CELL_WIDTHS[
                                colIdx % SKELETON_CELL_WIDTHS.length
                              ],
                            )}
                            delay={i * 45 + colIdx * 20}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : visibleRows.map((row) => {
                    const isExpanded =
                      renderExpandedRow &&
                      expandedRowId !== undefined &&
                      expandedRowId === row.id;
                    return (
                      <Fragment key={row.id}>
                        <TableRow
                          className={cn(
                            "border-border/70",
                            mobileCards && "max-sm:block max-sm:p-2",
                            onRowClick &&
                              "cursor-pointer hover:bg-surface-raised/60",
                            isExpanded && "bg-surface-raised/50",
                          )}
                          onClick={
                            onRowClick
                              ? () => onRowClick(row.original)
                              : undefined
                          }
                          onKeyDown={
                            onRowClick
                              ? (event) => {
                                  if (event.key === "Enter")
                                    onRowClick(row.original);
                                }
                              : undefined
                          }
                          tabIndex={onRowClick ? 0 : undefined}
                        >
                          {row.getVisibleCells().map((cell) => (
                            <TableCell
                              key={cell.id}
                              className={cn(
                                "px-3.5 py-2.5 align-middle",
                                mobileCards &&
                                  "max-sm:flex max-sm:min-w-0 max-sm:flex-wrap max-sm:items-center max-sm:justify-between max-sm:gap-2 max-sm:whitespace-normal",
                              )}
                            >
                              {mobileCards &&
                                typeof cell.column.columnDef.header ===
                                  "string" && (
                                  <span className="text-xs font-medium text-muted-foreground sm:hidden">
                                    {cell.column.columnDef.header}
                                  </span>
                                )}
                              {flexRender(
                                cell.column.columnDef.cell,
                                cell.getContext(),
                              )}
                            </TableCell>
                          ))}
                        </TableRow>
                        {isExpanded && (
                          <TableRow className="bg-surface-raised/30 hover:bg-surface-raised/30 border-border/70">
                            <TableCell
                              colSpan={visibleColumnCount}
                              className="px-4 py-3"
                            >
                              {renderExpandedRow(row.original)}
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
            </TableBody>
          </Table>
        </div>

        {!isLoading && data.length === 0 && (
          <EmptyState
            compact
            illustration={empty?.illustration ?? "records"}
            title={empty?.title ?? "Nothing here yet"}
            description={empty?.description}
          />
        )}

        {pagination && (data.length > 0 || pagination.pageIndex > 0) && (
          <TablePagination {...pagination} currentCount={visibleRows.length} />
        )}

        {clientPaged && data.length > 0 && (
          <TablePagination
            pageIndex={clientPage.pageIndex}
            pageSize={clientPage.pageSize}
            pageSizeOptions={clientSizeOptions}
            currentCount={visibleRows.length}
            totalItems={data.length}
            onPageChange={(nextIndex) =>
              setClientPage((prev) => ({ ...prev, pageIndex: nextIndex }))
            }
            onPageSizeChange={(nextSize) =>
              setClientPage({ pageIndex: 0, pageSize: nextSize })
            }
          />
        )}
      </div>

      {!pagination && !clientPaged && hasMore && onLoadMore && (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={onLoadMore}
            loading={isLoadingMore}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}
