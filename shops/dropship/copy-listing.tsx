"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { Copy01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

/** Copies a product's title and description, ready to paste into the seller's own store. */
export function CopyListing({ text }: { text: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      toast.add({ type: "success", title: "Title and description copied" })
    } catch {
      toast.add({ type: "error", title: "Could not copy", description: "Open the product and copy the text there." })
    }
  }
  return (
    <Button type="button" variant="outline" onClick={copy} className="h-11 sm:h-9">
      <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} aria-hidden />
      Copy title and description
    </Button>
  )
}
