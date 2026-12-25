import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { getCartCoupons, getCartCount, getCartSummary } from "@/lib/buyer/cart-actions";
import { getOtherShops, getShopStore } from "@/shops/shared/current-shop";
import { formatRupees } from "@/lib/format";
import { groupCartLinesBySupplier } from "@/lib/buyer/cart";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { CartGroups } from "./cart-groups";

export const metadata: Metadata = {
  title: "My Cart",
  description: "Review your cart. Each shop has its own cart and minimum order.",
  robots: { index: false, follow: false },
};

export default async function CartPage() {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);

  if (!user) {
    redirect("/auth/login?next=/cart&reason=purchase");
  }

  // This shop's cart; the other shops keep their own.
  const shop = await getShopStore();
  const others = await getOtherShops(shop.id);
  const [summary, savedCoupons, otherCounts] = await Promise.all([
    getCartSummary(supabase, user.id, shop),
    // Table may not exist until the cart_coupons migration is applied; a
    // missing table degrades to no saved codes rather than a broken cart.
    getCartCoupons(supabase, user.id).catch((error) => {
      console.error("Cart coupons lookup failed:", error);
      return {} as Record<string, string>;
    }),
    Promise.all(others.map((other) => getCartCount(supabase, user.id, other.id))),
  ]);
  const groups = groupCartLinesBySupplier(summary.lines);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <Breadcrumbs items={[{ label: "Home", href: shop.homeHref }, { label: "My Cart" }]} />
      <h1 className="mt-2 text-xl font-bold tracking-tight md:text-2xl">My {shop.name} Cart</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {summary.itemCount === 0
          ? "Nothing here yet."
          : `${summary.itemCount} item${summary.itemCount > 1 ? "s" : ""} from your saved picks.`}
      </p>
      {shop.minOrderValue > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {shop.name} orders need at least {formatRupees(shop.minOrderValue)}.
        </p>
      ) : null}
      {others.map((other, i) => otherCounts[i] > 0 ? (
        <p key={other.id} className="mt-3 rounded-md border border-border bg-muted/50 px-3 py-2 text-sm">
          You also have {otherCounts[i]} item{otherCounts[i] === 1 ? "" : "s"} in your {other.name} cart.{" "}
          <Link href={other.homeHref} className="font-semibold text-primary hover:underline">
            Go to {other.name}
          </Link>{" "}
          to see {otherCounts[i] === 1 ? "it" : "them"}; each shop is ordered separately.
        </p>
      ) : null)}

      {summary.lines.length === 0 ? (
        <Card className="mt-4 rounded-lg p-6">
          <Empty>
            <EmptyTitle>Your cart is empty</EmptyTitle>
            <EmptyDescription>
              Browse the catalog and add products to get started.
            </EmptyDescription>
            <Link href="/products" className="mt-4">
              <Button>Browse products</Button>
            </Link>
          </Empty>
        </Card>
      ) : (
        <CartGroups
          groups={groups}
          savedCoupons={savedCoupons}
          subtotal={summary.subtotal}
          meetsMinimum={summary.meetsMinimum}
          shortfall={summary.shortfall}
          unavailableCount={summary.unavailableCount}
          minOrderValue={shop.minOrderValue}
          packs={shop.slug === "ecom-package"}
        />
      )}
    </div>
  );
}
