"use client";

import { formatRupees } from "@/lib/pricing";

export interface TrendBucket {
  key: string;
  label: string;
  value: number;
  secondaryValue?: number;
}

export function RevenueBarChart({
  data,
  emptyLabel = "No revenue records in this date window yet.",
}: {
  data: TrendBucket[];
  emptyLabel?: string;
}) {
  if (data.length === 0) {
    return <p className="rh-chart-empty">{emptyLabel}</p>;
  }

  const maxVal = Math.max(100, ...data.map((d) => d.value));
  const width = 560;
  const height = 188;
  const padX = 16;
  const padTop = 18;
  const padBottom = 28;
  const plotHeight = height - padTop - padBottom;
  const slotWidth = (width - padX * 2) / data.length;
  const barWidth = Math.min(28, Math.max(8, slotWidth * 0.56));

  return (
    <div className="rh-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="rh-svg-chart"
        role="img"
        aria-label="Revenue trend chart"
      >
        {[0.25, 0.5, 0.75, 1].map((step) => {
          const y = padTop + plotHeight * (1 - step);
          return (
            <line
              key={step}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="rgba(15, 23, 42, 0.08)"
              strokeDasharray="3 3"
            />
          );
        })}

        {data.map((bucket, idx) => {
          const barH = Math.max(
            bucket.value > 0 ? 4 : 2,
            (bucket.value / maxVal) * plotHeight
          );
          const x = padX + idx * slotWidth + (slotWidth - barWidth) / 2;
          const y = padTop + plotHeight - barH;
          const showLabel =
            data.length <= 10 ||
            idx === 0 ||
            idx === data.length - 1 ||
            idx % Math.ceil(data.length / 6) === 0;

          return (
            <g key={bucket.key}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={4}
                fill={bucket.value > 0 ? "#1F3A8A" : "rgba(15, 23, 42, 0.1)"}
              >
                <title>{`${bucket.label}: ${formatRupees(bucket.value)} (${bucket.secondaryValue ?? 0} paid)`}</title>
              </rect>
              {showLabel && (
                <text
                  x={x + barWidth / 2}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748B"
                >
                  {bucket.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function DualVolumeChart({
  data,
  emptyLabel = "No order or free-check activity in this window yet.",
}: {
  data: TrendBucket[];
  emptyLabel?: string;
}) {
  if (data.length === 0) {
    return <p className="rh-chart-empty">{emptyLabel}</p>;
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.value, d.secondaryValue ?? 0))
  );
  const width = 560;
  const height = 188;
  const padX = 16;
  const padTop = 18;
  const padBottom = 28;
  const plotHeight = height - padTop - padBottom;
  const slotWidth = (width - padX * 2) / data.length;
  const pairWidth = Math.min(28, Math.max(10, slotWidth * 0.65));
  const singleBar = Math.max(4, (pairWidth - 3) / 2);

  return (
    <div className="rh-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="rh-svg-chart"
        role="img"
        aria-label="Paid orders and free checks trend chart"
      >
        {[0.33, 0.66, 1].map((step) => {
          const y = padTop + plotHeight * (1 - step);
          return (
            <line
              key={step}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="rgba(15, 23, 42, 0.08)"
              strokeDasharray="3 3"
            />
          );
        })}

        {data.map((bucket, idx) => {
          const freeCount = bucket.value;
          const paidCount = bucket.secondaryValue ?? 0;
          const freeH = freeCount > 0 ? Math.max(4, (freeCount / maxVal) * plotHeight) : 2;
          const paidH = paidCount > 0 ? Math.max(4, (paidCount / maxVal) * plotHeight) : 2;
          const baseX = padX + idx * slotWidth + (slotWidth - pairWidth) / 2;
          const showLabel =
            data.length <= 10 ||
            idx === 0 ||
            idx === data.length - 1 ||
            idx % Math.ceil(data.length / 6) === 0;

          return (
            <g key={bucket.key}>
              <rect
                x={baseX}
                y={padTop + plotHeight - freeH}
                width={singleBar}
                height={freeH}
                rx={3}
                fill={freeCount > 0 ? "#0F766E" : "rgba(15, 23, 42, 0.08)"}
              >
                <title>{`${bucket.label}: ${freeCount} free checks`}</title>
              </rect>
              <rect
                x={baseX + singleBar + 3}
                y={padTop + plotHeight - paidH}
                width={singleBar}
                height={paidH}
                rx={3}
                fill={paidCount > 0 ? "#1F3A8A" : "rgba(15, 23, 42, 0.08)"}
              >
                <title>{`${bucket.label}: ${paidCount} orders`}</title>
              </rect>
              {showLabel && (
                <text
                  x={baseX + pairWidth / 2}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748B"
                >
                  {bucket.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="rh-chart-legend">
        <span>
          <i className="rh-legend-dot rh-legend-dot--teal" /> Free Checks
        </span>
        <span>
          <i className="rh-legend-dot rh-legend-dot--navy" /> Paid Orders Created
        </span>
      </div>
    </div>
  );
}

const TONE_FILL_CLASSES: Record<"navy" | "teal" | "amber" | "red", string> = {
  navy: "rh-breakdown-fill--navy",
  teal: "rh-breakdown-fill--teal",
  amber: "rh-breakdown-fill--amber",
  red: "rh-breakdown-fill--red",
};

export function HorizontalBreakdownBar({
  items,
}: {
  items: { label: string; valueText: string; ratio: number; tone?: "navy" | "teal" | "amber" | "red" }[];
}) {
  return (
    <div className="rh-breakdown-list">
      {items.map((item) => (
        <div key={item.label} className="rh-breakdown-item">
          <div className="rh-breakdown-item__head">
            <span>{item.label}</span>
            <strong>{item.valueText}</strong>
          </div>
          <div className="rh-breakdown-track">
            <div
              className={`rh-breakdown-fill ${TONE_FILL_CLASSES[item.tone ?? "navy"]}`}
              style={{ width: `${Math.min(100, Math.max(item.ratio > 0 ? 3 : 0, Math.round(item.ratio * 100)))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
