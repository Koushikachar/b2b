import { getCachedHomeBanners } from "@/lib/storefront-cache"
import { HomeBannerCarousel, type HomeBanner } from "@/components/storefront/home-banner-carousel"

/**
 * Top banner of a shop from Dashboard → Banners ("Hero carousel" is Core's). Renders
 * nothing until an active hero banner exists. While loading, the page shows
 * HomeHeroSkeleton in the same frame, so keep the two in step.
 */
export async function HomeHeroSection({ slot = "hero" }: { slot?: "hero" | "select_hero" | "package_hero" }) {
  const banners = ((await getCachedHomeBanners()) as (HomeBanner & { slot: string })[]).filter(
    (banner) => banner.slot === slot,
  )
  if (banners.length === 0) return null
  if (slot === "package_hero") {
    return (
      <section aria-label="Featured">
        <HomeBannerCarousel banners={banners} wide />
      </section>
    )
  }

  return (
    <section aria-label="Featured" className="mx-auto w-full max-w-7xl px-4 pt-2">
      <HomeBannerCarousel banners={banners} />
    </section>
  )
}
