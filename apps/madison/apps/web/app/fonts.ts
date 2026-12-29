import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-imobos-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-imobos-ui',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-imobos-mono',
  display: 'swap',
});

// imobOS Design System v0.2: Plus Jakarta Sans for UI, JetBrains Mono for numbers/code, Space Grotesk for headings.
export const FONT_CLASS_NAME = `${plusJakartaSans.variable} ${jetbrainsMono.variable} ${spaceGrotesk.variable}`;
