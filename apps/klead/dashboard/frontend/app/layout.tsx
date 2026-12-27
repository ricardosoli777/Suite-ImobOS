import type { Metadata, Viewport } from "next";
import AppShell from "@/components/AppShell";
import ErrorBoundary from "@/components/ErrorBoundary";
import "./globals.css";

export const metadata: Metadata = {
  title: "KLEAD",
  description: "Plataforma de qualificação automática de leads via WhatsApp",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "KLEAD",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0D1117",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      data-imobos-adapter="klead"
      data-imobos-theme="light"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col bg-[var(--wz-bg)] text-[var(--wz-text)]">
        <ErrorBoundary><AppShell>{children}</AppShell></ErrorBoundary>
      </body>
    </html>
  );
}
