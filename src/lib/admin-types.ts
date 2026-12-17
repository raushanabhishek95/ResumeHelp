import { formatRupees, getAddonLabels, getPlanLabel } from "@/lib/pricing";

export type AdminSectionId =
  | "overview"
  | "orders"
  | "customers"
  | "resumes"
  | "free-checks"
  | "revenue"
  | "referrals"
  | "insights"
  | "settings";

export type DateRangePreset = "7d" | "30d" | "90d" | "all";

export type OrderMessageTemplate = "call" | "delivery" | "revision" | "payment";

export interface OrderRecord {
  id: string;
  created_at: string;
  full_name: string;
  email: string;
  whatsapp_number: string;
  college_university: string;
  degree_specialisation: string;
  graduation_year: number | string | null;
  career_status: string;
  target_job_role: string;
  additional_requirements: string | null;
  selected_plan: string;
  addons: unknown;
  total_amount: number;
  resume_file_path: string;
  resume_original_name: string;
  resume_mime_type: string;
  resume_size_bytes: number;
  information_consent: boolean;
  privacy_consent: boolean;
  payment_status: string;
  payment_reference: string | null;
  paid_at: string | null;
  order_status: string;
  admin_notes: string | null;
  referral_code?: string | null;
  original_subtotal_paise?: number | null;
  referral_discount_paise?: number | null;
  final_amount_paise?: number | null;
}

export interface AdminReferralProfileRow {
  user_id: string;
  email: string;
  referral_code: string;
  upi_id: string | null;
  is_active: boolean;
  created_at: string;
  successful_referrals: number;
  reversed_referrals: number;
  total_earned_paise: number;
  reversed_paise: number;
  available_balance_paise: number;
  reserved_balance_paise: number;
  paid_out_paise: number;
}

export interface AdminReferralCommissionRow {
  id: string;
  referrer_user_id: string;
  referrer_email: string;
  referrer_code: string;
  order_id: string;
  customer_name: string;
  customer_email: string;
  plan_label: string;
  addon_labels: string[];
  order_payment_status: string;
  commission_amount_paise: number;
  status: "available" | "reversed";
  created_at: string;
  reversed_at: string | null;
}

export interface AdminReferralPayoutRow {
  id: string;
  referrer_user_id: string;
  referrer_email: string;
  referrer_code: string;
  amount_paise: number;
  upi_id: string;
  status: "requested" | "paid" | "rejected";
  transaction_reference: string | null;
  admin_notes: string | null;
  created_at: string;
  processed_at: string | null;
}

export interface AdminReferralTransactionRow {
  id: string;
  user_id: string;
  referrer_email: string;
  referrer_code: string;
  transaction_type: string;
  amount_paise: number;
  reference_type: string;
  reference_id: string;
  description: string;
  created_at: string;
}

export interface AdminReferralsPayload {
  migrationPending: boolean;
  profiles: AdminReferralProfileRow[];
  commissions: AdminReferralCommissionRow[];
  payoutRequests: AdminReferralPayoutRow[];
  transactions: AdminReferralTransactionRow[];
  missingCommissionOrdersCount: number;
}

export interface FreeCheckRecord {
  id: string;
  created_at: string;
  full_name: string;
  email: string;
  whatsapp_number: string;
  target_job_role: string;
  additional_notes: string | null;
  resume_file_path: string;
  resume_original_name: string;
  resume_mime_type: string;
  resume_size_bytes: number;
  information_consent: boolean;
  privacy_consent: boolean;
  feedback_status: string;
  admin_notes: string | null;
  email_submission_count: number;
}

export interface GoogleAccountUsageRow {
  id: string;
  email: string;
  fullName: string | null;
  usedToday: number;
  remainingToday: number;
  limit: number;
  quotaDate: string;
  lastSignInAt: string | null;
  createdAt: string;
}

interface SystemHealthSnapshot {
  razorpayMode: "live" | "test" | "missing";
  razorpayServerConfigured: boolean;
  razorpayKeysMatch: boolean;
  geminiConfigured: boolean;
  supabaseConfigured: boolean;
  resumesBucketPrivate: boolean;
  adminAllowlistCount: number;
}

export interface AdminAnalyticsPayload {
  todayIst: string;
  dailyLimit: number;
  googleAccounts: GoogleAccountUsageRow[];
  storedPaths: string[];
  systemHealth: SystemHealthSnapshot;
}

export interface OrderDraft {
  order_status: string;
  payment_status: string;
  payment_reference: string;
  admin_notes: string;
}

export interface CheckDraft {
  feedback_status: string;
  admin_notes: string;
}

interface ParsedAiCheckMeta {
  score: number | null;
  rating: string | null;
  googleEmail: string | null;
}

export interface CustomerProfile {
  email: string;
  fullName: string;
  whatsappNumber: string;
  collegeUniversity: string | null;
  degreeSpecialisation: string | null;
  careerStatus: string | null;
  targetRoles: string[];
  orders: OrderRecord[];
  checks: FreeCheckRecord[];
  totalSpent: number;
  paidOrdersCount: number;
  pendingOrdersCount: number;
  freeChecksCount: number;
  isConverted: boolean;
  firstSeenAt: string;
  lastActivityAt: string;
  latestAiScore: number | null;
}

export interface ResumeVaultItem {
  id: string;
  source: "order" | "free-check";
  createdAt: string;
  customerName: string;
  customerEmail: string;
  targetRole: string;
  filePath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  processingStatus: string;
  paymentStatus?: string;
  ageDays: number;
  retentionDue: boolean;
  existsInStorage: boolean | null;
  adminNotes: string | null;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  kind: "paid_order" | "new_order" | "free_check" | "refunded_or_failed";
  title: string;
  subtitle: string;
  badgeText: string;
  badgeVariant: string;
  targetSection: "orders" | "free-checks";
  targetId: string;
}

export const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
  new: "New",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatCompactDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getShortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

export function getFileExtensionLabel(fileName: string): string {
  const parts = fileName.split(".");
  const ext = parts.length > 1 ? parts[parts.length - 1] : "FILE";
  return ext.toUpperCase();
}

export function getDaysSince(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24)));
}

export function getHoursSince(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60)));
}

export function isOrderSlaUrgent(order: OrderRecord): boolean {
  if (order.payment_status !== "paid") return false;
  if (order.order_status !== "new" && order.order_status !== "in_progress") {
    return false;
  }
  const refTime = order.paid_at ?? order.created_at;
  return getHoursSince(refTime) >= 48;
}

export function parseAiCheckNotes(notes: string | null | undefined): ParsedAiCheckMeta {
  if (!notes) {
    return { score: null, rating: null, googleEmail: null };
  }
  const scoreMatch = notes.match(/AI Score:\s*(\d{1,3})\/100\s*\(([^)]+)\)/i);
  const googleMatch = notes.match(/Google:\s*([^\s|]+)/i);

  return {
    score: scoreMatch ? Math.min(100, Math.max(0, Number(scoreMatch[1]))) : null,
    rating: scoreMatch ? scoreMatch[2].trim() : null,
    googleEmail: googleMatch ? googleMatch[1].trim().toLowerCase() : null,
  };
}

export function filterRecordsByDatePreset<T extends { created_at: string }>(
  items: T[],
  preset: DateRangePreset
): T[] {
  if (preset === "all") return items;
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return items.filter((item) => {
    const t = new Date(item.created_at).getTime();
    return !Number.isNaN(t) && t >= cutoff;
  });
}

function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = normalizeWhatsAppDigits(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildOrderMessage(
  order: OrderRecord,
  template: OrderMessageTemplate
): string {
  const firstName = order.full_name.trim().split(/\s+/)[0] || "there";
  const shortId = getShortId(order.id);
  const planName = getPlanLabel(order.selected_plan);
  const addonLabels = getAddonLabels(order.addons);
  const addonsPart =
    addonLabels.length > 0 ? ` + ${addonLabels.join(", ")}` : "";

  if (template === "call") {
    return `Hi ${firstName}, your payment for ResumeHelp Order #${shortId} (${planName}${addonsPart}) is confirmed! Please share your preferred 15-20 minute slot today or tomorrow for our personal call (WhatsApp or Google Meet).`;
  }
  if (template === "delivery") {
    return `Hi ${firstName}, your ResumeHelp order (#${shortId}) is ready! I've sent your PDF and Word files to ${order.email}. Please review them and let me know within 5 days if you need your included fix or revision.`;
  }
  if (template === "revision") {
    return `Hi ${firstName}, checking in on your ResumeHelp Order #${shortId}. Did you get a chance to review your resume files? Let me know if anything needs adjustment within your 5-day window.`;
  }
  return `Hi ${firstName}, your ResumeHelp order (#${shortId}) for ${planName}${addonsPart} (${formatRupees(order.total_amount)}) is still awaiting payment checkout. Let me know if you ran into any issue while completing payment.`;
}

export function buildCheckMessage(check: FreeCheckRecord): string {
  const firstName = check.full_name.trim().split(/\s+/)[0] || "there";
  return `Hi ${firstName}, thanks for running a Free Resume Check for ${check.target_job_role} on ResumeHelp. If you'd like us to rebuild it in ATS-friendly PDF + editable Word format, feel free to reply here!`;
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: unknown[][]
) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
