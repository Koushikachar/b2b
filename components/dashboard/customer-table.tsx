"use client";

import { useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowUp01Icon, Download01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateMed, formatDateTime, formatRupees } from "@/lib/format";
import { BUSINESS_TYPES } from "@/lib/buyer/business-type";
import { BlockBuyerButton } from "@/components/dashboard/block-buyer-button";
import { customerLabel } from "@/lib/supplier/customers";
import { blockLabel, isBan } from "@/lib/supplier/platform";
import type { AudienceCustomer } from "@/lib/supplier/customer-queries";
import type { CustomerSort } from "@/lib/supplier/customers";

const BASE = "/supplier/dashboard/audience";

type PageParams = {
  q: string;
  tab: string;
  range: string;
  type: string;
};

const CATEGORY_BADGE = {
  new: "secondary",
  returning: "success",
  imported: "outline",
  signedup: "outline",
} as const;

function href(params: PageParams, overrides: Partial<PageParams & { sort: string; dir: string; page: number }>): string {
  const search = new URLSearchParams();
  const merged = { ...params, ...overrides };
  if (merged.q) search.set("q", merged.q);
  if (merged.tab && merged.tab !== "all") search.set("tab", merged.tab);
  if (merged.type) search.set("type", merged.type);
  if (merged.range && merged.range !== "lifetime") search.set("range", merged.range);
  if (merged.sort && merged.sort !== "recent") search.set("sort", merged.sort);
  if (merged.dir && merged.dir !== "desc") search.set("dir", merged.dir);
  if (merged.page && merged.page > 1) search.set("page", String(merged.page));
  const query = search.toString();
  return query ? `${BASE}?${query}` : BASE;
}

function paginationItems(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const window = new Set([1, total, current - 1, current, current + 1]);
  const items: (number | "…")[] = [];
  let prev = 0;
  for (const n of Array.from(window)
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b)) {
    if (prev && n - prev > 1) items.push("…");
    items.push(n);
    prev = n;
  }
  return items;
}

function SortHeader({
  label,
  column,
  sort,
  dir,
  params,
  className,
}: {
  label: string;
  column: CustomerSort;
  sort: CustomerSort;
  dir: "asc" | "desc";
  params: PageParams;
  className?: string;
}) {
  const active = sort === column;
  const nextDir = active && dir === "desc" ? "asc" : "desc";
  return (
    <TableHead className={className} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link
        href={href(params, { sort: column, dir: nextDir, page: 1 })}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {label}
        {active ? (
          <HugeiconsIcon
            icon={dir === "asc" ? ArrowUp01Icon : ArrowDown01Icon}
            strokeWidth={2.5}
            className="size-3.5"
          />
        ) : null}
      </Link>
    </TableHead>
  );
}

/**
 * Customer rows with selection, sortable headers and pagination. Selection
 * lives here for bulk export; sort/page navigation stays server-driven
 * through links so the URL remains the source of truth.
 */
export function CustomerTable({
  rows,
  sort,
  dir,
  page,
  totalPages,
  total,
  pageSize,
  params,
  canBlock = false,
}: {
  rows: AudienceCustomer[];
  sort: CustomerSort;
  dir: "asc" | "desc";
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  params: PageParams;
  /** Direct2Hub's owner: show Suspend / ban. */
  canBlock?: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const pageIds = rows.map((row) => row.id);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  const toggleAll = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) {
        for (const id of pageIds) next.add(id);
      } else {
        for (const id of pageIds) next.delete(id);
      }
      return next;
    });
  };

  const toggleOne = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const exportHref = selected.size > 0 ? `/supplier/dashboard/audience/export?ids=${[...selected].join(",")}` : null;

  return (
    <div className="flex flex-col gap-3">
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          <span className="tabular-nums">
            {selected.size} selected
          </span>
          {exportHref ? (
            <Button
              render={<a href={exportHref} download />}
              nativeButton={false}
              variant="outline"
              size="sm"
            >
              <HugeiconsIcon icon={Download01Icon} strokeWidth={2} data-icon="inline-start" />
              Export selected
            </Button>
          ) : null}
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="text-xs text-muted-foreground hover:text-foreground hover:underline"
          >
            Clear
          </button>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        {/* Fixed column widths: every row lines up whatever its text length. */}
        <Table className="table-fixed sm:min-w-[940px] 2xl:min-w-[1200px]">
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50 [&>th]:px-3">
              <TableHead className="w-11">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={toggleAll}
                  aria-label="Select all customers on this page"
                />
              </TableHead>
              <SortHeader label="Customer" column="name" sort={sort} dir={dir} params={params} />
              <TableHead className="hidden w-48 sm:table-cell">Contact</TableHead>
              <TableHead className="hidden w-52 2xl:table-cell">Address / Business</TableHead>
              <TableHead className="hidden w-28 2xl:table-cell">Promos</TableHead>
              <SortHeader
                label="Orders"
                column="orders"
                sort={sort}
                dir={dir}
                params={params}
                className="hidden w-24 text-right tabular-nums sm:table-cell"
              />
              <SortHeader
                label="Sales"
                column="sales"
                sort={sort}
                dir={dir}
                params={params}
                className="hidden w-28 text-right tabular-nums sm:table-cell"
              />
              <TableHead className="w-28 sm:w-36">Status</TableHead>
              {canBlock ? <TableHead className="hidden w-32 sm:table-cell">Action</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className="[&>td]:px-3 [&>td]:py-3 [&>td]:align-middle">
                <TableCell>
                  <Checkbox
                    checked={selected.has(row.id)}
                    onCheckedChange={(checked) => toggleOne(row.id, checked === true)}
                    aria-label={`Select ${row.name}`}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden
                      className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-brand-700 sm:flex"
                    >
                      {/^[a-z]/i.test(customerLabel(row)) ? (
                        customerLabel(row).charAt(0).toUpperCase()
                      ) : (
                        <HugeiconsIcon icon={UserIcon} strokeWidth={2} className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`${BASE}/${row.id}`}
                        className="block truncate font-semibold hover:text-primary hover:underline"
                      >
                        {customerLabel(row)}
                      </Link>
                      {/* Phones: the contact columns are hidden, so it sits here. */}
                      <span className="block truncate text-xs text-muted-foreground sm:hidden">
                        {[row.phone, row.email].filter(Boolean).join(" · ")}
                      </span>
                      {row.lastOrderAt ? (
                        <span className="block text-xs text-muted-foreground">Last order {formatDateTime(row.lastOrderAt)}</span>
                      ) : null}
                      {row.duplicate ? (
                        <span className="mt-0.5 block">
                          <Badge variant="warning" title="Another record shares this phone number or email">
                            Possible duplicate
                          </Badge>
                        </span>
                      ) : null}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  <span className="block truncate tabular-nums">{row.phone || "No number"}</span>
                  {row.email ? (
                    <span className="block truncate text-xs" title={row.email}>
                      {row.email}
                    </span>
                  ) : null}
                  {row.phoneVerified ? <span className="block text-xs font-semibold text-success">✓ Verified</span> : null}
                </TableCell>
                <TableCell className="hidden text-muted-foreground 2xl:table-cell">
                  <span className="line-clamp-2 whitespace-normal" title={row.address ?? undefined}>
                    {row.address ?? row.city ?? "—"}
                  </span>
                  {row.businessType ? (
                    <span className="mt-0.5 block truncate text-xs font-medium text-foreground">
                      {BUSINESS_TYPES.find((type) => type.value === row.businessType)?.label ?? row.businessType}
                    </span>
                  ) : null}
                  {row.gstin ? <span className="block text-xs tabular-nums">GST {row.gstin}</span> : null}
                </TableCell>
                <TableCell className="hidden 2xl:table-cell">
                  {row.marketing == null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <Badge variant={row.marketing ? "success" : "outline"}>{row.marketing ? "Allowed" : "Not allowed"}</Badge>
                  )}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{row.orderCount}</TableCell>
                <TableCell className="hidden text-right font-medium tabular-nums sm:table-cell">
                  {formatRupees(row.totalSales)}
                </TableCell>
                <TableCell>
                  <Badge variant={CATEGORY_BADGE[row.category]}>
                    {row.category === "signedup" ? "Signed up" : row.category === "new" ? "New" : row.category === "returning" ? "Returning" : "Imported"}
                  </Badge>
                  {row.blockedUntil ? (
                    <Badge variant="destructive" className="mt-1 block w-fit">
                      {blockLabel(row.blockedUntil, formatDateMed)}
                    </Badge>
                  ) : null}
                </TableCell>
                {canBlock ? (
                  <TableCell className="hidden sm:table-cell">
                    {row.buyer_id ? (
                      <BlockBuyerButton
                        buyerId={row.buyer_id}
                        name={customerLabel(row)}
                        blocked={Boolean(row.blockedUntil)}
                        banned={Boolean(row.blockedUntil && isBan(row.blockedUntil))}
                      />
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground tabular-nums">
          Viewing {from}–{to} of {total} results
        </p>
        {totalPages > 1 && (
          <Pagination>
            <PaginationContent>
              {page > 1 && (
                <PaginationItem>
                  <PaginationPrevious href={href(params, { sort, dir, page: page - 1 })} />
                </PaginationItem>
              )}
              {paginationItems(page, totalPages).map((item, index) =>
                item === "…" ? (
                  <PaginationItem key={`ellipsis-${index}`}>
                    <PaginationEllipsis />
                  </PaginationItem>
                ) : (
                  <PaginationItem key={item}>
                    <PaginationLink
                      href={href(params, { sort, dir, page: item })}
                      isActive={item === page}
                    >
                      {item}
                    </PaginationLink>
                  </PaginationItem>
                ),
              )}
              {page < totalPages && (
                <PaginationItem>
                  <PaginationNext href={href(params, { sort, dir, page: page + 1 })} />
                </PaginationItem>
              )}
            </PaginationContent>
          </Pagination>
        )}
      </div>
    </div>
  );
}
