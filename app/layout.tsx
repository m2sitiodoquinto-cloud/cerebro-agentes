import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cérebro — Central de agentes",
  description: "Cadastre agentes de IA e distribua tarefas com Claude.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
