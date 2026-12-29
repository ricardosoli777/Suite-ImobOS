import { UsageGuide } from "@/components/ui/usage-guide";
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import type { Metadata } from "next";
import { Providers } from "./providers";
import "./globals.css";
import { themeBootstrap } from "@/lib/theme";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-imobos-display",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-imobos-ui",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-imobos-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "imobOS · Automação",
  description: "Automação de DM e fluxos do Instagram",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      translate="no"
      data-imobos-adapter="dmflow"
      data-imobos-theme="dark"
      className={`dark ${spaceGrotesk.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head><meta name="google" content="notranslate" /><script dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head>
      <body className="font-sans">
        <Providers>{children}<UsageGuide /></Providers>
      </body>
    </html>
  );
}
