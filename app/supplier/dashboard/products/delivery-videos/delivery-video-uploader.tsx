"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { Upload01Icon } from "@hugeicons/core-free-icons"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { queueDeliveryVideo } from "@/lib/supplier/delivery-video-actions"

const MAX_BYTES = 1024 * 1024 * 1024
const EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/x-m4v": "m4v",
  "video/webm": "webm",
  "video/x-matroska": "mkv",
  "video/3gpp": "3gp",
}

/**
 * Sends a full-length delivery video straight to the private inbox (up to
 * 1 GB, with progress), then queues it for the editing worker.
 */
export function DeliveryVideoUploader({ companyId }: { companyId: string }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  async function upload(file: File) {
    setResult(null)
    const ext = EXT[file.type]
    if (!ext) return setResult({ ok: false, message: "Choose a video file (MP4, MOV, WebM, MKV or 3GP)." })
    if (file.size > MAX_BYTES) return setResult({ ok: false, message: "This video is over 1 GB. Trim it or send a smaller copy." })

    const { data } = await createClient().auth.getSession()
    const token = data.session?.access_token
    if (!token) return setResult({ ok: false, message: "Sign in again to continue." })

    const path = `${companyId}/${crypto.randomUUID()}.${ext}`
    setProgress(0)
    // XMLHttpRequest, not fetch: it reports upload progress for big files.
    const ok = await new Promise<boolean>((resolve) => {
      const xhr = new XMLHttpRequest()
      xhr.open("POST", `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/delivery_video_inbox/${path}`)
      xhr.setRequestHeader("Authorization", `Bearer ${token}`)
      xhr.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)
      xhr.setRequestHeader("Content-Type", file.type)
      xhr.setRequestHeader("x-upsert", "false")
      xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100))
      xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300)
      xhr.onerror = () => resolve(false)
      xhr.send(file)
    })
    setProgress(null)
    if (!ok) return setResult({ ok: false, message: "Upload failed. Check your connection and try again." })
    const queued = await queueDeliveryVideo(path)
    setResult(queued)
    if (queued.ok) router.refresh()
  }

  // Don't lose a half-sent upload by closing the tab.
  useEffect(() => {
    if (progress === null) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [progress])

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        type="file"
        accept="video/*"
        className="sr-only"
        aria-label="Choose a delivery video"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (file) void upload(file)
        }}
      />
      <Button onClick={() => input.current?.click()} disabled={progress !== null} className="w-full sm:w-auto">
        <HugeiconsIcon icon={Upload01Icon} strokeWidth={2} data-icon="inline-start" />
        {progress === null ? "Upload a delivery video" : `Uploading… ${progress}%`}
      </Button>
      {progress !== null ? (
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-primary transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {result ? (
        <Alert variant={result.ok ? "default" : "destructive"}>
          <AlertDescription>{result.message}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}
