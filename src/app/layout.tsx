import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

// Display: Fraunces — editorial serif for a scholarly-publishing product.
// Body: Plus Jakarta Sans — Indonesian-designed sans (Tokotype) for UI text.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PAMONGSCOPE — Pamong Scientific Journal Discovery Platform",
    template: "%s · PAMONGSCOPE",
  },
  description:
    "Platform pencarian, analisis, dan rekomendasi jurnal ilmiah berbasis AI untuk dosen dan praja, bersumber dari SK Akreditasi Jurnal yang diverifikasi operator.",
  applicationName: "PAMONGSCOPE",
};

export const viewport: Viewport = {
  themeColor: "#102C46",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${fraunces.variable} ${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full bg-paper text-ink">
        <a href="#konten" className="skip-link">
          Lewati ke konten utama
        </a>
        {children}
        <Toaster position="top-right" richColors closeButton toastOptions={{ duration: 5000 }} />
      </body>
    </html>
  );
}
