import { redirect } from "next/navigation"
import { canSeeShopSlug } from "@/shops/shared/current-shop"

/** While Dropship is being tested only its preview accounts get in. (The database hides its products anyway.) */
export default async function DropshipLayout({ children }: { children: React.ReactNode }) {
  if (!(await canSeeShopSlug("dropshopping"))) redirect("/core")
  return children
}
