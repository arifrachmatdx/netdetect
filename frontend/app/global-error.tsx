"use client";

import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="id">
      <body className="min-h-screen antialiased" style={{ background: "#070b14", color: "#f1f5f9" }}>
        <main
          style={{
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            padding: "1.5rem",
            fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
          }}
        >
          <div style={{ maxWidth: "28rem", textAlign: "center" }}>
            <p
              style={{
                fontSize: "0.68rem",
                fontWeight: 700,
                letterSpacing: "0.22em",
                textTransform: "uppercase",
                color: "rgba(52, 211, 153, 0.9)",
                margin: 0,
              }}
            >
              NetDetect
            </p>
            <p
              aria-hidden
              style={{
                margin: "1rem 0 0",
                fontSize: "clamp(4rem, 18vw, 6.5rem)",
                fontWeight: 700,
                lineHeight: 1,
                letterSpacing: "-0.04em",
                background: "linear-gradient(180deg, rgba(148,163,184,0.35), rgba(148,163,184,0.06))",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
                fontFamily: '"JetBrains Mono", ui-monospace, monospace',
              }}
            >
              !
            </p>
            <h1 style={{ margin: "0.35rem 0 0", fontSize: "1.5rem", fontWeight: 700 }}>
              Ada gangguan sementara
            </h1>
            <p style={{ margin: "0.75rem 0 0", fontSize: "0.9rem", lineHeight: 1.55, color: "#94a3b8" }}>
              Aplikasi sempat tidak merespons dengan baik. Silakan coba muat ulang halaman.
            </p>
            <button
              type="button"
              onClick={reset}
              style={{
                marginTop: "1.75rem",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
                border: 0,
                borderRadius: "0.75rem",
                padding: "0.7rem 1.25rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                color: "#0f172a",
                cursor: "pointer",
                background: "linear-gradient(135deg, #34d399, #10b981 55%, #059669)",
                boxShadow: "0 4px 18px rgba(16, 185, 129, 0.3)",
              }}
            >
              Coba lagi
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
