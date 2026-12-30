import type { Metadata } from "next";
import { Instrument_Serif, Inter_Tight } from "next/font/google";
import { MotionConfig } from "@/components/motion";
import { DevSwitcher } from "@/components/dev-switcher";
import { Toaster } from "@/components/toaster";
import { VercelInsights } from "@/components/vercel-insights";
import "./globals.css";

const sans = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: "italic", variable: "--font-instrument" });

export const metadata: Metadata = {
  title: "Project Hub",
  description: "Final-year project management",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full antialiased ${sans.variable} ${serif.variable}`}>
      <body className="min-h-full flex flex-col">
        <MotionConfig reducedMotion="user">
          {children}
          <Toaster />
        </MotionConfig>
        <VercelInsights />
        {(process.env.NODE_ENV === "development" || process.env.ACCOUNT_SWITCHER === "on") && <DevSwitcher />}
      </body>
    </html>
  );
}
