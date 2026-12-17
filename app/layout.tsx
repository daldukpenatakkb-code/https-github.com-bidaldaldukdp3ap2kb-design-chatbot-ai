import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Sahabat PPA — Asisten Cerdas Perlindungan Perempuan & Anak",
  description:
    "Saluran Aduan dan Bantuan Perlindungan Perempuan dan Anak (Sahabat PPA) berbasis RAG Next.js & Google Gemini.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className={`${jakarta.className} antialiased text-slate-800`}>
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {children}
          </main>
          <footer className="border-t border-pink-100 bg-white/80 backdrop-blur-sm py-4 px-4 text-center text-xs text-slate-500">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
              <span>
                Sahabat PPA — Saluran Aduan dan Bantuan Perlindungan Perempuan dan Anak
              </span>
              <span>
                Layanan Darurat SAPA 129 • Berbasis Dokumen Resmi (Tanpa Database Eksternal)
              </span>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
