import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { SuiteShell } from "@/components/SuiteShell";
import "./globals.css";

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
  title: "imobOS — Command Center da Suíte",
  description:
    "Dashboard raiz do imobOS com navegação oficial para Conteúdo, Anúncios, Automação, CRM e Prospecção.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('imobos_theme');if(t==='light'||t==='dark'||t==='system'){document.documentElement.setAttribute('data-imobos-theme',t);var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}else{document.documentElement.setAttribute('data-imobos-theme','dark');document.documentElement.classList.add('dark');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      data-imobos-adapter="core"
      data-imobos-theme="dark"
      className={`dark ${spaceGrotesk.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <SuiteShell>{children}</SuiteShell>
      </body>
    </html>
  );
}
