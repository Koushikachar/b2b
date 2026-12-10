import { redirect } from "next/navigation"
import type { Metadata } from "next"
import { createClient } from "@/lib/supabase/server"
import { getAuthUser } from "@/lib/auth/session"
import { getSupplierContext, requireDashboardArea } from "@/lib/auth/guard"
import { LOGIN_PATH } from "@/lib/auth/paths"
import { publicImageUrl } from "@/lib/storage"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DeliveryVideoUploader } from "./delivery-video-uploader"
import { DeleteDeliveryVideoButton, RefreshWhileEditing } from "./delivery-video-row-actions"

export const metadata: Metadata = { title: "Delivery videos" }

type Row = {
  id: string
  status: "queued" | "processing" | "ready" | "failed"
  video_path: string | null
  poster_path: string | null
  error: string | null
  created_at: string
}

const STATUS = {
  queued: { label: "Waiting", variant: "secondary" },
  processing: { label: "Editing", variant: "secondary" },
  ready: { label: "On the site", variant: "default" },
  failed: { label: "Failed", variant: "destructive" },
} as const

/**
 * Products → Delivery videos: suppliers upload full-length customer delivery
 * videos; each is edited into a 1-minute highlight clip with music
 * (scripts/delivery-video-worker.mjs) and shown on their product pages.
 */
export default async function DeliveryVideosPage() {
  await requireDashboardArea("products")
  const supabase = await createClient()
  const user = await getAuthUser(supabase)
  if (!user) redirect(LOGIN_PATH)
  const ctx = await getSupplierContext(supabase, user.id)
  if (!ctx) redirect("/supplier/onboarding")

  const { data } = await supabase
    .from("delivery_videos")
    .select("id, status, video_path, poster_path, error, created_at")
    .eq("company_id", ctx.companyId)
    .order("created_at", { ascending: false })
    .limit(50)
  const rows = (data ?? []) as Row[]
  const editing = rows.some((r) => r.status === "queued" || r.status === "processing")

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      {editing ? <RefreshWhileEditing /> : null}
      <div>
        <h1 className="text-xl font-bold tracking-tight">Delivery videos</h1>
        <p className="text-sm text-muted-foreground">
          Upload videos of your customers receiving their orders. Long videos (up to 1 GB) are edited into a 1-minute
          highlight clip with music and shown on your product pages, so new buyers can trust you.
        </p>
      </div>

      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle className="text-base">Add a video</CardTitle>
          <CardDescription>Only upload videos your customer agreed to share.</CardDescription>
        </CardHeader>
        <CardContent>
          <DeliveryVideoUploader companyId={ctx.companyId} />
        </CardContent>
      </Card>

      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle className="text-base">Your videos</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No videos yet.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-col gap-2 rounded-lg border border-border p-2">
                  {row.status === "ready" && row.video_path ? (
                    <video
                      src={publicImageUrl("delivery_videos", row.video_path)}
                      poster={row.poster_path ? publicImageUrl("delivery_videos", row.poster_path) : undefined}
                      controls
                      playsInline
                      preload="none"
                      className="aspect-9/16 w-full rounded-md bg-muted object-cover"
                    />
                  ) : (
                    <div className="flex aspect-9/16 w-full items-center justify-center rounded-md bg-muted p-3 text-center text-xs text-muted-foreground">
                      {row.status === "failed" ? (row.error ?? "This video could not be edited.") : "Editing into a 1-minute clip…"}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={STATUS[row.status].variant}>{STATUS[row.status].label}</Badge>
                    <DeleteDeliveryVideoButton id={row.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
