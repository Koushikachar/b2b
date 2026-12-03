"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"

/** "What describes you" filter. Each option carries the page it leads to. */
export function AudienceTypeFilter({
  value,
  options,
}: {
  value: string
  options: { value: string; label: string; href: string }[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <NativeSelect
      key={value}
      aria-label="Customer type"
      aria-busy={pending}
      defaultValue={value}
      onChange={(event) => {
        const next = options.find((option) => option.value === event.target.value)
        if (next) startTransition(() => router.push(next.href))
      }}
    >
      {options.map((option) => (
        <NativeSelectOption key={option.value} value={option.value}>
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
