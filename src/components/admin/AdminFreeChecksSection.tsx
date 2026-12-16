"use client";

import { useMemo, useState } from "react";
import {
  buildCheckMessage,
  buildWhatsAppUrl,
  downloadCsvFile,
  formatCompactDate,
  formatDateTime,
  getInitials,
  getShortId,
  parseAiCheckNotes,
  STATUS_LABELS,
  type AdminAnalyticsPayload,
  type CheckDraft,
  type FreeCheckRecord,
} from "@/lib/admin-types";
import { formatFileSize } from "@/lib/file-validation";
import { FEEDBACK_STATUSES } from "@/lib/validation";
import { HorizontalBreakdownBar } from "./AdminCharts";

interface AdminFreeChecksSectionProps {
  checks: FreeCheckRecord[];
  analytics: AdminAnalyticsPayload | null;
  selectedCheckId: string | null;
  onSelectCheck: (id: string | null) => void;
  onCheckUpdated: (updated: FreeCheckRecord) => void;
  onResumeAction: (
    path: string,
    name: string,
    mode: "download" | "preview"
  ) => void;
  fileActionKey: string | null;
  onError: (msg: string) => void;
}

export function AdminFreeChecksSection({
  checks,
  analytics,
  selectedCheckId,
  onSelectCheck,
  onCheckUpdated,
  onResumeAction,
  fileActionKey,
  onError,
}: AdminFreeChecksSectionProps) {
  const [subTab, setSubTab] = useState<"submissions" | "google-accounts">(
    "submissions"
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);

  const [drafts, setDrafts] = useState<Record<string, CheckDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  const aiMetrics = useMemo(() => {
    let good = 0;
    let average = 0;
    let needsImp = 0;
    let unparsed = 0;
    let sum = 0;
    let duplicateCount = 0;

    for (const c of checks) {
      if (c.email_submission_count > 1) duplicateCount += 1;
      const meta = parseAiCheckNotes(c.admin_notes);
      if (meta.score !== null) {
        sum += meta.score;
        if (meta.rating?.toLowerCase() === "good" || meta.score >= 75) {
          good += 1;
        } else if (
          meta.rating?.toLowerCase() === "average" ||
          meta.score >= 50
        ) {
          average += 1;
        } else {
          needsImp += 1;
        }
      } else {
        unparsed += 1;
      }
    }

    const scoredCount = good + average + needsImp;
    return {
      total: checks.length,
      duplicateCount,
      good,
      average,
      needsImp,
      unparsed,
      avgScore: scoredCount > 0 ? Math.round(sum / scoredCount) : null,
    };
  }, [checks]);

  // Cross-reference Google OAuth accounts with submitted free-check records to surface quotas & anomalies
  const googleAccountRows = useMemo(() => {
    const accounts = analytics?.googleAccounts ?? [];
    const byGoogleEmail = new Map<
      string,
      { submissionCount: number; distinctFormEmails: Set<string>; latestAt: string | null }
    >();

    for (const c of checks) {
      const meta = parseAiCheckNotes(c.admin_notes);
      const key = (meta.googleEmail ?? c.email).trim().toLowerCase();
      const entry = byGoogleEmail.get(key) ?? {
        submissionCount: 0,
        distinctFormEmails: new Set<string>(),
        latestAt: null,
      };
      entry.submissionCount += 1;
      entry.distinctFormEmails.add(c.email.trim().toLowerCase());
      if (!entry.latestAt || new Date(c.created_at) > new Date(entry.latestAt)) {
        entry.latestAt = c.created_at;
      }
      byGoogleEmail.set(key, entry);
    }

    return accounts.map((acc) => {
      const stats = byGoogleEmail.get(acc.email);
      const distinctEmails = stats ? stats.distinctFormEmails.size : 0;
      const totalMatched = stats ? stats.submissionCount : 0;
      const flags: string[] = [];

      if (distinctEmails > 1) {
        flags.push(`${distinctEmails} different form emails`);
      }
      if (acc.usedToday >= acc.limit) {
        flags.push("Daily 2/2 cap reached");
      }
      if (totalMatched >= 4) {
        flags.push(`High repeat volume (${totalMatched})`);
      }

      return {
        ...acc,
        totalMatched,
        distinctEmails,
        latestAt: stats?.latestAt ?? acc.lastSignInAt,
        flags,
      };
    });
  }, [analytics?.googleAccounts, checks]);

  const suspiciousAccountsCount = useMemo(
    () => googleAccountRows.filter((r) => r.flags.length > 0).length,
    [googleAccountRows]
  );

  const filteredChecks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return checks.filter((c) => {
      if (statusFilter !== "all" && c.feedback_status !== statusFilter) {
        return false;
      }
      if (duplicatesOnly && c.email_submission_count <= 1) {
        return false;
      }
      if (!q) return true;
      return (
        c.email.toLowerCase().includes(q) ||
        c.full_name.toLowerCase().includes(q) ||
        c.whatsapp_number.toLowerCase().includes(q) ||
        c.target_job_role.toLowerCase().includes(q) ||
        (c.admin_notes ?? "").toLowerCase().includes(q)
      );
    });
  }, [checks, search, statusFilter, duplicatesOnly]);

  const selectedCheck = useMemo(
    () => filteredChecks.find((c) => c.id === selectedCheckId) ?? null,
    [filteredChecks, selectedCheckId]
  );

  const activeDraft: CheckDraft | null = selectedCheck
    ? drafts[selectedCheck.id] ?? {
        feedback_status: selectedCheck.feedback_status,
        admin_notes: selectedCheck.admin_notes ?? "",
      }
    : null;

  const isDirty = Boolean(
    selectedCheck &&
      activeDraft &&
      (activeDraft.feedback_status !== selectedCheck.feedback_status ||
        activeDraft.admin_notes !== (selectedCheck.admin_notes ?? ""))
  );

  const handleSaveCheck = async (checkId: string, payload: CheckDraft) => {
    setSavingId(checkId);
    setNoticeText(null);
    onError("");
    try {
      const res = await fetch(
        `/api/admin/free-checks/${encodeURIComponent(checkId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.check) {
        throw new Error(json.error || "Could not update free check.");
      }
      const existing = checks.find((c) => c.id === checkId);
      const updated: FreeCheckRecord = {
        ...json.check,
        email_submission_count: existing?.email_submission_count ?? 1,
      };
      onCheckUpdated(updated);
      setDrafts((p) => ({
        ...p,
        [checkId]: {
          feedback_status: updated.feedback_status,
          admin_notes: updated.admin_notes ?? "",
        },
      }));
      setNoticeText("Saved to Supabase.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSavingId(null);
    }
  };

  const handleExportChecks = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `resumehelp-free-checks-${stamp}.csv`,
      [
        "ID",
        "Date",
        "Name",
        "Email",
        "Email Submissions",
        "WhatsApp",
        "Target Role",
        "AI Score",
        "Status",
        "Resume File",
        "Admin Notes",
      ],
      filteredChecks.map((c) => {
        const meta = parseAiCheckNotes(c.admin_notes);
        return [
          c.id,
          c.created_at,
          c.full_name,
          c.email,
          c.email_submission_count,
          c.whatsapp_number,
          c.target_job_role,
          meta.score !== null ? `${meta.score}/100` : "",
          c.feedback_status,
          c.resume_original_name,
          c.admin_notes ?? "",
        ];
      })
    );
  };

  return (
    <div className="rh-section-stack">
      {/* KPI & Score Distribution Header */}
      <div className="rh-kpi-grid rh-kpi-grid--4">
        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Total Free Checks</span>
          <strong className="rh-kpi-value">{aiMetrics.total}</strong>
          <span className="rh-kpi-meta">Daily limit: 2 / Google account (IST)</span>
        </div>
        <div className="rh-kpi-card">
          <span className="rh-kpi-label">Average AI Readiness</span>
          <strong className="rh-kpi-value rh-kpi-value--primary">
            {aiMetrics.avgScore !== null ? `${aiMetrics.avgScore}/100` : "—"}
          </strong>
          <span className="rh-kpi-meta">
            {aiMetrics.needsImp} need improvement
          </span>
        </div>
        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => {
            setSubTab("submissions");
            setDuplicatesOnly((prev) => !prev);
          }}
        >
          <span className="rh-kpi-label">Repeat Email Checks</span>
          <strong className="rh-kpi-value rh-kpi-value--warning">
            {aiMetrics.duplicateCount}
          </strong>
          <span className="rh-kpi-meta">Multiple runs by same email</span>
        </button>
        <button
          type="button"
          className="rh-kpi-card"
          onClick={() => setSubTab("google-accounts")}
        >
          <span className="rh-kpi-label">Google Accounts Tracked</span>
          <strong className="rh-kpi-value">{googleAccountRows.length}</strong>
          <span className="rh-kpi-meta">
            {suspiciousAccountsCount > 0
              ? `${suspiciousAccountsCount} flagged patterns`
              : "No anomalies detected"}
          </span>
        </button>
      </div>

      {/* Score Quality Distribution */}
      {aiMetrics.total > 0 && (
        <div className="rh-card">
          <div className="rh-card__head">
            <div>
              <h2>AI Score Distribution</h2>
              <p className="rh-muted">
                Readiness tiers from automated Gemini evaluations
              </p>
            </div>
          </div>
          <HorizontalBreakdownBar
            items={[
              {
                label: "Good (75–100)",
                valueText: `${aiMetrics.good}`,
                ratio: aiMetrics.total > 0 ? aiMetrics.good / aiMetrics.total : 0,
                tone: "teal",
              },
              {
                label: "Average (50–74)",
                valueText: `${aiMetrics.average}`,
                ratio:
                  aiMetrics.total > 0 ? aiMetrics.average / aiMetrics.total : 0,
                tone: "navy",
              },
              {
                label: "Needs Improvement (<50)",
                valueText: `${aiMetrics.needsImp}`,
                ratio:
                  aiMetrics.total > 0 ? aiMetrics.needsImp / aiMetrics.total : 0,
                tone: "amber",
              },
            ]}
          />
        </div>
      )}

      {/* Sub-navigation between Submissions vs Google Quota Monitor */}
      <div className="rh-subtabs-bar">
        <div className="rh-subtabs">
          <button
            type="button"
            className={`rh-subtab${subTab === "submissions" ? " is-active" : ""}`}
            onClick={() => setSubTab("submissions")}
          >
            Check Submissions ({checks.length})
          </button>
          <button
            type="button"
            className={`rh-subtab${
              subTab === "google-accounts" ? " is-active" : ""
            }`}
            onClick={() => setSubTab("google-accounts")}
          >
            Google Quota &amp; Anomalies ({googleAccountRows.length})
          </button>
        </div>

        {subTab === "submissions" && (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={filteredChecks.length === 0}
            onClick={handleExportChecks}
          >
            Export CSV
          </button>
        )}
      </div>

      {subTab === "submissions" ? (
        <>
          <div className="rh-card rh-filter-panel">
            <div className="rh-filter-grid rh-filter-grid--3">
              <div className="field">
                <label htmlFor="rh-check-search" className="field__label">
                  Search Submissions
                </label>
                <input
                  id="rh-check-search"
                  type="search"
                  className="field__input"
                  placeholder="Email, name, WhatsApp, role, Google account..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="rh-check-status" className="field__label">
                  Review Status
                </label>
                <select
                  id="rh-check-status"
                  className="field__select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All</option>
                  {FEEDBACK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <span className="field__label">Anomaly Filter</span>
                <button
                  type="button"
                  className={`rh-chip${duplicatesOnly ? " is-active" : ""}`}
                  onClick={() => setDuplicatesOnly((p) => !p)}
                >
                  {duplicatesOnly
                    ? "Showing Repeat Emails Only"
                    : "Filter Repeat Emails"}
                </button>
              </div>
            </div>
          </div>

          <div
            className={`rh-master-detail${selectedCheck ? " has-drawer" : ""}`}
          >
            <div className="rh-card rh-table-card">
              {filteredChecks.length === 0 ? (
                <div className="rh-empty-state">
                  <h3>No matching free resume checks</h3>
                  <p className="rh-muted">Try clearing search or filters.</p>
                </div>
              ) : (
                <div className="rh-table-scroll">
                  <table className="rh-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Target Role</th>
                        <th>AI Score</th>
                        <th>Status</th>
                        <th>Submitted</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredChecks.map((check) => {
                        const meta = parseAiCheckNotes(check.admin_notes);
                        return (
                          <tr
                            key={check.id}
                            className={
                              selectedCheck?.id === check.id
                                ? "is-selected"
                                : undefined
                            }
                            onClick={() => {
                              onSelectCheck(check.id);
                              setNoticeText(null);
                            }}
                          >
                            <td>
                              <div className="rh-table-person">
                                <strong>
                                  {check.full_name}{" "}
                                  {check.email_submission_count > 1 && (
                                    <span className="rh-priority-flag">
                                      ×{check.email_submission_count}
                                    </span>
                                  )}
                                </strong>
                                <span>{check.email}</span>
                              </div>
                            </td>
                            <td>{check.target_job_role}</td>
                            <td>
                              {meta.score !== null ? (
                                <span className="status-pill status-pill--new">
                                  {meta.score}/100
                                </span>
                              ) : (
                                <span className="rh-muted">—</span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`status-pill status-pill--${check.feedback_status}`}
                              >
                                {STATUS_LABELS[check.feedback_status] ??
                                  check.feedback_status}
                              </span>
                            </td>
                            <td className="rh-muted rh-nowrap">
                              {formatCompactDate(check.created_at)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {selectedCheck && activeDraft && (
              <aside
                className="rh-card rh-drawer"
                aria-label="Free Check Inspector"
              >
                <div className="rh-drawer__head">
                  <div className="rh-drawer__identity">
                    <span className="rh-avatar">
                      {getInitials(selectedCheck.full_name)}
                    </span>
                    <div>
                      <h2>{selectedCheck.full_name}</h2>
                      <p className="rh-muted">
                        #{getShortId(selectedCheck.id)} ·{" "}
                        {formatDateTime(selectedCheck.created_at)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => onSelectCheck(null)}
                  >
                    Close
                  </button>
                </div>

                {noticeText && (
                  <div className="rh-inline-success" role="status">
                    {noticeText}
                  </div>
                )}

                {selectedCheck.email_submission_count > 1 && (
                  <div className="form-error-banner" role="note">
                    Repeat submissions detected ({selectedCheck.email_submission_count}{" "}
                    total from {selectedCheck.email}).
                  </div>
                )}

                <div className="rh-drawer__section">
                  <h3>Submitted Resume</h3>
                  <div className="rh-file-pill">
                    <div>
                      <strong>{selectedCheck.resume_original_name}</strong>
                      <span>{formatFileSize(selectedCheck.resume_size_bytes)}</span>
                    </div>
                    <div className="rh-inline-actions">
                      {selectedCheck.resume_file_path
                        .toLowerCase()
                        .endsWith(".pdf") && (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          disabled={
                            fileActionKey ===
                            `preview:${selectedCheck.resume_file_path}`
                          }
                          onClick={() =>
                            onResumeAction(
                              selectedCheck.resume_file_path,
                              selectedCheck.resume_original_name,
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
                          fileActionKey ===
                          `download:${selectedCheck.resume_file_path}`
                        }
                        onClick={() =>
                          onResumeAction(
                            selectedCheck.resume_file_path,
                            selectedCheck.resume_original_name,
                            "download"
                          )
                        }
                      >
                        Download
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rh-drawer__section">
                  <h3>Candidate Details</h3>
                  <div className="rh-kv-grid">
                    <div>
                      <span>Email</span>
                      <strong>{selectedCheck.email}</strong>
                    </div>
                    <div>
                      <span>WhatsApp</span>
                      <strong>{selectedCheck.whatsapp_number}</strong>
                    </div>
                    <div>
                      <span>Target Role</span>
                      <strong>{selectedCheck.target_job_role}</strong>
                    </div>
                    <div>
                      <span>Google Sign-In Account</span>
                      <strong>
                        {parseAiCheckNotes(selectedCheck.admin_notes)
                          .googleEmail ?? "Not recorded"}
                      </strong>
                    </div>
                  </div>

                  {selectedCheck.additional_notes && (
                    <div className="rh-note-callout">
                      <strong>Candidate Notes:</strong>
                      <p>{selectedCheck.additional_notes}</p>
                    </div>
                  )}
                </div>

                <div className="rh-drawer__section">
                  <h3>Follow Up</h3>
                  <div className="rh-inline-actions">
                    <a
                      href={buildWhatsAppUrl(
                        selectedCheck.whatsapp_number,
                        buildCheckMessage(selectedCheck)
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn--accent btn--sm"
                    >
                      Convert via WhatsApp
                    </a>
                    <a
                      href={`mailto:${selectedCheck.email}?subject=${encodeURIComponent(
                        `ResumeHelp Free Check — ${selectedCheck.target_job_role}`
                      )}`}
                      className="btn btn--secondary btn--sm"
                    >
                      Email Student
                    </a>
                  </div>
                </div>

                <div className="rh-drawer__section">
                  <h3>Update Feedback Status &amp; Notes</h3>
                  <div className="field">
                    <label
                      htmlFor="rh-check-edit-status"
                      className="field__label"
                    >
                      Feedback Status
                    </label>
                    <select
                      id="rh-check-edit-status"
                      className="field__select"
                      value={activeDraft.feedback_status}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [selectedCheck.id]: {
                            ...activeDraft,
                            feedback_status: e.target.value,
                          },
                        }))
                      }
                    >
                      {FEEDBACK_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label
                      htmlFor="rh-check-edit-notes"
                      className="field__label"
                    >
                      Internal Review / AI Score Notes
                    </label>
                    <textarea
                      id="rh-check-edit-notes"
                      className="field__textarea"
                      value={activeDraft.admin_notes}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [selectedCheck.id]: {
                            ...activeDraft,
                            admin_notes: e.target.value,
                          },
                        }))
                      }
                    />
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={savingId === selectedCheck.id || !isDirty}
                    onClick={() =>
                      handleSaveCheck(selectedCheck.id, activeDraft)
                    }
                  >
                    {savingId === selectedCheck.id ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </aside>
            )}
          </div>
        </>
      ) : (
        <div className="rh-card rh-table-card">
          <div className="rh-card__head">
            <div>
              <h2>Google Account Quota &amp; Anomaly Monitor</h2>
              <p className="rh-muted">
                Active IST day: {analytics?.todayIst ?? "Today"} · Daily cap:{" "}
                {analytics?.dailyLimit ?? 2} checks per Google account
              </p>
            </div>
          </div>

          {googleAccountRows.length === 0 ? (
            <div className="rh-empty-state">
              <p className="rh-muted">
                No Google-authenticated Free Check accounts found yet.
              </p>
            </div>
          ) : (
            <div className="rh-table-scroll">
              <table className="rh-table">
                <thead>
                  <tr>
                    <th>Google Account</th>
                    <th>Used Today (IST)</th>
                    <th>Remaining Today</th>
                    <th>Total Checks Logged</th>
                    <th>Pattern Signals</th>
                  </tr>
                </thead>
                <tbody>
                  {googleAccountRows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="rh-table-person">
                          <strong>{row.email}</strong>
                          <span>
                            Quota date: {row.quotaDate}
                          </span>
                        </div>
                      </td>
                      <td className="rh-mono">
                        <strong>
                          {row.usedToday} / {row.limit}
                        </strong>
                      </td>
                      <td className="rh-mono">{row.remainingToday}</td>
                      <td className="rh-mono">
                        {row.totalMatched} ({row.distinctEmails} email
                        {row.distinctEmails === 1 ? "" : "s"})
                      </td>
                      <td>
                        {row.flags.length === 0 ? (
                          <span className="status-pill status-pill--paid">
                            Normal
                          </span>
                        ) : (
                          <div className="rh-inline-pills">
                            {row.flags.map((flag) => (
                              <span
                                key={flag}
                                className="status-pill status-pill--pending"
                              >
                                {flag}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
