import type React from "react"
import type { Metadata } from "next"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { ClientLayout } from "@/components/client-layout"

import { AuthGuard } from "@/components/auth-guard"
import { QueryProvider } from "@/components/query-provider"
import { Toaster } from "sonner"


export const metadata: Metadata = {
  title: "FMMS Dashboard 360",
  description: "Computerized Maintenance Management System",
  icons: {
    icon: [
      {
        url: "/vonelogo.png",
        sizes: "32x32",
        type: "image/png",
      },
      {
        url: "/vonelogo.png",
        sizes: "16x16",
        type: "image/png",
      },
    ],
    apple: {
      url: "/vonelogo.png",
      sizes: "180x180",
      type: "image/png",
    },
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Demo Trial Expiration Logic
  // Set to true to immediately execute the killswitch and lock the demo
  const isTrialEnded = true; 

  // if (isTrialEnded) {
  //   return (
  //     <html lang="en" suppressHydrationWarning>
  //       <body className="font-sans flex items-center justify-center min-h-screen bg-background">
  //         <div className="max-w-lg p-10 bg-card text-card-foreground rounded-2xl shadow-xl text-center border border-border mt-8 sm:mt-0">
  //           <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
  //             <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
  //               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
  //             </svg>
  //           </div>
  //           <h1 className="text-3xl font-bold mb-4 tracking-tight text-foreground">Demo Trial Ended</h1>
  //           <p className="text-muted-foreground mb-6 leading-relaxed">
  //             Thank you for exploring our Factory Maintenance Management System (FMMS). Your demo version trial period has successfully concluded.
  //           </p>
  //           <div className="bg-primary/10 border border-primary/20 rounded-lg p-4 mb-8 text-sm text-primary">
  //             To regain access, upgrade your instance, or discuss custom implementations tailored to your factory, please reach out to our team.
  //           </div>
  //           <a 
  //             href="mailto:sales@voneautomation.com" 
  //             className="inline-flex items-center justify-center px-8 py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:opacity-90 transition shadow-sm w-full sm:w-auto"
  //           >
  //             <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
  //               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  //             </svg>
  //             Contact Sales
  //           </a>
  //         </div>
  //       </body>
  //     </html>
  //   )
  // }

  return (
    <html lang="en" suppressHydrationWarning>
      <body className="dashboard-gradient-bg font-sans" suppressHydrationWarning>
        <ThemeProvider 
          attribute="class" 
          defaultTheme="light" 
          enableSystem={false} 
          disableTransitionOnChange
          storageKey="cmms-theme"
        >
          <QueryProvider>
            <AuthGuard>
              <ClientLayout>{children}</ClientLayout>
            </AuthGuard>
          </QueryProvider>
          <Toaster position="top-right" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  )
}
