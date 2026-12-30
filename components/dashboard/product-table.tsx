"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, Edit01Icon, EyeIcon, EyeOffIcon, MoreHorizontalIcon, SendIcon, ViewIcon } from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/format";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ViewToggle, useProductView } from "@/components/storefront/view-toggle";
import {
  deleteProduct,
  deleteProducts,
  hideProduct,
  setProductInStock,
  submitProduct,
  unhideProduct,
} from "@/lib/supplier/product-actions";

export type ProductRow = {
  id: string;
  title: string;
  cover: string | null;
  category: string | null;
  rejectionNote: string | null;
  price: number;
  unit: string;
  moq: number | null;
  stock: number;
  status: string;
  is_hidden: boolean;
  inStock: boolean;
};

/** On = in stock, off = out of stock. Optimistic, rolls back on failure. */
function StockToggle({ productId, title, inStock }: { productId: string; title: string; inStock: boolean }) {
  const [checked, setChecked] = useState(inStock);
  const [pending, start] = useTransition();
  const router = useRouter();

  const change = (next: boolean) => {
    setChecked(next);
    start(async () => {
      const result = await setProductInStock(productId, next);
      if (result.ok) {
        toast.add({ type: "success", title: result.message });
        router.refresh();
      } else {
        setChecked(!next);
        toast.add({ type: "error", title: "Could not update stock", description: result.message });
      }
    });
  };

  return (
    <label className="inline-flex items-center gap-2 whitespace-nowrap">
      <Switch
        checked={checked}
        disabled={pending}
        onCheckedChange={change}
        aria-label={`${title}: ${checked ? "in stock" : "out of stock"}`}
      />
      <span className={checked ? "text-sm text-success" : "text-sm text-destructive"}>
        {checked ? "In stock" : "Out of stock"}
      </span>
    </label>
  );
}

/** Dropship: stock is counted in Select. */
function StockText({ inStock }: { inStock: boolean }) {
  return <span className={inStock ? "text-sm text-success" : "text-sm text-destructive"}>{inStock ? "In stock" : "Out of stock"}</span>;
}

function ProductRowMenu({
  productId,
  title,
  status,
  isHidden,
  verified,
  baseHref,
}: {
  productId: string;
  title: string;
  status: string;
  isHidden: boolean;
  verified: boolean;
  baseHref: string;
}) {
  const [pending, start] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const router = useRouter();

  if (!verified) return null;

  const editable = status === "draft" || status === "rejected";

  const submit = () =>
    start(async () => {
      const result = await submitProduct(productId);
      if (result.ok) {
        toast.add({
          type: "success",
          title: "Submitted",
          description: result.message,
        });
        router.refresh();
      } else {
        toast.add({
          type: "error",
          title: "Could not submit",
          description: result.message,
        });
      }
    });

  const remove = () =>
    start(async () => {
      const result = await deleteProduct(productId);
      if (result.ok) {
        toast.add({ type: "success", title: "Product deleted" });
        router.refresh();
      } else {
        toast.add({
          type: "error",
          title: "Could not delete",
          description: result.message,
        });
      }
    });

  const toggleVisibility = () =>
    start(async () => {
      const result = isHidden
        ? await unhideProduct(productId)
        : await hideProduct(productId);
      if (result.ok) {
        toast.add({
          type: "success",
          title: isHidden ? "Listing live" : "Listing hidden",
          description: result.message,
        });
        router.refresh();
      } else {
        toast.add({
          type: "error",
          title: "Could not update listing",
          description: result.message,
        });
      }
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${title}`}
            >
              <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-44">
          {status === "approved" ? (
            <>
              <DropdownMenuItem render={<Link href={`/products/${productId}`} />}>
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} />
                View
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href={`${baseHref}/${productId}/edit`} />}>
                <HugeiconsIcon icon={Edit01Icon} strokeWidth={2} />
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={pending} onClick={toggleVisibility}>
                <HugeiconsIcon icon={isHidden ? EyeIcon : EyeOffIcon} strokeWidth={2} />
                {isHidden ? "Show listing" : "Hide listing"}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={pending}
                onClick={() => setDeleteOpen(true)}
              >
                <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
                Delete
              </DropdownMenuItem>
            </>
          ) : status === "pending" ? (
            <DropdownMenuItem disabled>
              Under review
            </DropdownMenuItem>
          ) : editable ? (
            <>
              <DropdownMenuItem render={<Link href={`${baseHref}/${productId}/edit`} />}>
                <HugeiconsIcon icon={Edit01Icon} strokeWidth={2} />
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={pending} onClick={submit}>
                <HugeiconsIcon icon={SendIcon} strokeWidth={2} />
                Submit for review
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={pending}
                onClick={() => setDeleteOpen(true)}
              >
                <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
                Delete
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent size="default">
          <AlertDialogHeader>
            <AlertDialogMedia>
              <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
            </AlertDialogMedia>
            <AlertDialogTitle>Delete this product?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes “{title}” and its images permanently. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteOpen(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setDeleteOpen(false);
                remove();
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function ProductTable({
  products,
  baseHref,
  verified,
  mirrored = false,
}: {
  products: ProductRow[];
  baseHref: string;
  verified: boolean;
  /** Dropship: the list follows Select, so it is for looking only, with prices in credits. */
  mirrored?: boolean;
}) {
  const price = (value: number) => (mirrored ? formatMoney(value, true) : `₹${value.toLocaleString("en-IN")}`);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkPending, startBulk] = useTransition();
  const router = useRouter();
  const [view, setView] = useProductView("supplier-products", "list");

  const visibleIds = products.map((p) => p.id);
  const allChecked =
    visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id));
  const someChecked = selected.some((id) => visibleIds.includes(id));

  const toggleAll = (checked: boolean) => {
    if (checked) {
      setSelected(Array.from(new Set([...selected, ...visibleIds])));
    } else {
      setSelected(selected.filter((id) => !visibleIds.includes(id)));
    }
  };

  const toggleOne = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const removeSelected = () =>
    startBulk(async () => {
      const result = await deleteProducts(selected);
      if (result.ok) {
        toast.add({
          type: "success",
          title: "Products deleted",
          description: result.message,
        });
        setSelected((prev) =>
          prev.filter((id) => !result.deletedIds.includes(id)),
        );
        router.refresh();
      } else {
        toast.add({
          type: "error",
          title: "Could not delete",
          description: result.message,
        });
      }
    });

  return (
    <>
      {selected.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/50 px-4 py-2">
          <span className="text-sm tabular-nums">
            {selected.length} selected
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setSelected([])}
            disabled={bulkPending}
          >
            Clear
          </Button>
          {verified ? (
            <Button
              variant="destructive"
              size="xs"
              onClick={() => setBulkDeleteOpen(true)}
              disabled={bulkPending}
            >
              <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
              Delete selected
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="flex items-center justify-end gap-2 border-b border-border px-4 py-2">
        <ViewToggle view={view} onChange={setView} />
      </div>
      {view === "grid" ? (
        <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {products.map((p) => (
            <li
              key={p.id}
              data-state={selected.includes(p.id) ? "selected" : undefined}
              className="flex flex-col overflow-hidden rounded-lg border border-border bg-card data-[state=selected]:ring-2 data-[state=selected]:ring-primary"
            >
              <div className="relative aspect-square bg-muted">
                {p.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img loading="lazy" decoding="async" src={p.cover} alt="" className="h-full w-full object-cover" />
                ) : null}
                {mirrored ? null : (
                <span className="absolute top-2 left-2 rounded-sm bg-card/90 p-1">
                  <Checkbox
                    checked={selected.includes(p.id)}
                    onCheckedChange={() => toggleOne(p.id)}
                    aria-label={`Select ${p.title}`}
                  />
                </span>
                )}
                <span className="absolute top-1.5 right-1.5 rounded-md bg-card/90">
                  {mirrored ? null : (
                  <ProductRowMenu
                    productId={p.id}
                    title={p.title}
                    status={p.status}
                    isHidden={p.is_hidden}
                    verified={verified}
                    baseHref={baseHref}
                  />
                  )}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                <Link href={`${baseHref}/${p.id}/edit`} className="line-clamp-2 text-sm font-medium hover:underline">
                  {p.title}
                </Link>
                <p className="text-sm">
                  <span className="font-medium tabular-nums">{price(p.price)}</span>
                  <span className="text-muted-foreground"> / {p.unit}</span>
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status="product" value={p.status} />
                  {p.is_hidden ? (
                    <Badge variant="outline" className="text-muted-foreground">
                      Hidden
                    </Badge>
                  ) : null}
                </div>
                <div className="mt-auto pt-1">
                  {mirrored ? <StockText inStock={p.inStock} /> : <StockToggle productId={p.id} title={p.title} inStock={p.inStock} />}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 pl-4">
              <Checkbox
                checked={allChecked}
                indeterminate={someChecked}
                disabled={mirrored || products.length === 0}
                onCheckedChange={toggleAll}
                aria-label="Select all products on this page"
              />
            </TableHead>
            <TableHead>Product</TableHead>
            <TableHead>Price</TableHead>
            <TableHead>Stock</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((p) => (
            <TableRow key={p.id} data-state={selected.includes(p.id) ? "selected" : undefined}>
              <TableCell className="pl-4">
                <Checkbox
                  checked={selected.includes(p.id)}
                  onCheckedChange={() => toggleOne(p.id)}
                  disabled={mirrored}
                  aria-label={`Select ${p.title}`}
                />
              </TableCell>
              <TableCell>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="relative hidden size-10 shrink-0 overflow-hidden rounded-md border border-border bg-muted sm:block">
                    {p.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async"
                        src={p.cover}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={`${baseHref}/${p.id}/edit`}
                      className="block max-w-44 truncate font-medium hover:underline lg:max-w-64"
                    >
                      {p.title}
                    </Link>
                    {p.status === "rejected" && p.rejectionNote ? (
                      <span className="block max-w-44 truncate text-xs text-destructive lg:max-w-64">
                        {p.rejectionNote}
                      </span>
                    ) : p.category ? (
                      <span className="block max-w-44 truncate text-xs text-muted-foreground lg:max-w-64">
                        {p.category}
                      </span>
                    ) : null}
                  </div>
                </div>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <span className="tabular-nums font-medium">
                  {price(p.price)}
                </span>
                <span className="text-muted-foreground"> / {p.unit}</span>
                {p.moq != null ? (
                  <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
                    MOQ {p.moq}
                  </span>
                ) : null}
              </TableCell>
              <TableCell>
                {mirrored ? <StockText inStock={p.inStock} /> : <StockToggle productId={p.id} title={p.title} inStock={p.inStock} />}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <StatusBadge status="product" value={p.status} />
                  {p.is_hidden ? (
                    <Badge variant="outline" className="text-muted-foreground">
                      Hidden
                    </Badge>
                  ) : null}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex justify-end">
                  {mirrored ? null : (
                  <ProductRowMenu
                    productId={p.id}
                    title={p.title}
                    status={p.status}
                    isHidden={p.is_hidden}
                    verified={verified}
                    baseHref={baseHref}
                  />
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      )}

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent size="default">
          <AlertDialogHeader>
            <AlertDialogMedia>
              <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Delete {selected.length} product{selected.length === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the selected products and their images permanently.
              Products under review or with past orders are skipped and kept.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setBulkDeleteOpen(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setBulkDeleteOpen(false);
                removeSelected();
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}