"use client";

import { useMemo, useState } from "react";
import {
  downloadCsvFile,
  formatCompactDate,
  getInitials,
  getShortId,
  parseAiCheckNotes,
  STATUS_LABELS,
  type AdminSectionId,
  type CustomerProfile,
} from "@/lib/admin-types";
import { formatRupees, getPlanLabel } from "@/lib/pricing";

type CustomerSegment = "all" | "paid" | "converted" | "free_only" | "repeat";

interface AdminCustomersSectionProps {
  customers: CustomerProfile[];
  onNavigateRecord: (
    section: AdminSectionId,
    opts: { selectedOrderId?: string; selectedCheckId?: string }
  ) => void;
}

export function AdminCustomersSection({
  customers,
  onNavigateRecord,
}: AdminCustomersSectionProps) {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<CustomerSegment>("all");
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);

  const segmentCounts = useMemo(() => {
    let paid = 0;
    let converted = 0;
    let freeOnly = 0;
    let repeat = 0;
    for (const c of customers) {
      if (c.paidOrdersCount > 0) paid += 1;
      if (c.isConverted) converted += 1;
      if (c.orders.length === 0 && c.freeChecksCount > 0) freeOnly += 1;
      if (c.orders.length + c.freeChecksCount > 1) repeat += 1;
    }
    return { paid, converted, freeOnly, repeat };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (segment === "paid" && c.paidOrdersCount === 0) return false;
      if (segment === "converted" && !c.isConverted) return false;
      if (segment === "free_only" && (c.orders.length > 0 || c.freeChecksCount === 0)) {
        return false;
      }
      if (segment === "repeat" && c.orders.length + c.freeChecksCount <= 1) {
        return false;
      }
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.whatsappNumber.toLowerCase().includes(q) ||
        (c.collegeUniversity ?? "").toLowerCase().includes(q) ||
        c.targetRoles.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [customers, search, segment]);

  const selectedCustomer = useMemo(
    () => filtered.find((c) => c.email === selectedEmail) ?? null,
    [filtered, selectedEmail]
  );

  const handleExportCustomers = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `resumehelp-customers-${stamp}.csv`,
      [
        "Name",
        "Email",
        "WhatsApp",
        "College",
        "Degree",
        "Target Roles",
        "Paid Orders",
        "Free Checks",
        "Converted Free->Paid",
        "Total Spent (INR)",
        "Last Activity",
      ],
      filtered.map((c) => [
        c.fullName,
        c.email,
        c.whatsappNumber,
        c.collegeUniversity ?? "",
        c.degreeSpecialisation ?? "",
        c.targetRoles.join("; "),
        c.paidOrdersCount,
        c.freeChecksCount,
        c.isConverted ? "Yes" : "No",
        c.totalSpent,
        c.lastActivityAt,
      ])
    );
  };

  return (
    <div className="rh-section-stack">
      <div className="rh-card rh-filter-panel">
        <div className="rh-chips-bar">
          {(
            [
              { id: "all", label: `All Profiles (${customers.length})` },
              { id: "paid", label: `Paid Customers (${segmentCounts.paid})` },
              { id: "converted", label: `Free → Paid (${segmentCounts.converted})` },
              { id: "free_only", label: `Free Check Leads (${segmentCounts.freeOnly})` },
              { id: "repeat", label: `Repeat Activity (${segmentCounts.repeat})` },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`rh-chip${segment === chip.id ? " is-active" : ""}`}
              onClick={() => setSegment(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="rh-filter-grid rh-filter-grid--2">
          <div className="field">
            <label htmlFor="rh-customer-search" className="field__label">
              Search Customers
            </label>
            <input
              id="rh-customer-search"
              type="search"
              className="field__input"
              placeholder="Name, email, WhatsApp, college, or target role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="rh-filter-footer">
          <span className="rh-muted">
            Showing {filtered.length} of {customers.length} unique students
          </span>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={filtered.length === 0}
            onClick={handleExportCustomers}
          >
            Export Customers CSV
          </button>
        </div>
      </div>

      <div className={`rh-master-detail${selectedCustomer ? " has-drawer" : ""}`}>
        <div className="rh-card rh-table-card">
          {filtered.length === 0 ? (
            <div className="rh-empty-state">
              <h3>No customer profiles found</h3>
              <p className="rh-muted">Clear your search or choose another segment.</p>
            </div>
          ) : (
            <div className="rh-table-scroll">
              <table className="rh-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Target Role</th>
                    <th>Orders / Checks</th>
                    <th>Total Spent</th>
                    <th>Last Activity</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((customer) => (
                    <tr
                      key={customer.email}
                      className={
                        selectedCustomer?.email === customer.email
                          ? "is-selected"
                          : undefined
                      }
                      onClick={() => setSelectedEmail(customer.email)}
                    >
                      <td>
                        <div className="rh-table-person">
                          <strong>
                            {customer.fullName}{" "}
                            {customer.isConverted && (
                              <span className="rh-converted-badge">Converted</span>
                            )}
                          </strong>
                          <span>{customer.email}</span>
                        </div>
                      </td>
                      <td>{customer.targetRoles[0] ?? "—"}</td>
                      <td>
                        <div className="rh-inline-pills">
                          <span className="status-pill status-pill--neutral">
                            {customer.paidOrdersCount} paid
                          </span>
                          <span className="status-pill status-pill--new">
                            {customer.freeChecksCount} free
                          </span>
                        </div>
                      </td>
                      <td className="rh-mono">
                        <strong>{formatRupees(customer.totalSpent)}</strong>
                      </td>
                      <td className="rh-muted rh-nowrap">
                        {formatCompactDate(customer.lastActivityAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedCustomer && (
          <aside className="rh-card rh-drawer" aria-label="Customer Profile">
            <div className="rh-drawer__head">
              <div className="rh-drawer__identity">
                <span className="rh-avatar">{getInitials(selectedCustomer.fullName)}</span>
                <div>
                  <h2>{selectedCustomer.fullName}</h2>
                  <p className="rh-muted">{selectedCustomer.email}</p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setSelectedEmail(null)}
              >
                Close
              </button>
            </div>

            <div className="rh-drawer__badges">
              <span className="status-pill status-pill--amount">
                LTV: {formatRupees(selectedCustomer.totalSpent)}
              </span>
              {selectedCustomer.isConverted && (
                <span className="status-pill status-pill--paid">
                  Converted Free → Paid
                </span>
              )}
              {selectedCustomer.latestAiScore !== null && (
                <span className="status-pill status-pill--new">
                  Latest AI Score: {selectedCustomer.latestAiScore}/100
                </span>
              )}
            </div>

            <div className="rh-drawer__section">
              <h3>Profile &amp; Contact</h3>
              <div className="rh-kv-grid">
                <div>
                  <span>WhatsApp</span>
                  <strong>{selectedCustomer.whatsappNumber}</strong>
                </div>
                <div>
                  <span>Career Status</span>
                  <strong>{selectedCustomer.careerStatus ?? "From Free Check"}</strong>
                </div>
                <div>
                  <span>College</span>
                  <strong>{selectedCustomer.collegeUniversity ?? "Not shared yet"}</strong>
                </div>
                <div>
                  <span>Degree</span>
                  <strong>{selectedCustomer.degreeSpecialisation ?? "Not shared yet"}</strong>
                </div>
              </div>
            </div>

            <div className="rh-drawer__section">
              <h3>Order History ({selectedCustomer.orders.length})</h3>
              {selectedCustomer.orders.length === 0 ? (
                <p className="rh-muted">No paid orders yet.</p>
              ) : (
                <div className="rh-mini-list">
                  {selectedCustomer.orders.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      className="rh-mini-list__row"
                      onClick={() =>
                        onNavigateRecord("orders", { selectedOrderId: o.id })
                      }
                    >
                      <div>
                        <strong>
                          #{getShortId(o.id)} · {getPlanLabel(o.selected_plan)}
                        </strong>
                        <span>{formatCompactDate(o.created_at)}</span>
                      </div>
                      <div className="rh-mini-list__right">
                        <strong>{formatRupees(o.total_amount)}</strong>
                        <span className={`status-pill status-pill--${o.payment_status}`}>
                          {STATUS_LABELS[o.payment_status] ?? o.payment_status}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rh-drawer__section">
              <h3>Free Resume Checks ({selectedCustomer.checks.length})</h3>
              {selectedCustomer.checks.length === 0 ? (
                <p className="rh-muted">No free checks recorded.</p>
              ) : (
                <div className="rh-mini-list">
                  {selectedCustomer.checks.map((c) => {
                    const meta = parseAiCheckNotes(c.admin_notes);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className="rh-mini-list__row"
                        onClick={() =>
                          onNavigateRecord("free-checks", { selectedCheckId: c.id })
                        }
                      >
                        <div>
                          <strong>
                            #{getShortId(c.id)} · {c.target_job_role}
                          </strong>
                          <span>{formatCompactDate(c.created_at)}</span>
                        </div>
                        <div className="rh-mini-list__right">
                          {meta.score !== null && (
                            <span className="status-pill status-pill--new">
                              {meta.score}/100
                            </span>
                          )}
                          <span className={`status-pill status-pill--${c.feedback_status}`}>
                            {STATUS_LABELS[c.feedback_status] ?? c.feedback_status}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
