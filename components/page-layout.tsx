"use client"

import type React from "react"
import { cn } from "@/lib/utils"

interface PageLayoutProps {
  children: React.ReactNode
  className?: string
}

export function PageLayout({ children, className }: PageLayoutProps) {
  return <div className={cn("h-full flex flex-col", className)}>{children}</div>
}

interface PageHeaderProps {
  children: React.ReactNode
  className?: string
}

export function PageHeader({ children, className }: PageHeaderProps) {
  return <div className={cn("flex-shrink-0 rounded-md space-y-6 pb-4  ", className)}>{children}</div>
}

interface PageContentProps {
  children: React.ReactNode
  className?: string
}

export function PageContent({ children, className }: PageContentProps) {
  return (
    <div className={cn("flex-1 overflow-hidden pt-4", className)}>
      {/* The scroll container owns the vertical rhythm between a page's sections (DESIGN.md §2.1).
          It used to own none, so each page invented its own: /employees and /safety-inspection wrap
          their content in `space-y-6`, /checklists in `space-y-4`, and /maintenance, /tickets,
          /parts and /notice-board wrapped in nothing at all — their stats, filter bar and tab strip
          rendered flush against each other.

          `space-y` only adds margin BETWEEN siblings, so this is a no-op for any page that already
          wraps its content in a single element; those keep whatever rhythm they chose. */}
      <div className="h-full overflow-y-auto custom-scrollbar space-y-6">{children}</div>
    </div>
  )
}
