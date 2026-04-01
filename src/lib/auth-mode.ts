const looksPlaceholder = (value?: string) => {
  if (!value) {
    return true;
  }

  const normalized = value.trim().toLowerCase();
  return (
    normalized.length === 0 ||
    normalized.includes("xxx") ||
    normalized.endsWith("_xxx")
  );
};

export const LOCAL_DEV_USER_ID = "local-dev-user";

export function isClerkEnabledClient() {
  return !looksPlaceholder(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
}

export function isClerkEnabledServer() {
  return (
    !looksPlaceholder(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) &&
    !looksPlaceholder(process.env.CLERK_SECRET_KEY)
  );
}
