import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Disha Admin — Personal Safety Operations",
  description: "Authorized emergency monitoring and device administration.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
