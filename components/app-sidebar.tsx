"use client"

import { useNavigationStore } from "@/stores/navigation-store"
import { usePathname } from "next/navigation"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Bell, ChevronDown, LogOut } from "lucide-react"
import { SidebarHeader, SidebarContent, SidebarFooter } from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"
import { useNavigation } from "@/hooks/use-navigation"
import { getIcon } from "@/utils/icons"
import { memo, useEffect, useState } from "react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useAuthStore } from "@/stores/auth-store"
import { useNotifications } from "@/hooks/use-notifications"
import { useSapEnabled } from "@/hooks/use-sap-stock"
import { TrialStatusIndicator } from "@/components/trial-banner"
import { ModeToggle } from "@/components/mode-toggle"
import type { NavigationItem, NavigationState } from "@/types/navigation"
import Logo from '@/public/vonelogo.png'
import Image from "next/image"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "sonner"
import { formatDateTime } from "@/lib/date-utils"
import { useSettingsStore } from "@/stores/settings-store"
import { TRIAL_BYPASS_EMAIL, TRIAL_ENDED_MESSAGE, isPlatformAdmin, isPlatformAdminPath } from "@/lib/trial-shared"

// Helper function to truncate text
const truncateText = (text: string, maxLength: number) => {
  if (text.length <= maxLength) {
    return text
  }
  return text.substring(0, maxLength) + "..."
}


export const AppSidebar = memo(function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { navigate, isRouteLoading, loadingRoute, isLoading } = useNavigation()
  const { getFullNavigation } = useNavigationStore()
  const { user, logout } = useAuthStore()
  const { notifications, unreadCount, markAsRead, loadCriticalNotifications } = useNotifications()
  const { data: sapEnabled } = useSapEnabled()

  // Get navigation items
  const navigation = getFullNavigation()
  
  // Filter navigation based on user permissions
  // Feedback module is only visible to tyjdemo@tyjfood.com
  const FEEDBACK_ADMIN_EMAIL = 'tyjdemo@tyjfood.com'
  const filteredNavigation = navigation.filter((item: NavigationItem) => {
    // Show Feedback only to the designated admin
    if (item.name === 'Feedback' || item.href === '/feedback') {
      return user?.email === FEEDBACK_ADMIN_EMAIL
    }
    // Settings and Profile are platform-owner only. Hiding them is cosmetic — `middleware.ts`
    // refuses the routes themselves, so a typed URL does not get through either.
    if (isPlatformAdminPath(item.href)) {
      return isPlatformAdmin(user?.email)
    }
    // Hide SAP Parts entirely when the integration is switched off for this deployment, so a
    // stock FMMS install shows no trace of it. The flag is runtime, hence the query.
    if (item.href === '/sap-parts') {
      return sapEnabled === true
    }
    // Show all other items to everyone
    return true
  })

  /**
   * Once the trial has expired, every route except the Dashboard is closed.
   *
   * This is the COSMETIC half — it greys the sidebar so the app looks locked rather than broken.
   * The enforcement is `middleware.ts`, which redirects on the server and cannot be edited away in
   * dev tools; this cannot be trusted for anything and is not relied on.
   */
  const { trialEndDate } = useSettingsStore()
  const trialLocked =
    user?.email?.toLowerCase() !== TRIAL_BYPASS_EMAIL &&
    !!trialEndDate &&
    Date.now() > new Date(trialEndDate).getTime()

  const isLockedRoute = (href: string) => trialLocked && href !== "/"

  const handleNavigation = (href: string) => {
    // Guarded here as well as on each button, so collapsible sub-items and any future call site
    // are covered by one rule rather than needing their own.
    if (isLockedRoute(href)) {
      toast.error(TRIAL_ENDED_MESSAGE)
      return
    }
    // Navigate to the page
    navigate(href)
  }

  // Load notifications on component mount if user is authenticated
  useEffect(() => {
    if (user) {
      loadCriticalNotifications()
      
      // Set up periodic refresh of notifications (every 5 minutes)
      const interval = setInterval(() => {
        loadCriticalNotifications()
      }, 5 * 60 * 1000)
      
      return () => clearInterval(interval)
    }
  }, [user, loadCriticalNotifications])

  const handleLogout = () => {
    logout()
    router.push("/login")
  }

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case "admin":
        return "destructive"
      case "manager":
        return "default"
      case "technician":
        return "secondary"
      default:
        return "outline"
    }
  }

  const handleNotificationClick = (notification: any) => {
    if (!notification.read) {
      markAsRead(notification.id)
    }
    if (notification.actionUrl) {
      router.push(notification.actionUrl)
    }
  }

  const handleViewAllNotifications = () => {
    router.push("/notifications")
  }

  return (
    <TooltipProvider delayDuration={100}>
      <div 
        className={cn(
          "flex flex-col relative z-10 m-2 mr-1 h-[calc(100%-1rem)] max-h-[calc(100%-1rem)] rounded-2xl",
          "backdrop-blur-[20px] saturate-[180%] shadow-[0_8px_32px_0_rgba(31,38,135,0.15)]",
          "sidebar-gradient-bg border border-border/50 dark:border-slate-800/60",
          "dark:shadow-[0_8px_32px_0_rgba(0,0,0,0.3)]"
        )}
      >
      {/* Header */}
      <SidebarHeader className="p-4 border-b border-border/30 dark:border-white/10 bg-transparent">
        <div className="flex flex-col space-y-2">
          <div className="flex items-center justify-between">
            <Image src={Logo} alt="FMMS 360" width={30} height={36} />
            <h2 className="text-1.5xl font-bold tracking-tight bg-gradient-to-r from-teal-600 to-cyan-700 bg-clip-text text-transparent">
              FMMS 360
            </h2>
            <Badge
              variant="outline"
              className="animate-pulse bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100 border-emerald-300"
            >
              V1.0.4
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground dark:text-slate-300">Maintenance Management</p>
        </div>
      </SidebarHeader>

      {/* Navigation */}
      <SidebarContent className="flex-1 p-2 overflow-y-auto glass-scrollbar bg-transparent">
          <div className="space-y-1">
            <div className="px-2 py-1">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Navigation</h3>
            </div>
            {filteredNavigation.map((item: NavigationItem) => {
              const IconComponent = getIcon(item.iconName)
              const isParentActive = item.subItems ? pathname.startsWith(item.href) : pathname === item.href
              const isParentLoading = item.subItems
                ? item.subItems.some((sub: NavigationItem) => isRouteLoading(sub.href))
                : isRouteLoading(item.href)

              if (item.subItems) {
                return (
                  <Collapsible key={item.name} defaultOpen={pathname.startsWith(item.href)}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <CollapsibleTrigger asChild>
                          <Button
                            variant={isParentActive ? "secondary" : "ghost"}
                            className={cn(
                              "w-full justify-between h-10 transition-all duration-200 group relative overflow-hidden rounded-lg",
                              isParentActive && "bg-card text-cyan-700 dark:text-cyan-400 border border-white/50 shadow-sm",
                              !isParentActive && !isLockedRoute(item.href) && "hover:bg-card/30 hover:text-cyan-700 dark:hover:text-cyan-400 hover:translate-x-1",
                              isParentLoading && "opacity-70",
                              isLockedRoute(item.href) && "opacity-40",
                            )}
                            // Parent items with sub-items render through this separate branch, so
                            // they need the lock applied here too — Assets stayed clickable when
                            // only the leaf branch was guarded. Expanding a group whose every child
                            // redirects is a dead end, so the group itself is closed.
                            disabled={isParentLoading || isLockedRoute(item.href)}
                            aria-disabled={isLockedRoute(item.href) || undefined}
                            title={isLockedRoute(item.href) ? TRIAL_ENDED_MESSAGE : undefined}
                          >
                            <div className="flex items-center space-x-3 relative z-10">
                              {isParentLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <IconComponent
                                  className={cn(
                                    "h-4 w-4 transition-all duration-200",
                                    isParentActive
                                      ? "text-cyan-700 dark:text-cyan-400"
                                      : "text-muted-foreground dark:text-slate-400 group-hover:text-cyan-700 dark:group-hover:text-cyan-400",
                                    "group-hover:scale-110",
                                  )}
                                />
                              )}
                              <span
                                className={cn(
                                  "font-medium transition-colors duration-200",
                                  isParentActive ? "text-cyan-700 dark:text-cyan-400" : "text-foreground dark:text-slate-300",
                                )}
                              >
                                {item.name}
                              </span>
                            </div>
                            <ChevronDown className="h-4 w-4 text-muted-foreground dark:text-slate-400 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                            {isParentActive && !pathname.startsWith(item.href + "/") && (
                              <div className="absolute left-0 top-0 bottom-0 w-1 bg-cyan-600 dark:bg-cyan-500 rounded-r-full" />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                          </Button>
                        </CollapsibleTrigger>
                      </TooltipTrigger>
                      {item.name.length > 10 && (
                        <TooltipContent side="right" align="center">
                          <p>{item.name}</p>
                        </TooltipContent>
                      )}
                    </Tooltip>
                    <CollapsibleContent className="pl-4 pt-1 space-y-1">
                      {item.subItems.map((subItem: NavigationItem) => {
                        const isSubActive = pathname === subItem.href
                        const isSubLoading = isRouteLoading(subItem.href)
                        const SubIconComponent = getIcon(subItem.iconName)
                        const truncatedName = item.name === "Assets" ? truncateText(subItem.name, 10) : subItem.name

                        return (
                          <Tooltip key={subItem.name}>
                            <TooltipTrigger asChild>
                              <Button
                                variant={isSubActive ? "secondary" : "ghost"}
                                className={cn(
                                  "w-full justify-start h-9 transition-all duration-200 group relative overflow-hidden text-sm rounded-lg",
                                  isSubActive && "bg-card text-cyan-700 dark:text-cyan-400 font-semibold border border-white/50 shadow-sm",
                                  !isSubActive && "hover:bg-card/30 hover:text-cyan-700 dark:hover:text-cyan-400 hover:translate-x-1",
                                  isSubLoading && "opacity-70",
                                )}
                                onClick={() => handleNavigation(subItem.href)}
                                disabled={isSubLoading}
                              >
                                <div className="flex items-center space-x-2 relative z-10">
                                  {isSubLoading ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <SubIconComponent
                                      className={cn(
                                        "h-3.5 w-3.5 transition-all duration-200",
                                        isSubActive
                                          ? "text-cyan-700 dark:text-cyan-400"
                                          : "text-muted-foreground dark:text-slate-400 group-hover:text-cyan-700 dark:group-hover:text-cyan-400",
                                      )}
                                    />
                                  )}
                                  <span
                                    className={cn(
                                      "transition-colors duration-200",
                                      isSubActive ? "text-cyan-700 dark:text-cyan-400" : "text-foreground dark:text-slate-300",
                                    )}
                                  >
                                    {truncatedName}
                                  </span>
                                </div>
                                {isSubActive && (
                                  <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-cyan-600 dark:bg-cyan-500 rounded-r-full" />
                                )}
                                <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                              </Button>
                            </TooltipTrigger>
                            {subItem.name.length > 10 && item.name === "Assets" && (
                              <TooltipContent side="right" align="center">
                                <p>{subItem.name}</p>
                              </TooltipContent>
                            )}
                          </Tooltip>
                        )
                      })}
                    </CollapsibleContent>
                  </Collapsible>
                )
              }

              // Original rendering for non-parent items
              const isActive = pathname === item.href
              const isLoadingItem = isRouteLoading(item.href)
              const locked = isLockedRoute(item.href)
              return (
                <Tooltip key={item.name}>
                  <TooltipTrigger asChild>
                    <Button
                      variant={isActive ? "secondary" : "ghost"}
                      className={cn(
                        "w-full justify-start h-10 transition-all duration-200 group relative overflow-hidden rounded-lg",
                        isActive && "bg-card text-cyan-700 dark:text-cyan-400 border border-white/50 shadow-sm",
                        // A locked item must not keep its hover affordance — a lift-and-highlight on
                        // something that cannot be opened is the same lie as a pointer with no handler.
                        !isActive && !locked && "hover:bg-card/30 hover:text-cyan-700 dark:hover:text-cyan-400 hover:translate-x-1",
                        isLoadingItem && "opacity-70",
                        locked && "opacity-40",
                      )}
                      onClick={() => handleNavigation(item.href)}
                      // The native attribute, not a class: it removes the click, removes the pointer
                      // and is announced by screen readers, all without a hand-rolled equivalent.
                      disabled={isLoadingItem || locked}
                      aria-disabled={locked || undefined}
                      title={locked ? TRIAL_ENDED_MESSAGE : undefined}
                    >
                      <div className="flex items-center space-x-3 relative z-10">
                        {isLoadingItem ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <IconComponent
                            className={cn(
                              "h-4 w-4 transition-all duration-200",
                              isActive ? "text-cyan-700 dark:text-cyan-400" : "text-muted-foreground dark:text-slate-400 group-hover:text-cyan-700 dark:group-hover:text-cyan-400",
                              "group-hover:scale-110",
                            )}
                          />
                        )}
                        <span
                          className={cn(
                            "font-medium transition-colors duration-200",
                            isActive ? "text-cyan-700 dark:text-cyan-400" : "text-foreground dark:text-slate-300",
                          )}
                        >
                          {item.name}
                        </span>
                      </div>
                      {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-cyan-600 dark:bg-cyan-500 rounded-r-full" />}
                      <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                    </Button>
                  </TooltipTrigger>
                </Tooltip>
              )
            })}
          </div>
        </SidebarContent>

        <div className="px-4 py-3 border-t border-white/30 bg-transparent">
          <TrialStatusIndicator />
        </div>

        {/* Footer */}
        <SidebarFooter className="p-4 border-t border-white/30 bg-transparent">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative h-8 w-8 rounded-full hover:bg-primary/10 p-0">
                    <Avatar className="h-8 w-8 ring-2 ring-primary/20 transition-transform hover:scale-110">
                      <AvatarImage src={user?.avatar || "/placeholder.svg"} alt={user?.name} />
                      <AvatarFallback className="bg-primary/10 text-primary">
                        {user?.name
                          ?.split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end" forceMount>
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <div className="flex items-center space-x-2">
                        <p className="text-sm font-medium leading-none">{user?.name}</p>
                        <Badge variant={getRoleBadgeVariant(user?.role || "")} className="text-xs">
                          {user?.role}
                        </Badge>
                      </div>
                      <p className="text-xs leading-none text-muted-foreground">{user?.email} {user?.department}</p>
                      <p className="text-xs leading-none text-muted-foreground"></p>
                    </div>
                  </DropdownMenuLabel>
                  {/* Platform-owner only, same rule as the sidebar entry and enforced by middleware.
                      Offering a link that redirects straight back is worse than not offering it. */}
                  {isPlatformAdmin(user?.email) && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <Link href="/profile">Profile</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/settings">Settings</Link>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout} className="text-red-600 cursor-pointer">
                    <LogOut className="mr-2 h-4 w-4" />
                    Log out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <div>
                <p className="text-sm font-medium">{user?.name || "User"}</p>
                <p className="text-xs text-muted-foreground capitalize">{user?.role || "Guest"}</p>
              </div>
            </div>
            <div className="flex items-center space-x-1">
              {/*
                Mounted 1 Aug 2026. `ModeToggle` had existed and been imported by nothing since the
                dark-mode work stalled: STATE.md §3 said re-mounting it needed ~188 files converted
                first, or users would get dark text on dark cards. Measured before mounting — with
                `.dark` applied across six of the worst pages, 4 of 323 text nodes fell below 3:1,
                not the predicted wipeout, because globals.css:1030-1140 already remaps the light
                palette. The 48 on-screen files have since been converted to tokens as well.
              */}
              <ModeToggle />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative h-8 w-8 hover:bg-primary/10">
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <Badge className="absolute -top-1 -right-1 h-4 w-4 p-0 flex items-center justify-center bg-primary text-primary-foreground text-xs animate-pulse">
                        {unreadCount}
                      </Badge>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-80" align="end">
                  <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <div className="max-h-[300px] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-muted-foreground">
                        <p className="text-sm">No notifications</p>
                      </div>
                    ) : (
                      notifications.slice(0, 5).map((notification, index) => (
                        <DropdownMenuItem 
                          key={`${notification.id}-${index}`} 
                          className="cursor-pointer p-3 focus:bg-accent"
                          onClick={() => handleNotificationClick(notification)}
                        >
                          <div className="flex flex-col space-y-1 w-full">
                            <div className="flex items-center justify-between">
                              <p className={cn(
                                "text-sm font-medium",
                                !notification.read && "font-semibold text-primary"
                              )}>
                                {notification.title}
                              </p>
                              {!notification.read && (
                                <div className="w-2 h-2 bg-primary rounded-full shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {notification.message}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatDateTime(notification.timestamp)}
                            </p>
                          </div>
                        </DropdownMenuItem>
                      ))
                    )}
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    className="cursor-pointer justify-center text-primary"
                    onClick={handleViewAllNotifications}
                  >
                    View all notifications
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {/* The theme toggle is unmounted on purpose: the app is not dark-ready (only 23 of 211
                  files carry a dark: variant, and ~157 hardcoded dark-grey text classes would become
                  unreadable on a dark card). Re-mount it only after that sweep lands. */}
            </div>
          </div>
        </SidebarFooter>
      </div>
    </TooltipProvider>
  )
})
