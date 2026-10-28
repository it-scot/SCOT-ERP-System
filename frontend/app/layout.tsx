import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AppShell } from "@/components/erp/AppShell";
import { DashboardSwitcher } from "@/components/erp/DashboardSwitcher";
import { AppProviders } from "@/components/providers/app-providers";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "SCOT Campus ERP",
    template: "%s — SCOT Campus ERP",
  },
  description: "Enterprise ERP for SCOT Campus staff, HR, assets and IT support.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("scot-theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}
try{var a="data-cursor-ref";var s=function(r){if(r&&r.removeAttribute)r.removeAttribute(a);if(r&&r.querySelectorAll)r.querySelectorAll("["+a+"]").forEach(function(e){e.removeAttribute(a)})};s(document.documentElement);var o=new MutationObserver(function(ms){ms.forEach(function(m){if(m.attributeName===a&&m.target.removeAttribute)m.target.removeAttribute(a);m.addedNodes.forEach(function(n){if(n.nodeType===1)s(n)})})});o.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:[a]});addEventListener("load",function(){setTimeout(function(){o.disconnect()},1500)})}catch(e){}`,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght@6..144,300..800&family=Inter:wght@400;500;600&display=swap"
        />
      </head>
      <body className="min-h-full" suppressHydrationWarning>
        <AppProviders>
          <AppShell>{children}</AppShell>
          <DashboardSwitcher />
          <Toaster />
        </AppProviders>
      </body>
    </html>
  );
}
