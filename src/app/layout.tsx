import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MeetGraph: see who you should meet at this event",
  description:
    "Add your name and interests, and watch the room's network graph grow live. MeetGraph shows who shares your interests and who you've already met.",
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
