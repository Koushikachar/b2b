import { ShopLink } from "@/components/storefront/shop-link"
import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  actionHref,
  icon,
  className,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionHref?: string;
  /** Optional leading icon, shown in the brand-tinted square. */
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mb-2 flex items-center justify-between gap-2 sm:gap-4 ${className ?? ""}`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {icon ? (
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              {icon}
            </span>
          ) : null}
          <h2 className="text-lg leading-tight font-bold tracking-tight text-balance text-foreground sm:text-xl">
            {title}
          </h2>
        </div>
        {subtitle ? (
          <p className="mt-1 text-sm leading-snug text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {actionLabel && actionHref ? (
        // A link styled as a button (not a <button> inside an <a>), named with
        // the section so "View all" says where it goes.
        <Button
          variant="link"
          size="sm"
          nativeButton={false}
          render={actionHref.startsWith("/products") ? <ShopLink href={actionHref as "/products"} aria-label={`${actionLabel}: ${title}`} /> : <Link href={actionHref} aria-label={`${actionLabel}: ${title}`} />}
          className="min-h-11 shrink-0 sm:min-h-9 text-sm font-semibold text-primary"
        >
          {actionLabel}
          <span aria-hidden>→</span>
        </Button>
      ) : null}
    </div>
  );
}