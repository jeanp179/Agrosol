import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";

// Dos familias: Inter (display, cuerpo y cifras tabulares) y Geist Mono (hash, firmas, memo).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "AgroSOL", template: "%s · AgroSOL" },
  description:
    "Del campo a tu cocina, directamente. Compra a varios productores del Azuay en un solo pedido y paga en USDC.",
};

export const viewport: Viewport = {
  themeColor: "#143f26", // = --primary (oklch 0.33 0.065 155); viewport necesita hex
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
