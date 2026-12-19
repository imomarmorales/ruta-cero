import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ruta cero. | Cada entrega cuenta. Cada pago cuadra.",
  description:
    "Cobro CoDi al entregar y conciliación diaria para purificadoras y negocios de reparto propio.",
  icons: {
    icon: "/ruta-cero-logo.png",
    apple: "/ruta-cero-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-MX">
      <body className="min-h-screen bg-niebla text-tinta antialiased">{children}</body>
    </html>
  );
}
