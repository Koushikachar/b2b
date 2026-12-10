"use client"

import { useEffect, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { deleteDeliveryVideo } from "@/lib/supplier/delivery-video-actions"

export function DeleteDeliveryVideoButton({ id }: { id: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Delete this video from the site?")) return
        start(async () => {
          await deleteDeliveryVideo(id)
          router.refresh()
        })
      }}
    >
      {pending ? "Deleting…" : "Delete"}
    </Button>
  )
}

/** While a video is being edited, refresh the list every 15 s. */
export function RefreshWhileEditing() {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 15_000)
    return () => clearInterval(timer)
  }, [router])
  return null
}
