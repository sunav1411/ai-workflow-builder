import { auth } from "@clerk/nextjs/server";

import { isClerkEnabledServer, LOCAL_DEV_USER_ID } from "@/lib/auth-mode";

export async function getRequestUserId() {
  if (!isClerkEnabledServer()) {
    return LOCAL_DEV_USER_ID;
  }

  const { userId } = await auth();
  return userId;
}
