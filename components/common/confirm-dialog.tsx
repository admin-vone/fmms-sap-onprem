"use client"

import { useCallback, useState } from "react"
import { Loader2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

/**
 * The one destructive-confirmation dialog.
 *
 * It replaces `window.confirm()`, which is not merely a style difference: a kiosk or embedded webview
 * can suppress native dialogs, and then `confirm()` returns false and the delete silently does nothing
 * (or, in some shells, returns true and deletes with no confirmation at all). Every call site it
 * replaced was guarding an irreversible delete. Styling is copied from the existing AlertDialog in
 * `app/employees/page.tsx`, so the 11 screens already using that pattern do not change.
 */
export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  pendingLabel?: string
  isPending?: boolean
  onConfirm: () => void | Promise<void>
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  pendingLabel = "Deleting...",
  isPending = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            // preventDefault stops Radix closing the dialog on click, so `isPending` can actually
            // render and a failed delete leaves the dialog open to retry (DESIGN.md §2.9: failure
            // never closes the dialog). Closing is the caller's job — `useConfirm` below already
            // does it via settle(), and every direct caller closes in its own success path.
            onClick={(event) => {
              event.preventDefault()
              onConfirm()
            }}
            disabled={isPending}
            className="bg-red-600 text-white hover:bg-red-700 focus:ring-red-600"
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {pendingLabel}
              </>
            ) : (
              confirmLabel
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * Turns a `window.confirm()` call site into a dialog without restructuring the component:
 * keep calling `confirm(...)` in the handler and render <Confirm /> once in the tree.
 */
export function useConfirm() {
  const [state, setState] = useState<{
    open: boolean
    title: string
    description: React.ReactNode
    confirmLabel?: string
    resolve?: (ok: boolean) => void
  }>({ open: false, title: "", description: "" })

  const confirm = useCallback(
    (opts: { title: string; description: React.ReactNode; confirmLabel?: string }) =>
      new Promise<boolean>((resolve) => {
        setState({ ...opts, open: true, resolve })
      }),
    []
  )

  const settle = (ok: boolean) => {
    state.resolve?.(ok)
    setState((s) => ({ ...s, open: false, resolve: undefined }))
  }

  const dialog = (
    <ConfirmDialog
      open={state.open}
      onOpenChange={(o) => { if (!o) settle(false) }}
      title={state.title}
      description={state.description}
      confirmLabel={state.confirmLabel}
      onConfirm={() => settle(true)}
    />
  )

  return { confirm, dialog }
}
