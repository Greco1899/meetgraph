import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { THEME_SCRIPT } from "@/lib/theme-script";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MeetGraph · A live networking graph for your event",
  description:
    "Attendees scan a QR code, answer a few questions, and see who in the room they have in common with. Free, no sign-up.",
};

// Dracula PRO dark or Alucard light, following the device until the visitor picks one. Declaring both
// stops browser auto-dark modes from repainting the page (and the QR code).
export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#22212C" },
    { media: "(prefers-color-scheme: light)", color: "#F5F5F5" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="h-full">{children}</body>
    </html>
  );
}
