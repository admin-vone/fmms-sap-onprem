"use client"

interface ProfileCompletionBannerProps {
  className?: string
  profileStatus?: {
    isComplete: boolean
    completionPercentage: number
  }
  onCompleteClick?: () => void
}

export function ProfileCompletionBanner(props: ProfileCompletionBannerProps) {
  // Disabled for demo purposes. This also resolves the previous TypeScript errors.
  return null
}
