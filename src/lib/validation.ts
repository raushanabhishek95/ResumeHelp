import { z } from "zod";
import { MAX_RESUME_BYTES } from "./file-validation";

export const GRADUATION_YEARS = ["2026", "2027", "2028", "2029", "Other"] as const;

export const CAREER_STATUSES = [
  "College Student",
  "Final Year Student",
  "Recent Graduate",
  "Fresher",
  "Working Professional",
  "Career Switcher",
] as const;

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"] as const;
export const ORDER_STATUSES = [
  "new",
  "in_progress",
  "completed",
  "cancelled",
] as const;
export const FEEDBACK_STATUSES = ["new", "in_progress", "completed"] as const;

const phoneRegex = /^\+?[\d\s()-]{10,16}$/;

const whatsappField = z
  .string()
  .trim()
  .refine((val) => {
    const digits = val.replace(/\D/g, "");
    return phoneRegex.test(val) && digits.length >= 10 && digits.length <= 15;
  }, "Please enter a valid 10 to 15 digit WhatsApp number.");

const resumeMetadataFields = {
  resume_file_path: z
    .string()
    .trim()
    .min(1, "Resume upload is required.")
    .regex(
      /^(orders|free-checks)\/\d{4}\/[a-z0-9-]+-[a-z0-9._-]+\.(pdf|doc|docx)$/i,
      "Invalid resume storage path."
    ),
  resume_original_name: z
    .string()
    .trim()
    .min(1, "Resume filename is required.")
    .max(255, "Filename is too long."),
  resume_mime_type: z.string().trim().min(1).max(160),
  resume_size_bytes: z
    .number()
    .int()
    .positive("Resume file cannot be empty.")
    .max(MAX_RESUME_BYTES, "File size must be 10 MB or smaller."),
};

const consentFields = {
  information_consent: z.literal(true, {
    errorMap: () => ({
      message: "Please confirm your information is accurate and agree to the processing terms.",
    }),
  }),
  privacy_consent: z.literal(true, {
    errorMap: () => ({
      message: "Please confirm you have read the Privacy Notice.",
    }),
  }),
};

export const uploadUrlRequestSchema = z.object({
  flow: z.enum(["order", "free-check"]),
  fileName: z.string().trim().min(1).max(255),
  fileType: z.string().trim().max(160).optional().default(""),
  fileSize: z
    .number()
    .int()
    .positive("File cannot be empty.")
    .max(MAX_RESUME_BYTES, "File size must be 10 MB or smaller."),
});

export const paidOrderSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Please enter your full name.")
    .max(120, "Full name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(180),
  whatsapp_number: whatsappField,
  college_university: z
    .string()
    .trim()
    .min(2, "Please enter your college or university name.")
    .max(180),
  degree_specialisation: z
    .string()
    .trim()
    .min(2, "Please enter your degree and specialisation.")
    .max(180),
  graduation_year: z.enum(GRADUATION_YEARS, {
    errorMap: () => ({ message: "Please select your graduation year." }),
  }),
  career_status: z.enum(CAREER_STATUSES, {
    errorMap: () => ({ message: "Please select your current career status." }),
  }),
  target_job_role: z
    .string()
    .trim()
    .min(2, "Please enter your target job role or industry.")
    .max(140),
  additional_requirements: z
    .string()
    .trim()
    .max(2000, "Additional requirements must be under 2000 characters.")
    .optional()
    .default(""),
  selected_plan: z.enum(["standard", "premium"], {
    errorMap: () => ({ message: "Please select a resume plan." }),
  }),
  addons: z
    .array(z.enum(["linkedin", "cover_letter"]))
    .max(2)
    .optional()
    .default([]),
  ...resumeMetadataFields,
  ...consentFields,
});

export const freeCheckSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Please enter your full name.")
    .max(120, "Full name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(180),
  whatsapp_number: whatsappField,
  target_job_role: z
    .string()
    .trim()
    .min(2, "Please enter your target job role or industry.")
    .max(140),
  additional_notes: z
    .string()
    .trim()
    .max(2000, "Additional notes must be under 2000 characters.")
    .optional()
    .default(""),
  ...resumeMetadataFields,
  ...consentFields,
});

export const adminUpdateOrderSchema = z.object({
  payment_status: z.enum(PAYMENT_STATUSES).optional(),
  order_status: z.enum(ORDER_STATUSES).optional(),
  payment_reference: z.string().trim().max(160).nullable().optional(),
  admin_notes: z.string().trim().max(4000).nullable().optional(),
});

export const adminUpdateFreeCheckSchema = z.object({
  feedback_status: z.enum(FEEDBACK_STATUSES).optional(),
  admin_notes: z.string().trim().max(4000).nullable().optional(),
});

export const adminReconcileOrderSchema = z.object({
  razorpay_payment_id: z
    .string()
    .trim()
    .regex(/^pay_[A-Za-z0-9]+$/, "Enter a valid Razorpay Payment ID (starts with pay_).")
    .optional(),
});

export const adminDeleteResumeSchema = z.object({
  source: z.enum(["order", "free-check"]),
  id: z.string().uuid("Invalid record ID."),
  path: z
    .string()
    .trim()
    .regex(
      /^(orders|free-checks)\/\d{4}\/[a-z0-9-]+-[a-z0-9._-]+\.(pdf|doc|docx)$/i,
      "Invalid resume storage path."
    ),
});
