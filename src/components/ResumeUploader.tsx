"use client";

import { useRef, useState } from "react";
import {
  type AllowedExtension,
  formatFileSize,
  validateResumeFileClient,
} from "@/lib/file-validation";

interface ResumeUploaderProps {
  file: File | null;
  error?: string;
  uploadProgress: number | null;
  disabled?: boolean;
  acceptedFormats?: "all" | "pdf_docx";
  onFileSelect: (file: File | null, validationError?: string) => void;
}

const PDF_DOCX_EXTENSIONS: readonly AllowedExtension[] = [".pdf", ".docx"];

export function ResumeUploader({
  file,
  error,
  uploadProgress,
  disabled = false,
  acceptedFormats = "all",
  onFileSelect,
}: ResumeUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const isPdfDocxOnly = acceptedFormats === "pdf_docx";

  const handleCandidate = (candidate: File | null) => {
    if (!candidate) return;
    const validationError = isPdfDocxOnly
      ? validateResumeFileClient(candidate, PDF_DOCX_EXTENSIONS)
      : validateResumeFileClient(candidate);
    if (validationError) {
      onFileSelect(null, validationError);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    onFileSelect(candidate, undefined);
  };

  const handleRemove = () => {
    onFileSelect(null, undefined);
    if (inputRef.current) inputRef.current.value = "";
  };

  const openPicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  return (
    <div className="uploader">
      <input
        ref={inputRef}
        id="resume-file-input"
        type="file"
        accept={
          isPdfDocxOnly
            ? ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        }
        className="uploader__file-input"
        disabled={disabled}
        onChange={(e) => handleCandidate(e.target.files?.[0] ?? null)}
      />

      {!file ? (
        <div
          className={`uploader__dropzone${dragging ? " is-dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) {
              handleCandidate(e.dataTransfer.files?.[0] ?? null);
            }
          }}
        >
          <div className="uploader__dropzone-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>
          <p>
            <strong>Drag and drop your resume here</strong>
          </p>
          <p className="field__hint">
            {isPdfDocxOnly
              ? "PDF or DOCX only · Maximum size 10 MB"
              : "PDF, DOC, or DOCX only · Maximum size 10 MB"}
          </p>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={disabled}
            onClick={openPicker}
          >
            Browse Files
          </button>
        </div>
      ) : (
        <div className="uploader__file-card">
          <div className="uploader__file-meta">
            <span className="uploader__file-name">{file.name}</span>
            <span className="uploader__file-size">
              {formatFileSize(file.size)}
            </span>
          </div>
          <div className="uploader__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={disabled}
              onClick={openPicker}
            >
              Replace
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={disabled}
              onClick={handleRemove}
            >
              Remove
            </button>
          </div>
        </div>
      )}

      {uploadProgress !== null && (
        <div className="uploader__progress" aria-live="polite">
          <span className="field__hint">Uploading resume... {uploadProgress}%</span>
          <div className="uploader__progress-track">
            <div
              className="uploader__progress-bar"
              style={{
                transform: `scaleX(${Math.max(0, Math.min(100, uploadProgress)) / 100})`,
              }}
            />
          </div>
        </div>
      )}

      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
