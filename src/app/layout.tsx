import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains",
  display: "swap",
});

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL || "https://claude-code-nfc.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: "Claude Code NFC Control | NFC Routine Compiler & NDEF Studio",
  description:
    "Compile $1 NTAG213, NTAG215, and NTAG216 NFC tags into verified NDEF URI hex frames, macOS/Linux automation scripts, local webhook bridges, and Claude Code setup prompts.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Claude Code NFC Control",
    description:
      "Compile $1 NFC tags into signed NDEF binary payloads, executable desktop automation scripts, and Claude Code workflows.",
    url: "/",
    siteName: "Claude Code NFC Control",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Claude Code NFC Control",
    description:
      "Compile $1 NFC tags into signed NDEF binary payloads and executable desktop productivity scripts.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F7F8FA",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-canvas text-ink font-sans antialiased selection:bg-accent-soft selection:text-ink">
        {children}
      </body>
    </html>
  );
}
