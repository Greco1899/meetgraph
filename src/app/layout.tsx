import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MeetGraph · A live networking graph for your event",
  description:
    "Attendees scan a QR code, answer a few questions, and see who in the room they have in common with. Free, no sign-up.",
};

// The page is dark by design. Saying so stops browser auto-dark modes from repainting it (and the QR code).
export const viewport: Viewport = { colorScheme: "dark", themeColor: "#22212C" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="h-full">{children}</body>
    </html>
  );
}
