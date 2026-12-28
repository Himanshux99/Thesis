import type { Metadata } from "next";
import { Public_Sans } from "next/font/google";
import { MotionConfig } from "@/components/motion";
import { DevSwitcher } from "@/components/dev-switcher";
import { Toaster } from "@/components/toaster";
import "./globals.css";

const font = Public_Sans({ subsets: ["latin"], variable: "--font-public-sans" });

export const metadata: Metadata = {
  title: "Project Hub",
  description: "Final-year project management",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full antialiased ${font.variable}`}>
      <body className="min-h-full flex flex-col">
        <MotionConfig reducedMotion="user">
          {children}
          <Toaster />
        </MotionConfig>
        {process.env.NODE_ENV === "development" && <DevSwitcher />}
      </body>
    </html>
  );
}
