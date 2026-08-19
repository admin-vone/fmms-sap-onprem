"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { 
  Clock, 
  X, 
  Crown, 
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettingsStore } from "@/stores/settings-store"
import { formatDate } from "@/lib/date-utils"
import { TRIAL_SALES_EMAIL } from "@/lib/trial-shared"

// Trial configuration now handled by global settings store in @/stores/settings-store


interface TrialBannerProps {
  className?: string
  variant?: 'banner' | 'card' | 'minimal'
}

export function TrialBanner({ className, variant = 'banner' }: TrialBannerProps) {
  const [isVisible, setIsVisible] = useState(true)
  const [timeLeft, setTimeLeft] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0
  })
  
  const { trialEndDate: storeTrialEndDate, fetchTrialSettings } = useSettingsStore()

  useEffect(() => {
    fetchTrialSettings()
  }, [fetchTrialSettings])

  useEffect(() => {
    // Trial period configurable in settings
    const trialEndDate = new Date(storeTrialEndDate)
    
    const updateTimer = () => {
      const now = new Date()
      const difference = trialEndDate.getTime() - now.getTime()
      
      if (difference > 0) {
        const days = Math.floor(difference / (1000 * 60 * 60 * 24))
        const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
        const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60))
        const seconds = Math.floor((difference % (1000 * 60)) / 1000)
        
        setTimeLeft({ days, hours, minutes, seconds })
      } else {
        // Trial has ended
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 })
      }
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)

    return () => clearInterval(interval)
  }, [storeTrialEndDate])

  const handleUpgrade = () => {
    // Handle upgrade action
    window.open(`mailto:${TRIAL_SALES_EMAIL}?subject=Upgrade%20Request&body=I%20would%20like%20to%20upgrade%20my%20FMMS%20360%20trial%20to%20a%20full%20license.`, '_blank')
  }

  const handleContact = () => {
    // Handle contact action
    window.open(`mailto:${TRIAL_SALES_EMAIL}?subject=Trial%20Support&body=I%20need%20help%20with%20my%20FMMS%20360%20trial.`, '_blank')
  }

  // Hide banner if dismissed or if trial has ended
  if (!isVisible || (timeLeft.days === 0 && timeLeft.hours === 0 && timeLeft.minutes === 0)) return null

  if (variant === 'minimal') {
    return (
      <div className={cn("fixed top-4 right-4 z-50", className)}>
        <Badge 
          variant="destructive" 
          className="px-3 py-1 text-xs font-medium bg-red-500 hover:bg-red-600 cursor-pointer"
          onClick={() => setIsVisible(false)}
        >
          <Clock className="w-3 h-3 mr-1" />
          Trial: {timeLeft.days}d {timeLeft.hours}h left
        </Badge>
      </div>
    )
  }

  if (variant === 'card') {
    return (
      <Card className={cn("border-orange-200 bg-gradient-to-r from-orange-50 to-yellow-50", className)}>
        <CardContent className="p-4">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-orange-100">
                <Clock className="h-5 w-5 text-orange-600" />
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-orange-900">Free Trial - Limited Time</h3>
                  <Badge variant="outline" className="text-xs border-orange-300 text-orange-700">
                    {timeLeft.days}d {timeLeft.hours}h {timeLeft.minutes}m left
                  </Badge>
                </div>
                <p className="text-sm text-orange-800">
                  Your FMMS 360 trial expires on <strong>{formatDate(new Date(storeTrialEndDate))}</strong> ({timeLeft.days} days remaining).
                  Upgrade now to keep all features active.
                </p>
                <div className="flex gap-2">
                  <Button 
                    size="sm" 
                    onClick={handleUpgrade}
                    className="bg-orange-600 hover:bg-orange-700 text-white"
                  >
                    <Crown className="w-4 h-4 mr-1" />
                    Upgrade Now
                  </Button>
                  <Button 
                    size="sm" 
                    variant="outline" 
                    onClick={handleContact}
                    className="border-orange-300 text-orange-700 hover:bg-orange-100"
                  >
                    Contact Sales
                  </Button>
                </div>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsVisible(false)}
              className="text-orange-600 hover:text-orange-700 hover:bg-orange-100"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  // Default banner variant
  return (
    <div className={cn("bg-gradient-to-r hidden from-orange-500 to-red-500 text-white", className)}>
      <div className="max-w-7xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              <span className="font-semibold">Free Trial - Limited Time!</span>
            </div>
            <div className="hidden sm:flex items-center gap-4 text-sm">
              <span>⏰ Expires in: <strong>{timeLeft.days}d {timeLeft.hours}h {timeLeft.minutes}m</strong></span>
              <span>🚀 <strong>All Features Active</strong></span>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Button 
              size="sm" 
              variant="secondary"
              onClick={handleUpgrade}
              className="bg-card text-orange-600 hover:bg-gray-100 font-medium"
            >
              <Crown className="w-4 h-4 mr-1" />
              Upgrade Now
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsVisible(false)}
              className="text-white hover:bg-card/20"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        
        {/* Mobile responsive info */}
        <div className="sm:hidden mt-2 text-sm">
          <div className="flex items-center justify-between">
            <span>⏰ Expires in: <strong>{timeLeft.days}d {timeLeft.hours}h</strong></span>
            <span>🚀 <strong>All Features Active</strong></span>
          </div>
        </div>
      </div>
    </div>
  )
}

// Trial status indicator for sidebar or other components
export function TrialStatusIndicator() {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0 })
  const [isTrialEnded, setIsTrialEnded] = useState(false)
  
  const { trialEndDate: storeTrialEndDate, fetchTrialSettings } = useSettingsStore()

  useEffect(() => {
    fetchTrialSettings()
  }, [fetchTrialSettings])

  useEffect(() => {
    // Trial period configurable in settings
    const trialEndDate = new Date(storeTrialEndDate)
    
    const updateTimer = () => {
      const now = new Date()
      const difference = trialEndDate.getTime() - now.getTime()
      if (difference > 0) {
        const days = Math.floor(difference / (1000 * 60 * 60 * 24))
        const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
        setTimeLeft({ days, hours })
        setIsTrialEnded(false)
      } else {
        // Trial has ended
        setTimeLeft({ days: 0, hours: 0 })
        setIsTrialEnded(true)
      }
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000 * 60) // Update every minute

    return () => clearInterval(interval)
  }, [storeTrialEndDate])

  // Show "Trial Ended" message
  if (isTrialEnded) {
    return (
      <div className="p-3 bg-gradient-to-r from-red-50 to-red-100 dark:from-red-950/50 dark:to-red-900/50 border border-red-300 dark:border-red-700 rounded-lg">
        <div className="flex items-center gap-2 mb-2">
          <Clock className="h-4 w-4 text-red-600 dark:text-red-400" />
          <span className="text-sm font-semibold text-red-900 dark:text-red-100">Trial Status</span>
        </div>
        <div className="space-y-1">
          <div className="text-xs font-bold text-red-800 dark:text-red-200">
            Trial Ended
          </div>
          <div className="text-xs text-red-700 dark:text-red-300">
            Only the Dashboard is available.
          </div>
          {/* The address itself, as a link. "contact sales" with no address left the user with
              nothing to act on — this is the one place the app tells them who to reach. */}
          <a
            href={`mailto:${TRIAL_SALES_EMAIL}?subject=FMMS%20360%20trial%20expired`}
            className="block break-all text-xs font-medium text-red-800 underline underline-offset-2 hover:text-red-900 dark:text-red-200 dark:hover:text-red-100"
          >
            {TRIAL_SALES_EMAIL}
          </a>
        </div>
      </div>
    )
  }

  // Show remaining time
  return (
    <div className="p-3 bg-gradient-to-r from-orange-50 to-red-50 dark:from-orange-950/50 dark:to-red-950/50 border border-orange-200 dark:border-orange-700 rounded-lg">
      <div className="flex items-center gap-2 mb-2">
        <Clock className="h-4 w-4 text-orange-600 dark:text-orange-400" />
        <span className="text-sm font-medium text-orange-900 dark:text-orange-100">Trial Status</span>
      </div>
      <div className="space-y-1">
        <div className="text-xs text-orange-700 dark:text-orange-300">
          <strong>{timeLeft.days} days, {timeLeft.hours} hours</strong> remaining
        </div>
      </div>
    </div>
  )
}

