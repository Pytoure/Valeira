import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VALEIRA — l'Œil",
  description: "Le radar social qui voit les tendances avant tout le monde, révèle ton aura de créateur et forge tes hooks.",
};
export const viewport: Viewport = { themeColor: "#03050b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="scanlines min-h-screen">
        <div className="bg-grid" />
        {children}
      </body>
    </html>
  );
}
