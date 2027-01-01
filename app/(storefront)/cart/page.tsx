import { ShopLink } from "@/components/storefront/shop-link";
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { getCartCoupons, getCartSummary } from "@/lib/buyer/cart-actions";
import { getShopStore } from "@/shops/shared/current-shop";
import { formatRupees } from "@/lib/format";
import { groupCartLinesBySupplier } from "@/lib/buyer/cart";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { CartSuggestions } from "@/components/storefront/cart-suggestions";
import { readGuestCart } from "@/lib/buyer/guest-cart";
import { GUEST_CART_HOURS, GUEST_CART_LOGIN } from "@/lib/guest-cart";
import { CartGroups } from "./cart-groups";

export const metadata: Metadata = {
  title: "My Cart",
  description: "Review your cart. Each shop has its own cart and minimum order.",
  robots: { index: false, follow: false },
};

export default async function CartPage() {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);

  // Only this shop: the other shops' carts are never mentioned here (owner).
  const shop = await getShopStore();
  const [summary, savedCoupons] = await Promise.all([
    getCartSummary(supabase, user?.id ?? null, shop),
    // Table may not exist until the cart_coupons migration is applied; a
    // missing table degrades to no saved codes rather than a broken cart.
    user
      ? getCartCoupons(supabase, user.id).catch((error) => {
          console.error("Cart coupons lookup failed:", error);
          return {} as Record<string, string>;
        })
      : {},
  ]);
  // Just logged in: SaveGuestCart is moving these into the account and then refreshes.
  const moving = user !== null && (await readGuestCart()).length > 0;
  const groups = groupCartLinesBySupplier(summary.lines);

  return (
    // The mark: components/auth/signed-out-redirect.tsx replaces this page once they have logged out.
    <div data-account-cart={user ? "" : undefined} className="mx-auto w-full max-w-7xl px-4 py-5">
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

      {!user && summary.lines.length > 0 ? (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-brand-200 bg-brand-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="block font-semibold">You are not logged in</span>
            Your cart is only on this device and is cleared after {GUEST_CART_HOURS} hours. Log in to keep it and order.
          </p>
          <Button nativeButton={false} className="shrink-0" render={<Link href={GUEST_CART_LOGIN} />}>Log in and keep my cart</Button>
        </div>
      ) : null}

      {moving && summary.lines.length === 0 ? (
        <p role="status" className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-4" /> Adding the products you chose…
        </p>
      ) : summary.lines.length === 0 ? (
        <Card className="mt-4 rounded-lg p-6">
          <Empty>
            <EmptyTitle>Your cart is empty</EmptyTitle>
            <EmptyDescription>
              Browse the catalog and add products to get started.
            </EmptyDescription>
            <ShopLink href="/products" className="mt-4">
              <Button>Browse products</Button>
            </ShopLink>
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
          storeSlug={shop.slug}
          packs={shop.slug === "ecom-package"}
          guest={!user}
        />
      )}

      <Suspense fallback={null}>
        <CartSuggestions shop={shop} inCart={summary.lines.map((line) => line.productId)} />
      </Suspense>
    </div>
  );
}
