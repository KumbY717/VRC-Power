import type { Metadata, Viewport } from "next";
import { Baloo_2, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const baloo = Baloo_2({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-baloo",
});
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: { default: "VRC · Events and places in Zimbabwe", template: "%s · VRC" },
  description: "Find events and places to go in Zimbabwe, see them on the map, save what you like and share with friends.",
  applicationName: "VRC",
  metadataBase: process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL) : undefined,
  openGraph: { title: "VRC · Events and places in Zimbabwe", description: "Find events and places to go in Zimbabwe.", type: "website", locale: "en_ZW" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#e4ebee",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

// Runs before the first paint, so a saved Joy/Deep/VRC/Glass, dark/light, contrast or text-size choice never flashes the
// default look first. It only reads this browser's saved settings (see lib/account.tsx). If you add a strict
// Content-Security-Policy later, this inline script needs a nonce or hash.
const PREPAINT = `(function(){try{var d=JSON.parse(localStorage.getItem("vrc-account-v1")||"null");if(!d)return;var e=document.documentElement;if(d.prefsVersion>=2){e.dataset.style=d.style==="joy"?"joy":d.style==="vrc"?"vrc":d.style==="glass"?"glass":"deep";e.dataset.theme=d.theme==="dark"?"dark":"light";}if(d.contrast)e.dataset.contrast="high";else if(e.dataset.style==="glass"){var t=+d.glassClear;t=t>=0&&t<=100?t:50;e.style.setProperty("--glass-card-a",Math.round(84-t*.64)+"%");e.style.setProperty("--glass-a",Math.round(78-t*.62)+"%");}if(d.borders)e.dataset.borders="on";if(d.textSize==="large")e.style.fontSize="18.5px";}catch(x){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="light"
      data-style="deep"
      suppressHydrationWarning
      className={`${baloo.variable} ${jakarta.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
