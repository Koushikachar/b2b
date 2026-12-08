import { redirect } from "next/navigation"
import { canSeeShop, getShopStoreBySlug } from "@/lib/shop-store"

/**
 * D2H Select while it is being tested: only its preview accounts get in;
 * everyone else goes to Core. (The database hides its products anyway.)
 */
export default async function SelectLayout({ children }: { children: React.ReactNode }) {
  const select = await getShopStoreBySlug("d2h-select")
  if (select.slug !== "d2h-select" || !(await canSeeShop(select.id))) redirect("/")
  return children
}
