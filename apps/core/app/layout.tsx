import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SuiteShell } from "@/components/SuiteShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "imobOS — Painel da suíte",
  description:
    "Dashboard raiz do imobOS com navegação oficial para Conteúdo, Anúncios, Automação, CRM e Prospecção.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" data-imobos-adapter="core" data-imobos-theme="light" suppressHydrationWarning>
      <body>
        <SuiteShell>{children}</SuiteShell>
      </body>
    </html>
  );
}
