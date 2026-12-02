"use client";

/**
 * Last-resort boundary for errors in the root layout. It replaces the whole
 * document, so it cannot rely on the root layout's CSS or providers.
 */
export default function GlobalError({ error, reset }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#f6f8fb",
          color: "#0b1433",
        }}
      >
        <div style={{ textAlign: "center", padding: 24, maxWidth: 420 }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>PaySure is temporarily unavailable</h1>
          <p style={{ color: "#5b6478", fontSize: 14, lineHeight: 1.5 }}>
            A critical error occurred. Please try again in a moment.
          </p>
          {error?.digest && (
            <p style={{ fontFamily: "monospace", fontSize: 12, color: "#5b6478" }}>
              Reference: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: 16,
              padding: "10px 18px",
              borderRadius: 8,
              border: 0,
              background: "#14214d",
              color: "#fff",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
