export type PlanId = "standard" | "premium";
export type AddonId = "linkedin" | "cover_letter";

export const REFERRAL_DISCOUNT_PERCENT = 25;
export const MINIMUM_WITHDRAWAL_PAISE = 5000;

export const PLAN_PRICES_PAISE: Record<PlanId, number> = {
  standard: 24900,
  premium: 69900,
};

export const ADDON_PRICES_PAISE: Record<AddonId, number> = {
  linkedin: 9900,
  cover_letter: 9900,
};

export const PLAN_COMMISSION_PAISE: Record<PlanId, number> = {
  standard: 5000,
  premium: 10000,
};

export const ADDON_COMMISSION_PAISE: Record<AddonId, number> = {
  linkedin: 1500,
  cover_letter: 1500,
};

export interface CommissionBreakdownItem {
  id: AddonId;
  commission_paise: number;
}

export interface CommissionBreakdown {
  plan: PlanId;
  plan_commission_paise: number;
  addons: CommissionBreakdownItem[];
  addons_commission_paise: number;
  total_commission_paise: number;
}

export interface OrderPricingPaise {
  planId: PlanId;
  dbPlanValue: string;
  addons: AddonId[];
  dbAddonValues: string[];
  originalSubtotalPaise: number;
  referralDiscountPaise: number;
  finalAmountPaise: number;
  planCommissionPaise: number;
  addonsCommissionPaise: number;
  totalCommissionPaise: number;
  commissionBreakdown: CommissionBreakdown;
}

export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingError";
  }
}

interface PlanDefinition {
  id: PlanId;
  name: string;
  price: number;
  summary: string;
  features: string[];
  badge?: string;
}

interface AddonDefinition {
  id: AddonId;
  name: string;
  shortLabel: string;
  price: number;
  description: string;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  standard: {
    id: "standard",
    name: "Student Standard",
    price: 249,
    summary: "For students who need a professionally prepared resume.",
    features: [
      "AI-assisted drafting and personal review",
      "Clean, ATS-friendly formatting",
      "PDF and editable Word formats",
      "1 small fix included",
      "Delivery: within 3 days of receiving complete information",
    ],
  },
  premium: {
    id: "premium",
    name: "Student Premium",
    price: 699,
    badge: "Resume preparation + personal guidance",
    summary: "For freshers who want personal guidance.",
    features: [
      "Everything in Standard, plus a 15-20 minute personal call",
      "Call at a confirmed time slot, via WhatsApp or Google Meet",
      "Resume tailored to your education, skills and career goals",
      "PDF and editable Word formats",
      "1 revision included",
      "Delivery: within 3 days after the call",
    ],
  },
};

export const ADDONS: Record<AddonId, AddonDefinition> = {
  linkedin: {
    id: "linkedin",
    name: "LinkedIn Headline & Summary",
    shortLabel: "LinkedIn Add-on",
    price: 99,
    description: "Make your LinkedIn introduction clear and professional.",
  },
  cover_letter: {
    id: "cover_letter",
    name: "Cover Letter Template",
    shortLabel: "Cover Letter Add-on",
    price: 99,
    description: "Get an editable cover letter template to customise for job applications.",
  },
};

export function normalizePlanId(value: string | null | undefined): PlanId | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "standard" || normalized === "student standard") return "standard";
  if (normalized === "premium" || normalized === "student premium") return "premium";
  return null;
}

export function normalizeAddonId(value: unknown): AddonId | null {
  if (typeof value !== "string") return null;
  const norm = value.trim().toLowerCase();
  if (norm === "linkedin" || norm === "linkedin headline & summary") {
    return "linkedin";
  }
  if (norm === "cover_letter" || norm === "cover letter template") {
    return "cover_letter";
  }
  return null;
}

/**
 * Strictly parses add-ons from API/server inputs, rejecting blanks, unsupported
 * add-ons, and duplicate selections rather than silently deduplicating.
 */
export function parseStrictAddons(values: unknown): AddonId[] {
  if (values === undefined || values === null) return [];
  if (!Array.isArray(values)) {
    throw new PricingError("Add-ons must be provided as a list.");
  }

  const seen = new Set<AddonId>();
  const parsed: AddonId[] = [];

  for (const rawItem of values) {
    if (typeof rawItem !== "string" || rawItem.trim() === "") {
      throw new PricingError("Blank add-on entries are not allowed.");
    }
    const addonId = normalizeAddonId(rawItem);
    if (!addonId) {
      throw new PricingError(`Unsupported add-on: ${rawItem}`);
    }
    if (seen.has(addonId)) {
      throw new PricingError(`Duplicate add-on selected: ${ADDONS[addonId].name}`);
    }
    seen.add(addonId);
    parsed.push(addonId);
  }

  return parsed;
}

function normalizeAddons(values: unknown): AddonId[] {
  if (!Array.isArray(values)) return [];
  const valid = new Set<AddonId>();
  for (const item of values) {
    const addonId = normalizeAddonId(item);
    if (addonId) {
      valid.add(addonId);
    }
  }
  return Array.from(valid);
}

/**
 * Authoritative integer-paise order pricing and commission calculator.
 * Enforces exact 25% referral discount and blocks discount stacking.
 */
export function calculateOrderPricingPaise(params: {
  planValue: string | null | undefined;
  addonsValue?: unknown;
  hasReferralDiscount?: boolean;
  hasGroupDiscount?: boolean;
}): OrderPricingPaise {
  const planId = normalizePlanId(params.planValue);
  if (!planId) {
    throw new PricingError("Invalid or unsupported resume plan.");
  }

  const hasReferralDiscount = Boolean(params.hasReferralDiscount);
  const hasGroupDiscount = Boolean(params.hasGroupDiscount);
  if (hasReferralDiscount && hasGroupDiscount) {
    throw new PricingError(
      "Referral discount cannot be combined with the 10% group discount."
    );
  }

  const addons = parseStrictAddons(params.addonsValue);
  const planPricePaise = PLAN_PRICES_PAISE[planId];
  const addonsPricePaise = addons.reduce(
    (sum, id) => sum + ADDON_PRICES_PAISE[id],
    0
  );
  const originalSubtotalPaise = planPricePaise + addonsPricePaise;
  const referralDiscountPaise = hasReferralDiscount
    ? Math.trunc((originalSubtotalPaise * REFERRAL_DISCOUNT_PERCENT) / 100)
    : 0;
  const finalAmountPaise = originalSubtotalPaise - referralDiscountPaise;

  const planCommissionPaise = PLAN_COMMISSION_PAISE[planId];
  const breakdownItems: CommissionBreakdownItem[] = addons.map((id) => ({
    id,
    commission_paise: ADDON_COMMISSION_PAISE[id],
  }));
  const addonsCommissionPaise = breakdownItems.reduce(
    (sum, item) => sum + item.commission_paise,
    0
  );
  const totalCommissionPaise = planCommissionPaise + addonsCommissionPaise;

  return {
    planId,
    dbPlanValue: PLANS[planId].name,
    addons,
    dbAddonValues: addons.map((id) => ADDONS[id].name),
    originalSubtotalPaise,
    referralDiscountPaise,
    finalAmountPaise,
    planCommissionPaise,
    addonsCommissionPaise,
    totalCommissionPaise,
    commissionBreakdown: {
      plan: planId,
      plan_commission_paise: planCommissionPaise,
      addons: breakdownItems,
      addons_commission_paise: addonsCommissionPaise,
      total_commission_paise: totalCommissionPaise,
    },
  };
}

/**
 * Resolves the authoritative expected payable amount in integer paise.
 * Prefers persisted `final_amount_paise` and safely falls back to listed-price
 * calculation for legacy orders without a snapshot.
 */
export function resolveOrderAmountPaise(order: {
  selected_plan: string | null | undefined;
  addons: unknown;
  final_amount_paise?: number | null;
}): number {
  if (
    typeof order.final_amount_paise === "number" &&
    Number.isInteger(order.final_amount_paise) &&
    order.final_amount_paise >= 0
  ) {
    return order.final_amount_paise;
  }
  return calculateOrderTotal(order.selected_plan, order.addons) * 100;
}

export function formatPaiseAsRupees(paise: number): string {
  if (!Number.isFinite(paise)) return "₹0";
  const sign = paise < 0 ? "-" : "";
  const absPaise = Math.round(Math.abs(paise));
  const rupees = Math.floor(absPaise / 100);
  const rem = absPaise % 100;
  return rem === 0
    ? `${sign}₹${rupees}`
    : `${sign}₹${rupees}.${String(rem).padStart(2, "0")}`;
}

export function calculateOrderTotal(
  planValue: string | null | undefined,
  addonsValue: unknown
): number {
  const planId = normalizePlanId(planValue);
  if (!planId) return 0;
  const planPrice = PLANS[planId].price;
  const addons = normalizeAddons(addonsValue);
  const addonsTotal = addons.reduce((sum, id) => sum + ADDONS[id].price, 0);
  return planPrice + addonsTotal;
}

export function getPlanLabel(planValue: string | null | undefined): string {
  const planId = normalizePlanId(planValue);
  return planId ? PLANS[planId].name : String(planValue ?? "Unknown");
}

export function getAddonLabels(addonsValue: unknown): string[] {
  const addons = normalizeAddons(addonsValue);
  return addons.map((id) => ADDONS[id].name);
}

export function getDbPlanValue(planId: PlanId): string {
  return PLANS[planId].name;
}

export function getDbAddonValues(addonsValue: unknown): string[] {
  return getAddonLabels(addonsValue);
}

export function formatRupees(amount: number): string {
  return `₹${amount}`;
}
