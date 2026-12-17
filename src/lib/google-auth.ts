import type { User } from "@supabase/supabase-js";

export function isGoogleAuthenticatedUser(user: User): boolean {
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  const provider = appMeta.provider;
  const providers = Array.isArray(appMeta.providers) ? appMeta.providers : [];
  const hasGoogleIdentity = Array.isArray(user.identities)
    ? user.identities.some((identity) => identity.provider === "google")
    : false;

  return (
    provider === "google" ||
    providers.includes("google") ||
    hasGoogleIdentity
  );
}
