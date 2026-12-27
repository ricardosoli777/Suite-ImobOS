import { UsageGuide } from "@/components/ui/usage-guide";
import { Inter } from "next/font/google";
import type { Metadata } from "next";
import { Providers } from "./providers";
import "./globals.css";
import { themeBootstrap } from "@/lib/theme";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "DMFlow",
  description: "Automação de DM do Instagram",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" translate="no" data-imobos-adapter="dmflow" className={inter.variable} suppressHydrationWarning>
      <head><meta name="google" content="notranslate" /><script dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head>
      <body className="font-sans">
        <Providers>{children}<UsageGuide /></Providers>
      </body>
    </html>
  );
}
