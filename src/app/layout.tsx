import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "JARVIS | Intelligent Multilingual Digital Concierge",
  description:
    "Intelligence with elegance. Assistance without boundaries. Multilingual voice concierge powered by Next.js, Sarvam AI, and Supabase.",
};

export const viewport: Viewport = {
  themeColor: "#050810",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} dark`}
    >
      <head>
        <meta name="color-scheme" content="dark" />
      </head>
      <body className="font-sans antialiased selection:bg-sky-500/30 selection:text-sky-100">
        <a
          href="#jarvis-main"
          className="visually-hidden fixed top-3 left-3 z-50 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
