import { ImageResponse } from "next/og";

export const alt =
  "ResumeHelp — ATS-friendly resume writing and free resume checker for Indian college students and freshers";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FAFAFB",
          color: "#0F172A",
          padding: "56px 64px",
          borderTop: "12px solid #1F3A8A",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "10px",
                backgroundColor: "#1F3A8A",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                fontWeight: 700,
              }}
            >
              R
            </div>
            <span style={{ fontSize: "30px", fontWeight: 700 }}>ResumeHelp</span>
          </div>

          <div
            style={{
              backgroundColor: "#ECFDF5",
              color: "#0B5C56",
              border: "1px solid rgba(15, 118, 110, 0.25)",
              borderRadius: "8px",
              padding: "10px 18px",
              fontSize: "20px",
              fontWeight: 600,
            }}
          >
            resumehelp.in - India
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              color: "#0F172A",
              maxWidth: "980px",
            }}
          >
            ATS-Friendly Resume Writing &amp; Free Resume Checker
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#475569",
              maxWidth: "900px",
            }}
          >
            Built for Indian college students and freshers. Instant 5-category
            readiness score or personally reviewed resumes in PDF and Word.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: "24px",
            borderTop: "1px solid rgba(15, 23, 42, 0.14)",
            fontSize: "24px",
            color: "#1F3A8A",
            fontWeight: 600,
          }}
        >
          <span>Free Resume Check Rs. 0 | Student Standard Rs. 249 | Premium Rs. 699</span>
          <span style={{ color: "#0F766E" }}>Delivered online across India</span>
        </div>
      </div>
    ),
    size
  );
}
