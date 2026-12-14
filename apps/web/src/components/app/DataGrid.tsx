import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, SearchX } from "lucide-react"
import type { ReactNode } from "react"
import { EmptyState } from "@/components/app/common"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

export const PAGE_SIZES = [10, 25, 50, 100]

export interface SortState { key: string; dir: "asc" | "desc" }

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    sortKey?: string
    className?: string
  }
}

/**
 * Reusable grid. Data arrives already filtered/sorted/paged (as it would from a server endpoint
 * like GET /members?search=&page=&limit=), so the same component works with the real API.
 */
export function DataGrid<T>({
  columns,
  data,
  total,
  page,
  size,
  sort,
  onSort,
  onPage,
  onSize,
  loading,
  renderMobile,
  getRowId,
  emptyTitle = "No results",
  emptyText = "Try adjusting your search or filters.",
  emptyAction,
  onRowClick,
}: {
  columns: ColumnDef<T, any>[] // eslint-disable-line @typescript-eslint/no-explicit-any
  data: T[]
  total: number
  page: number
  size: number
  sort?: SortState
  onSort?: (s: SortState) => void
  onPage: (p: number) => void
  onSize: (s: number) => void
  loading?: boolean
  renderMobile: (row: T) => ReactNode
  getRowId: (row: T) => string
  emptyTitle?: string
  emptyText?: string
  emptyAction?: ReactNode
  onRowClick?: (row: T) => void
}) {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel(), getRowId, manualPagination: true, manualSorting: true })
  const pages = Math.max(1, Math.ceil(total / size))
  const from = total === 0 ? 0 : (page - 1) * size + 1
  const to = Math.min(total, page * size)

  const toggleSort = (key: string) => {
    if (!onSort) return
    onSort({ key, dir: sort?.key === key && sort.dir === "asc" ? "desc" : "asc" })
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card luxe:rounded-sm">
      {/* Desktop / tablet table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="hover:bg-transparent">
                {hg.headers.map((h) => {
                  const sk = h.column.columnDef.meta?.sortKey
                  const active = sort?.key === sk
                  return (
                    <TableHead key={h.id} className={cn("h-11 bg-muted/30 text-xs tracking-wider text-muted-foreground uppercase first:pl-5 last:pr-5", h.column.columnDef.meta?.className)} aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}>
                      {sk ? (
                        <button onClick={() => toggleSort(sk)} className={cn("inline-flex items-center gap-1 uppercase hover:text-foreground", active && "text-foreground")}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {active ? sort!.dir === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-40" />}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading
              ? Array.from({ length: Math.min(size, 8) }).map((_, i) => (
                  <TableRow key={i}>
                    {columns.map((_, j) => <TableCell key={j} className="h-14 first:pl-5"><Skeleton className="h-4 w-full max-w-32" /></TableCell>)}
                  </TableRow>
                ))
              : table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id} className={cn("h-15 transition-colors", onRowClick && "cursor-pointer")} onClick={() => onRowClick?.(row.original)}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className={cn("first:pl-5 last:pr-5", cell.column.columnDef.meta?.className)}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                    ))}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </div>

      {/* Phone: compact cards — key info + actions, no sideways scrolling */}
      <div className="divide-y divide-border md:hidden">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-4"><Skeleton className="size-10 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-48" /></div></div>
            ))
          : data.map((r) => <div key={getRowId(r)}>{renderMobile(r)}</div>)}
      </div>

      {!loading && data.length === 0 && <EmptyState icon={SearchX} title={emptyTitle} text={emptyText} action={emptyAction} />}

      {/* Pagination */}
      <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row sm:px-5">
        <div className="flex items-center gap-2 text-muted-foreground">
          <span className="hidden sm:inline">Rows per page</span>
          <Select value={String(size)} onValueChange={(v) => onSize(Number(v))}>
            <SelectTrigger size="sm" className="w-18" aria-label="Rows per page"><SelectValue /></SelectTrigger>
            <SelectContent>{PAGE_SIZES.map((s) => <SelectItem key={s} value={String(s)}>{s}</SelectItem>)}</SelectContent>
          </Select>
          <span>{from}–{to} of {total}</span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" disabled={page <= 1} onClick={() => onPage(1)} aria-label="First page"><ChevronsLeft /></Button>
          <Button variant="ghost" size="icon-sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft /></Button>
          <span className="px-2 tabular-nums">Page {page} / {pages}</span>
          <Button variant="ghost" size="icon-sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight /></Button>
          <Button variant="ghost" size="icon-sm" disabled={page >= pages} onClick={() => onPage(pages)} aria-label="Last page"><ChevronsRight /></Button>
        </div>
      </div>
    </div>
  )
}

/** Small helper to read/write grid state in the URL so filters persist while navigating. */
export function useUrlState(params: URLSearchParams, setParams: (p: URLSearchParams, o?: { replace?: boolean }) => void) {
  const get = (k: string, d = "") => params.get(k) ?? d
  const set = (patch: Record<string, string | number | undefined | null>, resetPage = true) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v === undefined || v === null || v === "" || v === "all" ? next.delete(k) : next.set(k, String(v))))
    if (resetPage && !("page" in patch)) next.delete("page")
    setParams(next, { replace: true })
  }
  return { get, set }
}
