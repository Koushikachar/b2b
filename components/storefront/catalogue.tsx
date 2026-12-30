"use client"

import { useId, useState, useTransition } from "react"
import Image from "next/image"
import Link from "next/link"
import { SoftLink } from "@/components/storefront/soft-link"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  FilterIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons"
import { cn } from "cn"
import {
  buildCatalogueUrl,
  catalogueFiltersKey,
  countCatalogueFilters,
  parseCatalogueInteger,
  parseCatalogueNumber,
  type CatalogueFilters,
} from "@/lib/catalogue"
import { formatMoney } from "@/lib/format"
import { useCredits } from "@/components/layout/storefront-data"
import type {
  CatalogueCategory,
  CataloguePage,
} from "@/lib/storefront"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Slider } from "@/components/ui/slider"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { InfiniteCatalogueGrid } from "@/components/storefront/infinite-catalogue-grid"
import { CategoryFilterRail } from "@/components/storefront/category-tiles"
import { publicTransformedImageUrl } from "@/lib/storage"

const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "moq_asc", label: "MOQ: Low to High" },
] as const

const BEST_MATCH_OPTION = { value: "relevance", label: "Best match" } as const

function findCategory(categories: CatalogueCategory[], slug: string) {
  return categories.find((category) => category.slug === slug) ?? null
}

const PRICE_SLIDER_MAX = 100_000
const PRICE_SLIDER_STEP = 500
const MOQ_SLIDER_MAX = 500
const MOQ_SLIDER_STEP = 1

const PRICE_PRESETS = [
  { value: "under-500", label: "Under ₹500", max: 500 },
  { value: "500-2000", label: "₹500–2k", min: 500, max: 2_000 },
  { value: "2000-10000", label: "₹2k–10k", min: 2_000, max: 10_000 },
  { value: "10000-plus", label: "₹10k+", min: 10_000 },
] as const

const MOQ_PRESETS = [
  { value: "up-to-10", label: "Up to 10", max: 10 },
  { value: "10-50", label: "10–50", min: 10, max: 50 },
  { value: "50-100", label: "50–100", min: 50, max: 100 },
  { value: "100-plus", label: "100+", min: 100 },
] as const

type RangePreset = {
  value: string
  label: string
  min?: number
  max?: number
}

function selectedPreset(
  presets: readonly RangePreset[],
  minValue: string,
  maxValue: string,
  parse: (value: string | undefined) => number | undefined,
): string[] {
  const min = parse(minValue)
  const max = parse(maxValue)
  const match = presets.find(
    (preset) =>
      (preset.min ?? 0) === (min ?? 0) &&
      (preset.max ?? null) === (max ?? null),
  )
  return match ? [match.value] : []
}

function rangeLabel(
  minValue: string,
  maxValue: string,
  format: (value: number) => string,
  parse: (value: string | undefined) => number | undefined,
) {
  const min = parse(minValue)
  const max = parse(maxValue)
  return `${format(min ?? 0)} – ${max == null ? "Any" : format(max)}`
}

function FilterPanel({
  categories,
  filters,
  basePath,
  onNavigate,
}: {
  categories: CatalogueCategory[]
  filters: CatalogueFilters
  basePath: string
  onNavigate?: () => void
}) {
  const credits = useCredits()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const prefix = useId()
  const [minPrice, setMinPrice] = useState(
    filters.minPrice == null ? "" : String(filters.minPrice),
  )
  const [maxPrice, setMaxPrice] = useState(
    filters.maxPrice == null ? "" : String(filters.maxPrice),
  )
  const [minMoq, setMinMoq] = useState(
    filters.minMoq == null ? "" : String(filters.minMoq),
  )
  const [maxMoq, setMaxMoq] = useState(
    filters.maxMoq == null ? "" : String(filters.maxMoq),
  )

  const activeFilterCount = countCatalogueFilters(filters)
  const parsedMinPrice = parseCatalogueNumber(minPrice) ?? 0
  const parsedMaxPrice = parseCatalogueNumber(maxPrice) ?? PRICE_SLIDER_MAX
  const priceSliderMin = Math.min(
    Math.max(parsedMinPrice, 0),
    PRICE_SLIDER_MAX,
  )
  const priceSliderMax = Math.min(
    Math.max(parsedMaxPrice, priceSliderMin),
    PRICE_SLIDER_MAX,
  )
  const parsedMinMoq = parseCatalogueInteger(minMoq) ?? 0
  const parsedMaxMoq = parseCatalogueInteger(maxMoq) ?? MOQ_SLIDER_MAX
  const moqSliderMin = Math.min(Math.max(parsedMinMoq, 0), MOQ_SLIDER_MAX)
  const moqSliderMax = Math.min(
    Math.max(parsedMaxMoq, moqSliderMin),
    MOQ_SLIDER_MAX,
  )
  const pricePreset = selectedPreset(
    PRICE_PRESETS,
    minPrice,
    maxPrice,
    parseCatalogueNumber,
  )
  const moqPreset = selectedPreset(
    MOQ_PRESETS,
    minMoq,
    maxMoq,
    parseCatalogueInteger,
  )

  const navigate = (url: string) => {
    onNavigate?.()
    startTransition(() => router.push(url, { scroll: false }))
  }

  const setPresetRange = (
    preset: RangePreset | undefined,
    setMin: (value: string) => void,
    setMax: (value: string) => void,
  ) => {
    setMin(preset?.min == null ? "" : String(preset.min))
    setMax(preset?.max == null ? "" : String(preset.max))
  }

  const applyFilters = () => {
    let nextMinPrice = parseCatalogueNumber(minPrice)
    let nextMaxPrice = parseCatalogueNumber(maxPrice)
    if (
      nextMinPrice != null &&
      nextMaxPrice != null &&
      nextMinPrice > nextMaxPrice
    ) {
      ;[nextMinPrice, nextMaxPrice] = [nextMaxPrice, nextMinPrice]
    }

    let nextMinMoq = parseCatalogueInteger(minMoq)
    let nextMaxMoq = parseCatalogueInteger(maxMoq)
    if (nextMinMoq != null && nextMaxMoq != null && nextMinMoq > nextMaxMoq) {
      ;[nextMinMoq, nextMaxMoq] = [nextMaxMoq, nextMinMoq]
    }

    navigate(
      buildCatalogueUrl(basePath, filters, {
        minPrice: nextMinPrice,
        maxPrice: nextMaxPrice,
        minMoq: nextMinMoq,
        maxMoq: nextMaxMoq,
      }),
    )
  }

  const clearFilters = () => {
    navigate(
      buildCatalogueUrl(basePath, filters, {
        categorySlug: "",
        minPrice: undefined,
        maxPrice: undefined,
        minMoq: undefined,
        maxMoq: undefined,
        negotiable: undefined,
        sampleAvailable: undefined,
        imageToken: undefined,
        sort: filters.imageToken ? "newest" : filters.sort,
      }),
    )
  }

  return (
    <div
      className="overflow-hidden rounded-lg border border-border bg-card"
      aria-busy={isPending}
    >
      <div className="flex items-center justify-between border-b border-border bg-muted/30 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <HugeiconsIcon
            icon={FilterIcon}
            strokeWidth={2}
            className="size-4 text-primary"
          />
          <p className="text-sm font-bold tracking-tight">Filters</p>
          {activeFilterCount > 0 ? (
            <Badge variant="secondary">{activeFilterCount}</Badge>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-muted-foreground"
          onClick={clearFilters}
        >
          Reset
        </Button>
      </div>

      <div className="flex flex-col gap-3 p-3">
        {categories.length > 0 ? (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                  Categories
                </p>
                <SoftLink
                  href={buildCatalogueUrl(basePath, filters, {
                    categorySlug: "",
                  })}
                  onClick={onNavigate}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  All
                </SoftLink>
              </div>
              <div className="mt-2 flex max-h-56 scrollbar-thin scrollbar-gutter-stable flex-col gap-0.5 overflow-y-auto">
                {categories.map((category) => {
                  const active = filters.categorySlug === category.slug
                  return (
                    <SoftLink
                      key={category.id}
                      href={buildCatalogueUrl(basePath, filters, {
                        categorySlug: category.slug,
                      })}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                        active
                          ? "bg-primary/10 font-semibold text-primary"
                          : "font-medium text-foreground/80 hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="relative size-7 shrink-0 overflow-hidden rounded-sm border border-border bg-brand-50">
                          {category.imagePath ? (
                            <Image
                              src={publicTransformedImageUrl("category_images", category.imagePath, { width: 64, height: 64 })}
                              alt=""
                              fill
                              sizes="28px"
                              className="object-cover"
                            />
                          ) : (
                            <span aria-hidden className="flex h-full w-full items-center justify-center text-[11px] font-bold text-brand-700">
                              {category.name.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </span>
                        <span className="truncate">{category.name}</span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 text-[11px] font-normal tabular-nums",
                          active ? "text-primary/70" : "text-muted-foreground",
                        )}
                      >
                        {category.productCount}
                      </span>
                    </SoftLink>
                  )
                })}
              </div>
            </div>
            <Separator />
          </>
        ) : null}

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {credits ? "Price range (credits)" : "Price range"}
            </p>
            <span className="text-[11px] font-semibold text-foreground tabular-nums">
              {rangeLabel(
                minPrice,
                maxPrice,
                (value) => formatMoney(value, credits),
                parseCatalogueNumber,
              )}
            </span>
          </div>
          <Slider
            className="mt-3"
            value={[priceSliderMin, priceSliderMax]}
            onValueChange={(value) => {
              const [nextMin, nextMax] = value as number[]
              setMinPrice(nextMin > 0 ? String(nextMin) : "")
              setMaxPrice(nextMax < PRICE_SLIDER_MAX ? String(nextMax) : "")
            }}
            min={0}
            max={PRICE_SLIDER_MAX}
            step={PRICE_SLIDER_STEP}
            largeStep={PRICE_SLIDER_STEP * 10}
            thumbLabels={["Minimum price", "Maximum price"]}
          />
          <ToggleGroup
            aria-label="Price presets"
            variant="outline"
            size="sm"
            className="mt-3 flex w-full flex-wrap gap-1.5"
            value={pricePreset}
            onValueChange={(values) =>
              setPresetRange(
                PRICE_PRESETS.find((preset) => preset.value === values[0]),
                setMinPrice,
                setMaxPrice,
              )
            }
          >
            {PRICE_PRESETS.map((preset) => (
              <ToggleGroupItem
                key={preset.value}
                value={preset.value}
                className="h-7 flex-1 basis-[calc(50%-0.375rem)] justify-start rounded-sm px-2 text-[11px] aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary"
              >
                {credits ? preset.label.replaceAll("₹", "") : preset.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field className="gap-1">
              <FieldLabel
                htmlFor={`${prefix}-min-price`}
                className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
              >
                Min
              </FieldLabel>
              <InputGroup className="h-8">
                {credits ? null : (
                  <InputGroupAddon>
                    <InputGroupText>₹</InputGroupText>
                  </InputGroupAddon>
                )}
                <InputGroupInput
                  id={`${prefix}-min-price`}
                  type="number"
                  min={0}
                  inputMode="decimal"
                  placeholder="0"
                  value={minPrice}
                  onChange={(event) => setMinPrice(event.target.value)}
                />
              </InputGroup>
            </Field>
            <Field className="gap-1">
              <FieldLabel
                htmlFor={`${prefix}-max-price`}
                className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
              >
                Max
              </FieldLabel>
              <InputGroup className="h-8">
                {credits ? null : (
                  <InputGroupAddon>
                    <InputGroupText>₹</InputGroupText>
                  </InputGroupAddon>
                )}
                <InputGroupInput
                  id={`${prefix}-max-price`}
                  type="number"
                  min={0}
                  inputMode="decimal"
                  placeholder="Any"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                />
              </InputGroup>
            </Field>
          </div>
        </div>

        <Separator />

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Minimum order
            </p>
            <span className="text-[11px] font-semibold text-foreground tabular-nums">
              {rangeLabel(
                minMoq,
                maxMoq,
                String,
                parseCatalogueInteger,
              )}
            </span>
          </div>
          <Slider
            className="mt-3"
            value={[moqSliderMin, moqSliderMax]}
            onValueChange={(value) => {
              const [nextMin, nextMax] = value as number[]
              setMinMoq(nextMin > 0 ? String(nextMin) : "")
              setMaxMoq(nextMax < MOQ_SLIDER_MAX ? String(nextMax) : "")
            }}
            min={0}
            max={MOQ_SLIDER_MAX}
            step={MOQ_SLIDER_STEP}
            largeStep={25}
            thumbLabels={["Minimum order", "Maximum order"]}
          />
          <ToggleGroup
            aria-label="Minimum order presets"
            variant="outline"
            size="sm"
            className="mt-3 flex w-full flex-wrap gap-1.5"
            value={moqPreset}
            onValueChange={(values) =>
              setPresetRange(
                MOQ_PRESETS.find((preset) => preset.value === values[0]),
                setMinMoq,
                setMaxMoq,
              )
            }
          >
            {MOQ_PRESETS.map((preset) => (
              <ToggleGroupItem
                key={preset.value}
                value={preset.value}
                className="h-7 flex-1 basis-[calc(50%-0.375rem)] justify-start rounded-sm px-2 text-[11px] aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary"
              >
                {credits ? preset.label.replaceAll("₹", "") : preset.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field className="gap-1">
              <FieldLabel
                htmlFor={`${prefix}-min-moq`}
                className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
              >
                Min
              </FieldLabel>
              <Input
                id={`${prefix}-min-moq`}
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="0"
                className="h-8 bg-input/30"
                value={minMoq}
                onChange={(event) => setMinMoq(event.target.value)}
              />
            </Field>
            <Field className="gap-1">
              <FieldLabel
                htmlFor={`${prefix}-max-moq`}
                className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
              >
                Max
              </FieldLabel>
              <Input
                id={`${prefix}-max-moq`}
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Any"
                className="h-8 bg-input/30"
                value={maxMoq}
                onChange={(event) => setMaxMoq(event.target.value)}
              />
            </Field>
          </div>
        </div>

        <Button className="w-full" onClick={applyFilters}>
          Apply filters
        </Button>
      </div>
    </div>
  )
}

export function Catalogue({
  categoryData,
  filters,
  initialPage,
  basePath,
  title,
  description,
  headingLevel = "h2",
  showCategoryRail = false,
  priceExitPath,
  storeId,
}: {
  categoryData: CatalogueCategory[]
  filters: CatalogueFilters
  initialPage: CataloguePage
  basePath: string
  /** The shop this list belongs to (Core or Select). */
  storeId?: string | null
  title: string
  description?: string
  headingLevel?: "h1" | "h2"
  /** "Shop by category" image tiles under the filter row; tap filters in place. */
  showCategoryRail?: boolean
  /**
   * Set on pages whose identity is a price range (Under ₹X). The range shows
   * as one "Under ₹X" chip; removing it, or "Clear all", leaves for this path
   * (e.g. /products) keeping the other filters.
   */
  priceExitPath?: string
}) {
  const router = useRouter()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const filterKey = catalogueFiltersKey(filters)
  const activeFilterCount = countCatalogueFilters(filters)
  const credits = useCredits()
  // Rupee chips keep the plain number of the page's own title (₹2000).
  const money = (value: number) => (credits ? formatMoney(value, true) : `₹${value}`)
  const activeCategory = filters.categorySlug
    ? findCategory(categoryData, filters.categorySlug)
    : null
  const hasImageSearch = !!filters.imageToken
  const sortOptions = hasImageSearch || filters.query
    ? [BEST_MATCH_OPTION, ...SORT_OPTIONS]
    : SORT_OPTIONS

  const noPrice = { minPrice: undefined, maxPrice: undefined }
  const priceChips = priceExitPath
    ? filters.maxPrice != null
      ? [{ key: "price", label: `Under ${money(filters.maxPrice)}`, overrides: noPrice, path: priceExitPath }]
      : []
    : [
        filters.minPrice != null
          ? { key: "minPrice", label: `Min price: ${money(filters.minPrice)}`, overrides: { minPrice: undefined } }
          : null,
        filters.maxPrice != null
          ? { key: "maxPrice", label: `Max price: ${money(filters.maxPrice)}`, overrides: { maxPrice: undefined } }
          : null,
      ]

  const activeFilters: { key: string; label: string; overrides: Partial<CatalogueFilters>; path?: string }[] = [
    ...priceChips,
    filters.minMoq != null
      ? {
          key: "minMoq",
          label: `Min MOQ: ${filters.minMoq}`,
          overrides: { minMoq: undefined },
        }
      : null,
    filters.maxMoq != null
      ? {
          key: "maxMoq",
          label: `Max MOQ: ${filters.maxMoq}`,
          overrides: { maxMoq: undefined },
        }
      : null,
    filters.negotiable
      ? {
          key: "negotiable",
          label: "Negotiable",
          overrides: { negotiable: undefined },
        }
      : null,
    filters.sampleAvailable
      ? {
          key: "sampleAvailable",
          label: "Sample available",
          overrides: { sampleAvailable: undefined },
        }
      : null,
  ]
    .filter((item): item is NonNullable<typeof item> => item != null)

  const clearAll = () => {
    startTransition(() =>
      router.push(
        buildCatalogueUrl(priceExitPath ?? basePath, filters, {
          categorySlug: "",
          minPrice: undefined,
          maxPrice: undefined,
          minMoq: undefined,
          maxMoq: undefined,
          negotiable: undefined,
          sampleAvailable: undefined,
          imageToken: undefined,
          sort: hasImageSearch ? "newest" : filters.sort,
        }),
        // Leaving for another page (e.g. Under ₹X → home) starts at its top.
        { scroll: Boolean(priceExitPath && priceExitPath !== basePath) },
      ),
    )
  }

  const Heading = headingLevel

  return (
    <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
      <aside className="hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto lg:pr-1">
        <FilterPanel
          key={filterKey}
          categories={categoryData}
          filters={filters}
          basePath={basePath}
        />
      </aside>

      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <Heading className="text-xl font-bold tracking-tight text-foreground">
              {title}
            </Heading>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {initialPage.total.toLocaleString("en-IN")} product
              {initialPage.total === 1 ? "" : "s"}
              {filters.query && !initialPage.similar ? <> for &ldquo;{filters.query}&rdquo;</> : null}
              {activeCategory ? <> in {activeCategory.name}</> : null}
            </p>
            {filters.query && initialPage.similar && initialPage.total > 0 ? (
              <p className="mt-0.5 text-sm text-foreground">
                No exact match for &ldquo;{filters.query}&rdquo;. Showing similar products.
              </p>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={filtersOpen || activeFilterCount > 0 ? "default" : "outline"}
              size="sm"
              className="lg:hidden"
              onClick={() => setFiltersOpen(true)}
              aria-expanded={filtersOpen}
              aria-controls="catalogue-mobile-filters"
            >
              <HugeiconsIcon
                icon={FilterIcon}
                strokeWidth={2}
                data-icon="inline-start"
              />
              Filters
              {activeFilterCount > 0 ? (
                <Badge variant="secondary" className="ml-1">
                  {activeFilterCount}
                </Badge>
              ) : null}
            </Button>

            <Select
              value={filters.sort}
              onValueChange={(value) => {
                if (!value) return
                startTransition(() =>
                  router.push(
                    buildCatalogueUrl(basePath, filters, {
                      sort: value as CatalogueFilters["sort"],
                    }),
                    { scroll: false },
                  ),
                )
              }}
            >
              <SelectTrigger aria-label="Sort products" className="w-44">
                {/* Without a render function Base UI shows the raw value ("price_desc"). */}
                <SelectValue>
                  {(value: string) =>
                    sortOptions.find((option) => option.value === value)?.label ?? "Sort by"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {sortOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        {showCategoryRail ? (
          <CategoryFilterRail
            categories={categoryData.map((c) => ({
              id: c.id,
              name: c.name,
              slug: c.slug,
              image_path: c.imagePath,
              product_count: c.productCount,
            }))}
            activeSlug={filters.categorySlug}
            hrefFor={(slug) => buildCatalogueUrl(basePath, filters, { categorySlug: slug })}
            clearHref={buildCatalogueUrl(basePath, filters, { categorySlug: "" })}
          />
        ) : null}

        {hasImageSearch ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2">
            <p className="flex items-center gap-2 text-sm text-foreground">
              <HugeiconsIcon
                icon={Search01Icon}
                strokeWidth={2}
                className="size-4 text-primary"
              />
              Showing products visually similar to your photo.
            </p>
            <Link
              href={buildCatalogueUrl(basePath, filters, {
                imageToken: undefined,
                sort: "newest",
              })}
              className="text-xs font-medium text-primary hover:underline"
            >
              Clear image search
            </Link>
          </div>
        ) : null}

        {(activeCategory || activeFilters.length > 0) && (
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {activeCategory ? (
              <SoftLink
                href={buildCatalogueUrl(basePath, filters, { categorySlug: "" })}
                aria-label={`Remove ${activeCategory.name} filter`}
                className="inline-flex items-center gap-1 rounded-sm border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/20"
              >
                {activeCategory.name}
                <span aria-hidden>×</span>
              </SoftLink>
            ) : null}
            {activeFilters.map((filter) => {
              const chip = {
                href: buildCatalogueUrl(filter.path ?? basePath, filters, filter.overrides),
                "aria-label": `Remove ${filter.label} filter`,
                className:
                  "inline-flex items-center gap-1 rounded-sm border border-border bg-card px-2 py-0.5 text-xs font-medium text-foreground hover:bg-muted",
                children: (
                  <>
                    {filter.label}
                    <span aria-hidden>×</span>
                  </>
                ),
              }
              // Leaving for another page (Under ₹X → home) is a normal navigation
              // that starts at the top; filters on this page update in place.
              return filter.path && filter.path !== basePath ? (
                <Link key={filter.key} {...chip} />
              ) : (
                <SoftLink key={filter.key} {...chip} />
              )
            })}
            <button
              type="button"
              onClick={clearAll}
              className="text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              Clear all
            </button>
          </div>
        )}

        <div className="relative" aria-busy={isPending}>
          {/* Loader over the current results while a filter applies in place
              (this page's own changes, or a "Shop by category" tile). */}
          <div className="catalogue-loading" data-active={isPending || undefined}>
            <div className="sticky top-28 flex flex-col items-center gap-1 rounded-xl bg-card/90 px-5 py-3 shadow-sm">
              <Image src="/loading-globe.svg" alt="" width={64} height={64} unoptimized className="size-16" />
              <span aria-hidden className="text-xs font-semibold">Loading products</span>
            </div>
          </div>
          <InfiniteCatalogueGrid
            key={filterKey}
            initialPage={initialPage}
            filters={filters}
            storeId={storeId}
          />
        </div>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent
          id="catalogue-mobile-filters"
          side="bottom"
          className="max-h-[88svh] overflow-y-auto"
        >
          <SheetHeader>
            <SheetTitle>Filter products</SheetTitle>
            <SheetDescription>
              Narrow the catalogue by category, price and minimum order.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <FilterPanel
              key={filterKey}
              categories={categoryData}
              filters={filters}
              basePath={basePath}
              onNavigate={() => setFiltersOpen(false)}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
