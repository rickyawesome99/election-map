import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import AppShell from "@/components/AppShell";
import SiteFooter from "@/components/SiteFooter";
import { SITE_URL } from "@/lib/siteUrl";

// Self-hosted copies of the Google Fonts files (app/fonts/README.md): a build that downloads
// them from Google fails whenever that fetch does.
const ibmPlexSans = localFont({
  variable: "--font-ibm-plex-sans",
  src: "./fonts/IBMPlexSans-Variable.woff2",
  weight: "100 700",
});

const ibmPlexMono = localFont({
  variable: "--font-ibm-plex-mono",
  src: [
    { path: "./fonts/IBMPlexMono-400.woff2", weight: "400" },
    { path: "./fonts/IBMPlexMono-500.woff2", weight: "500" },
    { path: "./fonts/IBMPlexMono-600.woff2", weight: "600" },
  ],
});

// The site is named for what it holds (the results archive), not for one cycle's forecast (user,
// 2026-11-30). Every page's own title is a bare name: the template adds the site name after it.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "CT Strategies — U.S. Election Results, State to Precinct", template: "%s — CT Strategies" },
  description: "U.S. election results from state down to precinct: president, Senate, governor, House and every state legislature since 2016, a partisan lean for every place, and the graded 2026 forecast.",
  // Share preview: app/opengraph-image.png on every page (scripts/buildSiteShareCard.tsx).
  openGraph: { siteName: "CT Strategies", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#f9f8f5",
  viewportFit: "cover",
};

const restoreThemeScript = `(function(){try{var festive=localStorage.getItem('festive')==='true';var dark=festive||localStorage.getItem('darkMode')==='true';var themeColor=festive?'#0c2117':dark?'#0d1117':'#f9f8f5';var colorScheme=dark?'dark':'light';var root=document.documentElement;root.classList.toggle('dark',dark);root.classList.toggle('festive',festive);root.dataset.theme=colorScheme;root.style.setProperty('--browser-chrome-bg',themeColor);root.style.backgroundColor=themeColor;root.style.colorScheme=colorScheme;function syncMeta(name,content,removeMedia){var metas=Array.prototype.slice.call(document.querySelectorAll('meta[name="'+name+'"]'));if(!metas.length){var made=document.createElement('meta');made.name=name;document.head.appendChild(made);metas.push(made)}metas.forEach(function(meta){meta.content=content;if(removeMedia)meta.removeAttribute('media')})}syncMeta('theme-color',themeColor,true);syncMeta('color-scheme',colorScheme,false);syncMeta('apple-mobile-web-app-status-bar-style',dark?'black':'default',false)}catch(e){}})()`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Runs in head so iOS Safari sees the active status-bar color before paint. */}
        <script dangerouslySetInnerHTML={{ __html: restoreThemeScript }} />
      </head>
      <body className={`${ibmPlexSans.variable} ${ibmPlexMono.variable} antialiased`}>
        <AppShell />
        {children}
        <SiteFooter />
        <Analytics />
      </body>
    </html>
  );
}
