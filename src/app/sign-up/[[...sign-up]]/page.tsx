import { SignUp } from "@clerk/nextjs";
import { dark } from "@clerk/themes";

import { isClerkEnabledServer } from "@/lib/auth-mode";

export default function SignUpPage() {
  if (!isClerkEnabledServer()) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0A0A0A] px-4 text-center text-sm text-[#B6B6B6]">
        Clerk is running in local fallback mode. Open the canvas at `/`.
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0A0A0A] px-4">
      <SignUp appearance={{ baseTheme: dark }} path="/sign-up" routing="path" />
    </main>
  );
}
