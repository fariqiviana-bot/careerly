"use client";

import React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, -apple-system, sans-serif",
          background: "#f8fafc",
          color: "#0f172a",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "16px",
            padding: "28px",
            textAlign: "center",
            boxShadow: "0 4px 20px rgba(15,23,42,0.06)",
          }}
        >
          <h1 style={{ fontSize: "18px", margin: "0 0 8px" }}>Farnavi encountered an error</h1>
          <p style={{ fontSize: "14px", color: "#475569", margin: "0 0 20px", lineHeight: 1.5 }}>
            Please refresh to recover your workspace. Your saved documents are preserved on the server.
          </p>
          {error?.digest && (
            <p style={{ fontSize: "11px", color: "#64748b", fontFamily: "monospace", marginBottom: "16px" }}>
              Ref: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              background: "#0f172a",
              color: "#ffffff",
              border: "none",
              borderRadius: "999px",
              padding: "10px 20px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}