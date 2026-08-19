"use client"

import type React from "react"
import { usePathname } from "next/navigation"
import { AppSidebar } from "@/components/app-sidebar"
import { LoginNotificationsPopup } from "@/components/login-notifications-popup"
import { AnimatedBackground } from "@/components/ui/animated-background"
import { useAuthStore } from "@/stores/auth-store"
import { ProtectedRoute } from "@/components/protected-route"
import { NoticeBoardHeader } from "@/components/layout/notice-board-header"
import { ContentOutlet } from "@/components/layout/content-outlet"
import {
  SidebarProvider,
  Sidebar,
  SidebarInset,
} from "@/components/ui/sidebar"

interface ClientLayoutProps {
  children: React.ReactNode
}

export function ClientLayout({ children }: ClientLayoutProps) {
  const pathname = usePathname()
  const { isAuthenticated } = useAuthStore()

  const isLoginPage = pathname === "/login"

  if (isLoginPage) {
    return (
      <>
        {children}
      </>
    )
  }

  return (
    <ProtectedRoute>
      <SidebarProvider defaultOpen={true}>
        <div className="h-screen flex w-full relative overflow-hidden">
          {/* Glass Morphism Sidebar */}
          <Sidebar variant="inset" className="border-none bg-transparent">
            <AppSidebar />
          </Sidebar>

          {/* Main Content with Separated Notice Board */}
          <SidebarInset className="flex-1 min-w-0 relative bg-transparent">
            <div className="flex flex-col h-screen bg-transparent overflow-hidden">
              {/* Notice Board Header - Separated */}
              <NoticeBoardHeader />
              
              {/* Main Content Outlet - Scrollable */}
              <div className="flex-1 px-1.5 overflow-hidden bg-transparent">
                <ContentOutlet>
                  {children}
                </ContentOutlet>
              </div>
            </div>
          </SidebarInset>
        </div>
        <LoginNotificationsPopup />
      </SidebarProvider>
    </ProtectedRoute>
  )
}
