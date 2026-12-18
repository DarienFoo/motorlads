import type { Metadata, Viewport } from "next";
import { Archivo, Chakra_Petch, Inter } from "next/font/google";
import { ServiceWorker } from "@/components/ServiceWorker";
import { t } from "@/lib/i18n";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});
const chakra = Chakra_Petch({
  variable: "--font-chakra",
  subsets: ["latin"],
  weight: "700",
  style: "italic",
});

export const metadata: Metadata = {
  title: t.appName,
  description: t.tagline.line1 + " " + t.tagline.line2,
  applicationName: t.appName,
  appleWebApp: { capable: true, title: t.appName, statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#ff6b1a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Runs before first paint so the saved look (orange or dark) never flashes.
const themeScript = `try{var m=localStorage.getItem("ml-theme");if(m==="dark"){document.documentElement.dataset.theme="dark";var c=document.querySelector('meta[name="theme-color"]');if(c)c.setAttribute("content","#121417")}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${archivo.variable} ${chakra.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
