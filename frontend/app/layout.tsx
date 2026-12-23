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

function resolveMetadataBase(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw) {
    try {
      return new URL(raw);
    } catch {
      // Fall back to local development origin if env var is malformed
    }
  }
  return new URL("http://localhost:3000");
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: "SCOT Campus UMS",
    template: "%s — SCOT Campus UMS",
  },
  description: "UMS for SCOT Campus staff, HR, assets and IT support.",
  // favicon.ico + apple-icon.png in /app are picked up by the App Router file convention.
  // Explicit icons avoid stale /icon.svg references after cache clears.
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "SCOT Campus UMS",
    description: "UMS for SCOT Campus staff, HR, assets and IT support.",
    images: [
      {
        url: "/opengraph-image.jpg",
        width: 1200,
        height: 630,
        alt: "SCOT Campus UMS",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SCOT Campus UMS",
    description: "UMS for SCOT Campus staff, HR, assets and IT support.",
    images: ["/opengraph-image.jpg"],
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
