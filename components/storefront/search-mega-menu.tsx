"use client"

import { SHOPS } from "@/shops/shared/slugs"
import { useSearchShop } from "@/components/layout/storefront-data"
import { useId, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon, Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ImageSearchButton } from "@/components/storefront/image-search-button"
import { RecentSearches } from "@/components/storefront/recent-searches"
import { SearchSuggestionsDropdown, keepSearchFocus } from "@/components/storefront/search-suggestions"
import { useSearchSuggestions } from "@/components/storefront/use-search-suggestions"
import { useRecentSearches } from "@/hooks/use-recent-searches"
import { addRecentSearch, clearRecentSearches } from "@/lib/recent-searches"
import { normalizeSuggestQuery, SUGGEST_MIN_CHARS } from "@/lib/search-suggest"
import { publicTransformedImageUrl } from "@/lib/storage"
import { Logo } from "@/components/layout/logo"

export type MegaMenuCategory = {
  id: string
  name: string
  slug: string
  image_path: string | null
  product_count: number
}

export type MegaMenuSuggestion = {
  id: string
  label: string
  hint?: string
}

/**
 * Alibaba-style large search menu.
 *
 * Client component with one piece of state: the highlighted category.
 * Hovering (or focusing) a list row highlights it; the search bar itself is
 * a native GET form (same `/products?q=` + `page=1` contract as
 * `StorefrontSearchForm`), image search reuses `ImageSearchButton`, and every
 * category/trending entry links to a real route.
 */
export function SearchMegaMenu({
  categories,
  activeSlug,
  trending = [],
  query = "",
  onClear,
  suggestions = [],
  visibleCount = 6,
  autoFocus = false,
  showCategoryChips = true,
  showCategoryList = true,
  compact = false,
}: {
  categories: MegaMenuCategory[]
  activeSlug?: string
  trending?: string[]
  query?: string
  /** The ✕ emptied the box (it also empties itself). */
  onClear?: () => void
  suggestions?: MegaMenuSuggestion[]
  visibleCount?: number
  /** Focus the search field on mount (used by the desktop search overlay). */
  autoFocus?: boolean
  /**
   * Homepage hides the mobile chip row because the Top categories section
   * below it is the canonical category entry point.
   */
  showCategoryChips?: boolean
  /**
   * Homepage also hides the desktop category list for the same reason: the
   * search panel stays a search entry point instead of repeating the category
   * section that follows it.
   */
  showCategoryList?: boolean
  /**
   * Inside the header search panel: no logo, a narrower centred column, and
   * suggestions in the page flow so the panel grows instead of clipping them.
   */
  compact?: boolean
}) {
  const initial =
    categories.find((c) => c.slug === activeSlug) ?? categories[0] ?? null
  const [activeSlugState, setActiveSlugState] = useState<string | null>(
    initial?.slug ?? null
  )
  // Live suggestions activate only after the user types, so the static
  // `suggestions` fallback (used by Storybook) keeps rendering untouched.
  const [value, setValue] = useState(query)
  const inputRef = useRef<HTMLInputElement>(null)
  const [touched, setTouched] = useState(false)
  const [open, setOpen] = useState(false)
  const shop = useSearchShop()
  const recentSearches = useRecentSearches()
  const listId = useId()
  const {
    products: liveProducts,
    categories: liveCategories,
    hasResults: liveHasResults,
  } = useSearchSuggestions(open && touched ? value : "")
  const showLive =
    touched && normalizeSuggestQuery(value).length >= SUGGEST_MIN_CHARS
  const showLiveDropdown = open && showLive && liveHasResults
  const showFallbackDropdown =
    !showLive && !showLiveDropdown && suggestions.length > 0
  const showRecentSearches =
    normalizeSuggestQuery(value).length === 0 &&
    !showLiveDropdown &&
    !showFallbackDropdown
  const visible = categories.slice(0, visibleCount)
  const hasMore = categories.length > visible.length

  return (
    <div className={compact ? "mx-auto w-full max-w-3xl px-4 py-3" : "mx-auto w-full max-w-7xl px-4 pt-1 pb-1"}>
      {/* One big panel holding every feature (visual only) */}
      <div
        className={
          compact
            ? "flex flex-col"
            : "flex flex-col rounded-lg border border-border bg-card max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent"
        }
      >
        <div className={compact ? "flex min-w-0 flex-col" : "flex min-w-0 flex-col px-4 py-3 max-sm:px-0 max-sm:py-0 sm:px-5 sm:py-3 lg:pb-0"}>
          {/* Large search bar */}
          <div
            className="relative flex items-center gap-2.5 min-w-0"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setOpen(false)
              }
            }}
            onMouseDown={keepSearchFocus}
          >
            {/* Same height as the search box (h-12), so the mark fills the row
                without overflowing it. */}
            {compact ? null : <Logo className="size-12 shrink-0 rounded-md object-contain" />}
            {/* The dropdowns are positioned against this box, so they line up
                with the search field instead of starting under the logo. */}
            <div className="relative min-w-0 flex-1">
            <form
              action={`${SHOPS[shop].home}/products`}
              method="get"
              onSubmit={() => {
                addRecentSearch(value)
                setOpen(false)
              }}
              className="flex h-12 w-full min-w-0 items-stretch rounded-md border border-border bg-card transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 lg:border-2 lg:border-primary lg:focus-within:ring-0"
            >
              <input type="hidden" name="shop" value={shop} />
              <input type="hidden" name="page" value="1" />
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">
                  <HugeiconsIcon
                    icon={Search01Icon}
                    strokeWidth={2}
                    className="size-4"
                  />
                </span>
                <Input
                  ref={inputRef}
                  name="q"
                  aria-label="Search products"
                  value={value}
                  autoFocus={autoFocus}
                  placeholder="Search products"
                  autoComplete="off"
                  // A search box with a suggestions list is a combobox; that role
                  // is what allows aria-expanded / aria-controls on an input.
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={showLiveDropdown || showFallbackDropdown}
                  aria-controls={listId}
                  onChange={(e) => {
                    setValue(e.target.value)
                    setTouched(true)
                    setOpen(true)
                  }}
                  onFocus={() => setOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setOpen(false)
                  }}
                  // 16px on phones: iOS zooms the page into any field under 16px.
                  className="h-full min-w-0 rounded-none border-0 bg-transparent pr-10 pl-9 placeholder-shown:pr-2 text-base shadow-none focus-visible:ring-0 sm:pl-10 md:text-sm"
                />
                {value ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setValue("")
                      onClear?.()
                      inputRef.current?.focus()
                    }}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-4" />
                  </button>
                ) : null}
              </div>
              <span className="flex shrink-0 items-stretch border-l border-border">
                <ImageSearchButton className="h-full rounded-r-md border-0 bg-transparent px-3 shadow-none hover:bg-muted/60" />
              </span>
              <Button
                type="submit"
                aria-label="Search"
                className="h-full shrink-0 rounded-none px-3 text-sm font-bold max-sm:hidden sm:rounded-r-md sm:px-8"
              >
                <HugeiconsIcon
                  icon={Search01Icon}
                  strokeWidth={2.5}
                  className="size-4"
                />
                <span className="max-sm:hidden">Search</span>
              </Button>
            </form>

            {/* Suggestion dropdown: live product + category matches once the
              user types, otherwise the static `suggestions` fallback. */}
            {showLiveDropdown && (
              <SearchSuggestionsDropdown
                products={liveProducts}
                categories={liveCategories}
                listId={listId}
                variant="hero"
                inline={compact}
              />
            )}
            {showFallbackDropdown && (
              <div
                id={listId}
                className="absolute inset-x-0 top-full z-50 overflow-hidden rounded-b-md border border-t-0 border-border bg-card shadow-md lg:border-2 lg:border-t-0 lg:border-primary"
              >
                <ul className="flex max-h-64 flex-col overflow-y-auto py-1">
                  {suggestions.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={`${SHOPS[shop].home}/products?q=${encodeURIComponent(s.label)}`}
                        onClick={() => addRecentSearch(s.label)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-foreground/85 hover:bg-muted"
                      >
                        <HugeiconsIcon
                          icon={Search01Icon}
                          strokeWidth={2}
                          className="size-3.5 shrink-0 text-muted-foreground"
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {s.label}
                        </span>
                        {s.hint && (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {s.hint}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            </div>
          </div>

          {showRecentSearches && (
            <RecentSearches
              searches={recentSearches}
              onSelect={addRecentSearch}
              onClear={clearRecentSearches}
              className="mt-3"
            />
          )}

          {/* Popular categories: compact scannable chips on mobile */}
          {showCategoryChips && categories.length > 0 && (
            <div className="-mx-4 mt-3 no-scrollbar flex snap-x scroll-pl-4 gap-2 overflow-x-auto px-4 pb-0.5 sm:hidden">
              {categories.slice(0, 8).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/category/${cat.slug}`}
                  className="flex h-10 shrink-0 press snap-start items-center gap-2 rounded-md border border-border bg-card pr-3 pl-1 text-xs font-medium"
                >
                  {cat.image_path ? (
                    <span className="relative size-8 shrink-0 overflow-hidden rounded-sm bg-muted">
                      <Image
                        src={publicTransformedImageUrl(
                          "category_images",
                          cat.image_path,
                          { width: 100, height: 100 }
                        )}
                        alt=""
                        aria-hidden
                        fill
                        sizes="32px"
                        className="object-cover"
                      />
                    </span>
                  ) : (
                    <span
                      aria-hidden
                      className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-sm font-bold text-primary"
                    >
                      {cat.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-28 truncate">{cat.name}</span>
                </Link>
              ))}
            </div>
          )}

          {/* Hot searches: desktop/tablet discovery row */}
          {trending.length > 0 && (
            <div className="mt-3 hidden items-center gap-2 px-1 sm:flex">
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                Hot:
              </span>
              <div className="no-scrollbar flex min-w-0 flex-1 snap-x gap-1.5 overflow-x-auto py-0.5 lg:flex-wrap lg:overflow-visible">
                {trending.map((term) => (
                  <Link
                    key={term}
                    href={`${SHOPS[shop].home}/products?q=${encodeURIComponent(term)}`}
                    onClick={() => addRecentSearch(term)}
                    className="inline-flex h-9 shrink-0 snap-start items-center rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground/80 transition-colors active:bg-muted lg:h-auto lg:shrink lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:hover:text-primary lg:hover:underline"
                  >
                    <span className="max-w-36 truncate">{term}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Category browse: desktop-only list (mobile uses bottom-nav Categories) */}
        {showCategoryList && (
        <nav
          aria-label="Browse categories"
          className="mt-4 hidden overflow-hidden rounded-b-lg border-t border-border sm:mt-5 lg:block"
        >
          <div className="border-b border-border bg-muted/40 px-4 py-2.5">
            <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
              All Categories
            </p>
          </div>

          <ul className="flex flex-col">
            {visible.map((cat) => {
              const isActive = activeSlugState === cat.slug
              return (
                <li
                  key={cat.id}
                  className="border-b border-border last:border-b-0"
                >
                  <Link
                    href={`/category/${cat.slug}`}
                    aria-current={isActive ? "page" : undefined}
                    onMouseEnter={() => setActiveSlugState(cat.slug)}
                    onFocus={() => setActiveSlugState(cat.slug)}
                    className={
                      isActive
                        ? "flex items-center justify-between border-l-2 border-primary bg-background px-4 py-2.5 text-sm font-bold text-primary"
                        : "flex items-center justify-between border-l-2 border-transparent px-4 py-2.5 text-sm font-medium text-foreground/80"
                    }
                  >
                    <span className="truncate">{cat.name}</span>
                    <HugeiconsIcon
                      icon={ArrowRight01Icon}
                      strokeWidth={2}
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                  </Link>
                </li>
              )
            })}
            {hasMore && (
              <li className="border-t border-border">
                <Link
                  href="/categories"
                  className="flex items-center justify-between px-4 py-2.5 text-sm font-bold text-primary"
                >
                  <span className="truncate">
                    Show all {categories.length} categories
                  </span>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    strokeWidth={2.5}
                    className="size-3.5 shrink-0"
                  />
                </Link>
              </li>
            )}
          </ul>
        </nav>
        )}
      </div>
    </div>
  )
}
