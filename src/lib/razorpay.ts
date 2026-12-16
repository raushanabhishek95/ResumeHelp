import "server-only";
import crypto from "node:crypto";
import Razorpay from "razorpay";

export class RazorpayConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RazorpayConfigError";
  }
}

interface RazorpaySafeDiagnostics {
  hasKeyId: boolean;
  hasPublicKeyId: boolean;
  hasKeySecret: boolean;
  startsWithRzpTest: boolean;
  startsWithRzpLive: boolean;
  publicAndServerKeyMatch: boolean;
}

function sanitizeEnvCredential(value: string | undefined): string {
  if (!value) return "";
  return value.trim().replace(/^['"]|['"]$/g, "").trim();
}

export function getRazorpayDiagnostics(): RazorpaySafeDiagnostics {
  const serverKeyId = sanitizeEnvCredential(process.env.RAZORPAY_KEY_ID);
  const publicKeyId = sanitizeEnvCredential(
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID
  );
  const keySecret = sanitizeEnvCredential(process.env.RAZORPAY_KEY_SECRET);
  const effectiveKeyId = serverKeyId || publicKeyId;

  return {
    hasKeyId: Boolean(serverKeyId),
    hasPublicKeyId: Boolean(publicKeyId),
    hasKeySecret: Boolean(keySecret),
    startsWithRzpTest: effectiveKeyId.startsWith("rzp_test_"),
    startsWithRzpLive: effectiveKeyId.startsWith("rzp_live_"),
    publicAndServerKeyMatch:
      Boolean(serverKeyId && publicKeyId) && serverKeyId === publicKeyId,
  };
}

export function getRazorpayConfig(): { keyId: string; keySecret: string } {
  const keyId =
    sanitizeEnvCredential(process.env.RAZORPAY_KEY_ID) ||
    sanitizeEnvCredential(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
  const keySecret = sanitizeEnvCredential(process.env.RAZORPAY_KEY_SECRET);

  if (!keyId || !keySecret) {
    throw new RazorpayConfigError(
      "Razorpay is not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET."
    );
  }

  return { keyId, keySecret };
}

export function getRazorpayClient(): Razorpay {
  const { keyId, keySecret } = getRazorpayConfig();
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const { keySecret } = getRazorpayConfig();
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");

  const provided = params.signature.trim();
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
