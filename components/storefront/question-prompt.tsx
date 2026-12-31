"use client"

import { useState, useTransition } from "react"
import { usePathname } from "next/navigation"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { toast } from "@/components/ui/toast"
import { QUIET_PAGES, usePopupTurn } from "@/components/storefront/use-popup-turn"
import { saveBuyerAnswer } from "@/lib/buyer/question-actions"
import { QUESTION_LATER_SECONDS, QUESTION_PAUSE_COOKIE, QUESTION_PAUSE_SECONDS, type BuyerQuestion } from "@/lib/buyer/questions"

/** They look around first: the question comes after they have used the shop for a while. */
const DELAY_MS = 25_000
/** Longer lists (states) are one drop-down instead of a wall of choices. */
const MAX_ROWS = 8

const pause = (seconds: number) => {
  document.cookie = `${QUESTION_PAUSE_COOKIE}=1; path=/; max-age=${seconds}; SameSite=Lax`
}

const ROW = "flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2 text-sm font-medium has-data-checked:border-primary has-data-checked:bg-brand-50"

/** One short question for a customer who already chose their categories. At most one a day. */
export function QuestionPrompt({ question }: { question: BuyerQuestion }) {
  const quiet = QUIET_PAGES.test(usePathname() ?? "/")
  const [open, setOpen] = useState(false)
  const [answers, setAnswers] = useState<string[]>([])
  const [error, setError] = useState("")
  const [pending, startTransition] = useTransition()

  usePopupTurn(DELAY_MS, () => {
    pause(QUESTION_PAUSE_SECONDS)
    setOpen(true)
    return true
  }, !quiet)

  const later = () => {
    pause(QUESTION_LATER_SECONDS)
    setOpen(false)
  }

  function save() {
    startTransition(async () => {
      const result = await saveBuyerAnswer({ question: question.key, answers }).catch(() => ({
        ok: false,
        message: "Could not save. Check your connection and try again.",
      }))
      if (!result.ok) return setError(result.message)
      setOpen(false)
      toast.add({ type: "success", title: "Thank you", description: "This helps us choose products and offers for you." })
    })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : later())}>
      <DialogContent className="gap-4 sm:max-w-sm">
        <form
          className="flex max-h-[calc(100dvh-6rem)] flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <div className="pr-6">
            <DialogTitle className="text-lg font-bold tracking-tight">{question.title}</DialogTitle>
            <DialogDescription className="mt-0.5">{question.many ? "Choose one or more." : "One quick question."}</DialogDescription>
          </div>
          {question.choices.length > MAX_ROWS ? (
            <NativeSelect
              aria-label={question.title}
              className="w-full"
              value={answers[0] ?? ""}
              onChange={(event) => setAnswers(event.target.value ? [event.target.value] : [])}
            >
              <NativeSelectOption value="">Choose</NativeSelectOption>
              {question.choices.map((choice) => (
                <NativeSelectOption key={choice} value={choice}>{choice}</NativeSelectOption>
              ))}
            </NativeSelect>
          ) : question.many ? (
            <div role="group" aria-label={question.title} className="grid min-h-0 gap-1.5 overflow-y-auto">
              {question.choices.map((choice) => (
                <label key={choice} className={ROW}>
                  <Checkbox
                    checked={answers.includes(choice)}
                    onCheckedChange={(checked) => setAnswers((now) => (checked ? [...now, choice] : now.filter((value) => value !== choice)))}
                  />
                  {choice}
                </label>
              ))}
            </div>
          ) : (
            <RadioGroup value={answers[0] ?? ""} onValueChange={(value) => setAnswers([String(value)])} aria-label={question.title} className="grid min-h-0 gap-1.5 overflow-y-auto">
              {question.choices.map((choice) => (
                <label key={choice} className={ROW}>
                  <RadioGroupItem value={choice} />
                  {choice}
                </label>
              ))}
            </RadioGroup>
          )}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="h-11 flex-1" onClick={later}>Maybe later</Button>
            <Button type="submit" className="h-11 flex-1 font-bold" disabled={answers.length === 0 || pending}>{pending ? "Saving…" : "Save"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
