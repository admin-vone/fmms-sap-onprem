"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/80  data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        // Header and footer stay put; only the middle scrolls. Two mechanisms, on purpose:
        //
        //   1. `<DialogBody>` — the explicit way. It owns the scroll, so header/footer are
        //      STRUCTURALLY static. Required when a form nests its footer inside its own wrapper,
        //      because sticky binds to the nearest ancestor's content box, not to this element.
        //   2. `overflow-y-auto` here + `sticky` on the header/footer — the fallback that works
        //      without touching a dialog, as long as they are direct children of this element.
        //
        // The fallback is why this scrolls rather than `overflow-hidden`: a dialog that has not been
        // migrated to DialogBody must still SCROLL, never clip. flex-col (not grid) is load-bearing —
        // in a grid parent a sticky child binds to its own grid area and never pins. Measured.
        //
        // HORIZONTAL padding lives here (the slots cancel it with -mx-6 so their borders and
        // backgrounds span the full width). VERTICAL padding does NOT, and that is load-bearing:
        //
        // `sticky top-0` resolves against this element's PADDING box, not its border box. With
        // `py-6` the stuck header parked 24px below the dialog's top edge, so scrolled content
        // stayed visible in that 24px strip — content appearing to run over the header and under
        // the footer. The header's `-mt-6` only fixed the initial position, never the stuck one.
        // With `py-0` the padding box top IS the dialog top, so a stuck header covers everything.
        // Each slot now owns its own vertical padding instead.
        // Bottom breathing room for dialogs that have no DialogFooter (read-only detail views, and
        // forms whose buttons live inside their own content div). `mb-6` matches px-6 so the
        // perimeter is even on all four sides.
        //
        // `nth-last-child(2)`, NOT `last-child`: the close (X) button below is rendered AFTER
        // {children}, so it is the real last element. Targeting `last-child` put the margin on an
        // absolutely-positioned button, where it did nothing — dialogs still sat flush at the
        // bottom. The `:not` still skips a DialogFooter, which supplies its own padding.
        "[&>*:nth-last-child(2):not([data-dialog-footer])]:mb-6",
        // Same for the two dialogs that have no header at all — their first child needs the top
        // 24px that DialogHeader would otherwise provide.
        "[&>*:first-child:not([data-dialog-header])]:mt-6",
        "fixed left-[50%] top-[50%] z-50 flex flex-col w-full max-w-lg max-h-[90vh] overflow-y-auto translate-x-[-50%] translate-y-[-50%] border bg-background px-6 py-0 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
        className
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-4 top-4 z-30 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground">
        {/* Icon was commented out, leaving a 0-content button with only an sr-only label — two
            dialogs have no Cancel button either, so a sighted user had no visible way out. */}
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
))
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  // shrink-0 keeps it at its natural height while DialogBody takes the remaining space.
  // No `-mt-6`: DialogContent has no vertical padding to cancel any more, and a negative top margin
  // would now pull the header outside the dialog.
  <div
    data-dialog-header=""
    className={cn(
      // pt-6 == px-6, so the gap above the title matches the gap at the sides.
      "sticky top-0 z-20 -mx-6 mb-4 flex shrink-0 flex-col space-y-1 border-b bg-background px-6 pb-4 pt-6 text-center sm:text-left",
      className
    )}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

/**
 * The scrollable region of a dialog. Put the form fields here.
 *
 * This is the ONLY part of a dialog that scrolls — that is what makes DialogHeader and
 * DialogFooter static. A dialog whose fields are not wrapped in DialogBody will overflow
 * its container instead of scrolling.
 */
const DialogBody = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    data-dialog-body=""
    className={cn("-mx-6 min-h-0 flex-1 overflow-y-auto px-6", className)}
    {...props}
  />
)
DialogBody.displayName = "DialogBody"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  // shrink-0 + last slot = always visible at the bottom, never scrolls away.
  // `sm:justify-end` puts the primary action bottom-right; flex-col-reverse stacks it on top on
  // mobile so the primary is closest to the thumb.
  // No `-mb-6`, for the same reason as the header: with DialogContent at py-0 there is nothing to
  // cancel, and `sticky bottom-0` now parks flush against the dialog's bottom edge.
  <div
    data-dialog-footer=""
    className={cn(
      // pb-6 == px-6, so the gap below the buttons matches the gap at the sides.
      "sticky bottom-0 z-20 -mx-6 mt-4 flex shrink-0 flex-col-reverse gap-2 border-t bg-background px-6 pb-6 pt-4 sm:flex-row sm:justify-end sm:space-x-2",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold leading-none tracking-tight",
      className
    )}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
