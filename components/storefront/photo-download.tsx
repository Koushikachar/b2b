"use client"

import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Album02Icon, Download01Icon, Image01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { publicImageUrl } from "@/lib/storage"
import { zipFiles } from "@/lib/zip"

/** Full-size JPG: selling sites take JPG, not every one takes WebP. The site's own copy, not a download from Supabase. */
async function photo(path: string): Promise<Blob> {
  const url = `/_next/image?url=${encodeURIComponent(publicImageUrl("product_images", path))}&w=1920&q=90`
  const response = await fetch(url, { headers: { Accept: "image/jpeg" } })
  if (!response.ok) throw new Error(`photo ${response.status}`)
  return response.blob()
}

function save(blob: Blob, name: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  // Some browsers read the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

/** On the large product photo: saves the photo shown, or all of them as one ZIP. */
export function PhotoDownload({ paths, current, title }: { paths: string[]; /** -1 while the video is shown. */ current: number; title: string }) {
  const [busy, setBusy] = useState(false)
  const name = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "product"

  async function run(job: () => Promise<void>) {
    setBusy(true)
    try {
      await job()
    } catch {
      toast.add({ type: "error", title: "Could not download", description: "Check your connection and try again." })
    }
    setBusy(false)
  }
  const one = (index: number) => run(async () => save(await photo(paths[index]), `${name}-${index + 1}.jpg`))
  const all = () =>
    run(async () => {
      const files = await Promise.all(
        paths.map(async (path, i) => ({ name: `${name}-${i + 1}.jpg`, data: new Uint8Array(await (await photo(path)).arrayBuffer()) })),
      )
      save(zipFiles(files), `${name}-photos.zip`)
    })

  const look = "bg-card/95 shadow-sm"
  const inside = (
    <>
      {busy ? <Spinner /> : <HugeiconsIcon icon={Download01Icon} strokeWidth={2} aria-hidden />}
      {busy ? "Downloading…" : "Download"}
    </>
  )
  if (paths.length === 1) {
    return (
      <Button type="button" variant="outline" className={look} disabled={busy} aria-label="Download photo" onClick={() => one(0)}>
        {inside}
      </Button>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" className={look} disabled={busy} aria-label="Download photos" />}>
        {inside}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {current >= 0 ? (
          <DropdownMenuItem className="min-h-10" onClick={() => one(current)}>
            <HugeiconsIcon icon={Image01Icon} strokeWidth={2} aria-hidden />
            This photo
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem className="min-h-10" onClick={all}>
          <HugeiconsIcon icon={Album02Icon} strokeWidth={2} aria-hidden />
          All {paths.length} photos (ZIP)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
