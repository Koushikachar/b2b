// One-level undo / redo for supplier order changes, read from order_events.
// The database function order_step_history() applies the same rules; this
// module only decides which buttons are enabled and what they will do.

import { formatRupees } from "@/lib/format";

export type OrderStepField = "status" | "payment_status" | "items";

/**
 * A change the button would make: set `field` from `from` to `to`. For
 * "items" (a product change), from / to are short summaries such as
 * "12 units, ₹1,176".
 */
export type OrderStepChange = { field: OrderStepField; from: string; to: string };

type OrderEvent = {
  id?: string;
  event: string;
  data: Record<string, unknown> | null;
  created_at: string;
};

const RELEVANT = new Set(["status_changed", "payment_status_changed", "step_undone", "step_redone", "items_changed"]);

type Snapshot = { subtotal?: number | string; gst_amount?: number | string; item_count?: number };

function summary(snapshot: unknown): string {
  const s = (snapshot ?? {}) as Snapshot;
  const total = Number(s.subtotal ?? 0) + Number(s.gst_amount ?? 0);
  const units = Number(s.item_count ?? 0);
  return `${units} unit${units === 1 ? "" : "s"}, ${formatRupees(Math.round(total * 100) / 100)}`;
}

/** Undo / redo of a product change: back to "before", or forward to "after". */
function itemsStep(change: OrderEvent | undefined, direction: "undo" | "redo"): OrderStepChange | null {
  const data = change?.data ?? {};
  if (!data.before || !data.after) return null;
  return direction === "undo"
    ? { field: "items", from: summary(data.after), to: summary(data.before) }
    : { field: "items", from: summary(data.before), to: summary(data.after) };
}

/**
 * Changes only a customer can make. Decided by the kind of change, not by who
 * made it, so a supplier testing with their own buyer account can still undo.
 */
function isCustomerChange(field: OrderStepField, from: string, to: string): boolean {
  if (field === "payment_status") return to === "claimed";
  return from === "quoted" && to === "new";
}

/**
 * What "Undo" and "Redo" would do right now (null = not available).
 * `walletAmount`: a cancellation that refunded wallet credit can't be left
 * (order_step_history refuses it), so no button is offered for it.
 */
export function orderStepHistory(
  events: readonly OrderEvent[],
  walletAmount: number | string | null = 0,
  /** Product changes can only be undone / redone while products can change. */
  order: { status: string; paymentStatus: string } | null = null,
): {
  undo: OrderStepChange | null;
  redo: OrderStepChange | null;
} {
  const result = stepHistory(events);
  const itemsLocked =
    order !== null && (!["new", "confirmed"].includes(order.status) || order.paymentStatus === "claimed");
  const locked = (c: OrderStepChange | null) =>
    (c && c.field === "status" && c.from === "cancelled" && Number(walletAmount ?? 0) > 0) ||
    (c && c.field === "items" && itemsLocked)
      ? null
      : c;
  return { undo: locked(result.undo), redo: locked(result.redo) };
}

function stepHistory(events: readonly OrderEvent[]): {
  undo: OrderStepChange | null;
  redo: OrderStepChange | null;
} {
  const last = [...events]
    // The payment move a product change made is part of that change.
    .filter((e) => RELEVANT.has(e.event) && !(e.event === "payment_status_changed" && e.data?.by === "items_change"))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .at(-1);
  if (!last) return { undo: null, redo: null };

  const data = last.data ?? {};
  if (last.event === "items_changed") return { undo: itemsStep(last, "undo"), redo: null };
  if (data.field === "items") {
    const change = events.find((e) => e.id === data.change_id);
    return last.event === "step_undone"
      ? { undo: null, redo: itemsStep(change, "redo") }
      : { undo: itemsStep(change, "undo"), redo: null };
  }
  const from = String(data.from ?? "");
  const to = String(data.to ?? "");

  if (last.event === "step_undone") {
    // Redo puts back the value the undo replaced.
    return { undo: null, redo: { field: data.field as OrderStepField, from: to, to: from } };
  }

  const field: OrderStepField =
    last.event === "step_redone"
      ? (data.field as OrderStepField)
      : last.event === "payment_status_changed"
        ? "payment_status"
        : "status";
  if (isCustomerChange(field, from, to)) return { undo: null, redo: null };
  return { undo: { field, from: to, to: from }, redo: null };
}
