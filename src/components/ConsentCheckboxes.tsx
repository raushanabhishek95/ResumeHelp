"use client";

import Link from "next/link";

interface ConsentCheckboxesProps {
  infoConsent: boolean;
  privacyConsent: boolean;
  infoError?: string;
  privacyError?: string;
  disabled?: boolean;
  onInfoChange: (checked: boolean) => void;
  onPrivacyChange: (checked: boolean) => void;
}

export function ConsentCheckboxes({
  infoConsent,
  privacyConsent,
  infoError,
  privacyError,
  disabled = false,
  onInfoChange,
  onPrivacyChange,
}: ConsentCheckboxesProps) {
  return (
    <div className="consent-group">
      <div>
        <label className="consent-row">
          <input
            type="checkbox"
            checked={infoConsent}
            disabled={disabled}
            onChange={(e) => onInfoChange(e.target.checked)}
          />
          <span>
            I confirm my information is accurate and I agree to my details being
            used, including through AI writing tools and cloud services, to
            prepare my resume. <span className="field__required">*</span>
          </span>
        </label>
        {infoError && (
          <p className="field__error" role="alert">
            {infoError}
          </p>
        )}
      </div>

      <div>
        <label className="consent-row">
          <input
            type="checkbox"
            checked={privacyConsent}
            disabled={disabled}
            onChange={(e) => onPrivacyChange(e.target.checked)}
          />
          <span>
            I have read the{" "}
            <Link
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Privacy Notice
            </Link>
            . <span className="field__required">*</span>
          </span>
        </label>
        {privacyError && (
          <p className="field__error" role="alert">
            {privacyError}
          </p>
        )}
      </div>
    </div>
  );
}
