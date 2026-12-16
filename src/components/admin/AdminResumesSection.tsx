"use client";

import { useMemo, useState } from "react";
import {
  formatCompactDate,
  getFileExtensionLabel,
  getShortId,
  STATUS_LABELS,
  type AdminSectionId,
  type ResumeVaultItem,
} from "@/lib/admin-types";
import { formatFileSize } from "@/lib/file-validation";

interface AdminResumesSectionProps {
  items: ResumeVaultItem[];
  onResumeAction: (
    path: string,
    name: string,
    mode: "download" | "preview"
  ) => void;
  onDeleteStoredResume: (item: ResumeVaultItem) => Promise<void>;
  fileActionKey: string | null;
  deletingPath: string | null;
  onOpenRecord: (
    section: AdminSectionId,
    opts: { selectedOrderId?: string; selectedCheckId?: string }
  ) => void;
}

export function AdminResumesSection({
  items,
  onResumeAction,
  onDeleteStoredResume,
  fileActionKey,
  deletingPath,
  onOpenRecord,
}: AdminResumesSectionProps) {
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "order" | "free-check">("all");
  const [retentionFilter, setRetentionFilter] = useState<
    "all" | "active" | "due" | "deleted"
  >("all");
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);

  const summary = useMemo(() => {
    let totalBytes = 0;
    let retentionDueCount = 0;
    let deletedCount = 0;

    for (const item of items) {
      if (item.existsInStorage === false) {
        deletedCount += 1;
      } else {
        totalBytes += item.sizeBytes;
        if (item.retentionDue) retentionDueCount += 1;
      }
    }

    return {
      totalFiles: items.length,
      activeFiles: items.length - deletedCount,
      totalBytes,
      retentionDueCount,
      deletedCount,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (sourceFilter !== "all" && item.source !== sourceFilter) return false;
      if (retentionFilter === "due" && (!item.retentionDue || item.existsInStorage === false)) {
        return false;
      }
      if (retentionFilter === "deleted" && item.existsInStorage !== false) {
        return false;
      }
      if (retentionFilter === "active" && item.existsInStorage === false) {
        return false;
      }
      if (!q) return true;
      return (
        item.originalName.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.customerEmail.toLowerCase().includes(q) ||
        item.targetRole.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [items, search, sourceFilter, retentionFilter]);

  return (
    <div className="rh-section-stack">
      <div className="rh-kpi-grid rh-kpi-grid--4">
        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Stored Resumes</span>
          <strong className="rh-kpi-value">{summary.activeFiles}</strong>
          <span className="rh-kpi-meta">Private `resumes` bucket</span>
        </div>
        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Active Storage Used</span>
          <strong className="rh-kpi-value">
            {formatFileSize(summary.totalBytes)}
          </strong>
          <span className="rh-kpi-meta">Signed access only (120s TTL)</span>
        </div>
        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => setRetentionFilter("due")}
        >
          <span className="rh-kpi-label">30-Day Retention Due</span>
          <strong className="rh-kpi-value rh-kpi-value--warning">
            {summary.retentionDueCount}
          </strong>
          <span className="rh-kpi-meta">Uploaded &gt; 30 days ago</span>
        </button>
        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Purged From Storage</span>
          <strong className="rh-kpi-value">{summary.deletedCount}</strong>
          <span className="rh-kpi-meta">Billing &amp; order metadata kept</span>
        </div>
      </div>

      <div className="rh-card rh-filter-panel">
        <div className="rh-filter-grid rh-filter-grid--3">
          <div className="field">
            <label htmlFor="rh-resume-search" className="field__label">
              Search Resume Files
            </label>
            <input
              id="rh-resume-search"
              type="search"
              className="field__input"
              placeholder="Filename, student name, email, role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="rh-resume-source" className="field__label">
              Origin Flow
            </label>
            <select
              id="rh-resume-source"
              className="field__select"
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(e.target.value as "all" | "order" | "free-check")
              }
            >
              <option value="all">All Sources</option>
              <option value="order">Paid Orders</option>
              <option value="free-check">Free Resume Checks</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="rh-resume-retention" className="field__label">
              Privacy Retention
            </label>
            <select
              id="rh-resume-retention"
              className="field__select"
              value={retentionFilter}
              onChange={(e) =>
                setRetentionFilter(
                  e.target.value as "all" | "active" | "due" | "deleted"
                )
              }
            >
              <option value="all">All Files</option>
              <option value="active">Active in Storage</option>
              <option value="due">30+ Days Old (Due Deletion)</option>
              <option value="deleted">Deleted from Storage</option>
            </select>
          </div>
        </div>
      </div>

      <div className="rh-card rh-table-card">
        {filtered.length === 0 ? (
          <div className="rh-empty-state">
            <h3>No resume files match this filter</h3>
            <p className="rh-muted">Private bucket files appear here automatically.</p>
          </div>
        ) : (
          <div className="rh-table-scroll">
            <table className="rh-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Customer &amp; Record</th>
                  <th>Processing</th>
                  <th>Age / Retention</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const ext = getFileExtensionLabel(item.originalName);
                  const isPdf = item.filePath.toLowerCase().endsWith(".pdf");
                  const isDeleted = item.existsInStorage === false;

                  return (
                    <tr key={`${item.source}-${item.id}`}>
                      <td>
                        <div className="rh-file-cell">
                          <span className="rh-ext-badge">{ext}</span>
                          <div className="rh-table-person">
                            <strong>{item.originalName}</strong>
                            <span>
                              {formatFileSize(item.sizeBytes)} ·{" "}
                              {item.source === "order" ? "Order" : "Free Check"}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="rh-table-link-btn"
                          onClick={() =>
                            onOpenRecord(
                              item.source === "order" ? "orders" : "free-checks",
                              item.source === "order"
                                ? { selectedOrderId: item.id }
                                : { selectedCheckId: item.id }
                            )
                          }
                        >
                          <strong>{item.customerName}</strong>
                          <span>
                            #{getShortId(item.id)} · {item.targetRole}
                          </span>
                        </button>
                      </td>
                      <td>
                        <span
                          className={`status-pill status-pill--${item.processingStatus}`}
                        >
                          {STATUS_LABELS[item.processingStatus] ??
                            item.processingStatus}
                        </span>
                      </td>
                      <td>
                        {isDeleted ? (
                          <span className="status-pill status-pill--neutral">
                            Purged
                          </span>
                        ) : item.retentionDue ? (
                          <span className="status-pill status-pill--failed">
                            {item.ageDays}d (30d+ Due)
                          </span>
                        ) : (
                          <span className="rh-muted rh-nowrap">
                            {item.ageDays}d ago ({formatCompactDate(item.createdAt)})
                          </span>
                        )}
                      </td>
                      <td>
                        {isDeleted ? (
                          <span className="rh-muted">Removed</span>
                        ) : (
                          <div className="rh-inline-actions">
                            {isPdf && (
                              <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                disabled={
                                  fileActionKey === `preview:${item.filePath}`
                                }
                                onClick={() =>
                                  onResumeAction(
                                    item.filePath,
                                    item.originalName,
                                    "preview"
                                  )
                                }
                              >
                                Preview
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              disabled={
                                fileActionKey === `download:${item.filePath}`
                              }
                              onClick={() =>
                                onResumeAction(
                                  item.filePath,
                                  item.originalName,
                                  "download"
                                )
                              }
                            >
                              Download
                            </button>
                            {confirmDeletePath === item.filePath ? (
                              <button
                                type="button"
                                className="btn btn--danger btn--sm"
                                disabled={deletingPath === item.filePath}
                                onClick={async () => {
                                  await onDeleteStoredResume(item);
                                  setConfirmDeletePath(null);
                                }}
                              >
                                {deletingPath === item.filePath
                                  ? "Deleting..."
                                  : "Confirm Purge"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                onClick={() =>
                                  setConfirmDeletePath(item.filePath)
                                }
                              >
                                Purge
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
