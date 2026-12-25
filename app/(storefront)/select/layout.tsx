import { redirect } from "next/navigation"
import { canSeeShopSlug } from "@/shops/shared/current-shop"

/**
 * D2H Select while it is being tested: only its preview accounts get in;
 * everyone else goes to Core. (The database hides its products anyway.)
 */
export default async function SelectLayout({ children }: { children: React.ReactNode }) {
  if (!(await canSeeShopSlug("d2h-select"))) redirect("/core")
  return children
}
