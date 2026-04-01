import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/themes";

import { isClerkEnabledServer } from "@/lib/auth-mode";
import "./globals.css";

export const metadata: Metadata = {
  title: "NextFlow Studio",
  description: "Visual AI workflow builder inspired by Krea.ai",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const clerkEnabled = isClerkEnabledServer();

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        {clerkEnabled ? (
          <ClerkProvider appearance={{ baseTheme: dark }}>{children}</ClerkProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
