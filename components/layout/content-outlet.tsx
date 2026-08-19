"use client"

import type React from "react"
import { Suspense } from "react"
import { LoadingSpinner } from "@/components/loading-spinner"
import { ProfileCompletionBanner } from "@/components/profile-completion-banner"
import { TrialBanner } from "@/components/trial-banner"
import { cn } from "@/lib/utils"

interface ContentOutletProps {
  children: React.ReactNode
  className?: string
  showBanners?: boolean
}

export function ContentOutlet({ 
  children, 
  className,
  showBanners = true 
}: ContentOutletProps) {
  return (
    <div className={cn(
      "h-full border-white/20 dark:border-white/10 relative z-10 flex flex-col bg-transparent",
      className
    )}>
      <Suspense fallback={<LoadingSpinner />}>
        <div className="flex-1 glass-scrollbar bg-transparent h-full overflow-hidden min-h-0">
          {showBanners && (
            <div className="pt-0">
              <ProfileCompletionBanner />
              <TrialBanner variant="banner" />
            </div>
          )}
          <div 
            className="bg-transparent animate-fade-in overflow-hidden flex flex-col"
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              backdropFilter: 'blur(20px) saturate(180%)',
              WebkitBackdropFilter: 'blur(20px) saturate(180%)',
              borderRadius: "1rem",
              border: "2px solid rgba(255, 255, 255, 0.8)",
              padding: "1.5rem",
              margin: "0.5rem",
              marginLeft: "0.25rem",
              marginBottom: "0.5rem",
              height: "calc(100% - 1rem)",
              maxHeight: "calc(100% - 1rem)",
              boxSizing: "border-box",
            }}
          >
            <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 scrollbar-hide">
              {children}
            </div>
          </div>
        </div>
      </Suspense>
    </div>
  )
}
