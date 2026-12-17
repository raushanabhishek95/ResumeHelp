import "server-only";

export interface SupabaseErrorLike {
  code?: string;
  message?: string;
}

export function isReferralFeatureEnabled(): boolean {
  return process.env.NEXT_PUBLIC_REFERRAL_ENABLED === "true";
}

export function isMissingReferralSchemaError(
  error: SupabaseErrorLike | null | undefined
): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "42883" ||
    error.code === "PGRST202" ||
    error.code === "PGRST204" ||
    error.code === "PGRST205" ||
    /relation .* does not exist|column .* does not exist|function .* does not exist|could not find the (table|column|function)/i.test(
      error.message ?? ""
    )
  );
}

export function formatMaskedCustomerName(fullName: string | null | undefined): string {
  const parts = String(fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "Customer";
  if (parts.length === 1) return parts[0].slice(0, 12);
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() ?? "";
  return lastInitial ? `${parts[0]} ${lastInitial}.` : parts[0];
}
