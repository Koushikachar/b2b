"use client"

import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { useSearchShop } from "@/components/layout/storefront-data";
import { SHOPS } from "@/shops/shared/slugs";
import { Separator } from "@/components/ui/separator";
import { dashboardHref } from "@/lib/nav";

function LinkColumn({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div>
      {/* h2, not h3: some pages have no h2 above the footer (heading order). */}
      <h2 className="mb-3 text-xs font-semibold tracking-wide text-white uppercase">
        {title}
      </h2>
      <ul className="space-y-2.5">
        {links.map((link) => (
          <li key={link.label}>
            <Link
              href={link.href}
              className="text-sm text-white/60 hover:text-primary hover:underline"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

type FooterUser = { user_type: string; isStaff?: boolean } | null;

/**
 * Account links follow the session: guests see Sign in / Register; signed-in
 * buyers see their account; only suppliers and admins see a dashboard link.
 */
function accountLinks(user: FooterUser): { label: string; href: string }[] {
  if (!user) {
    return [
      { label: "Sign in", href: "/auth/login" },
      { label: "Register", href: "/auth/login?mode=signup" },
    ];
  }
  const links = [
    { label: "My Account", href: "/account" },
    { label: "My Orders", href: "/orders" },
  ];
  // Same rule as the header: buyers get "/" (no dashboard).
  const dashboard = dashboardHref(user.user_type, user.isStaff);
  if (dashboard !== "/") links.push({ label: "Dashboard", href: dashboard });
  return links;
}

export function StorefrontFooter({ user }: { user: FooterUser }) {
  const shop = useSearchShop();
  return (
    <footer className="below-fold border-t border-border/60 bg-brand-navy text-white">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:grid-cols-4">        <div className="col-span-2">
          <div className="flex items-center gap-2">
            <Logo className="size-7" />
          </div>
          <p className="mt-3 max-w-xs text-sm text-white/60">
            The all-in-one ecommerce enablement platform. Source products,
            ship orders and grow your online store with suppliers
            across India.
          </p>
        </div>
        <LinkColumn
          title="For Buyers"
          links={[
            { label: "Browse Products", href: `${SHOPS[shop].home}/products` },
            { label: "Browse Categories", href: "/categories" },
            { label: "More Services", href: "/services" },
          ]}
        />
        <LinkColumn title="Account" links={accountLinks(user)} />
      </div>

      <Separator className="bg-white/10" />

      {/* Bottom bar */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-white/50">
        <span>
          &copy; {new Date().getFullYear()} DIRECT2HUB PRIVATE LIMITED. All rights reserved.
        </span>
        <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href="/about" className="inline-flex min-h-6 items-center hover:text-white">About Us</Link>
          <Link href="/faq" className="inline-flex min-h-6 items-center hover:text-white">FAQ</Link>
          <Link href="/privacy" className="inline-flex min-h-6 items-center hover:text-white">Privacy Policy</Link>
          <Link href="/terms" className="inline-flex min-h-6 items-center hover:text-white">Terms &amp; Conditions</Link>
          <Link href="/contact" className="inline-flex min-h-6 items-center hover:text-white">Contact</Link>
          {/* Direct2Hub's own inventory app. */}
          <a href="https://superpi.space" target="_blank" rel="noopener" className="inline-flex min-h-6 items-center hover:text-white">
            Superpi — inventory app
          </a>
        </nav>
      </div>
    </footer>
  );
}