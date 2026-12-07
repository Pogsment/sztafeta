"use client";

/** Last-resort error page, used when the root layout itself fails. */
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="pl">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f8f6f1", color: "#2a2a2d", margin: 0 }}>
        <main style={{ maxWidth: 420, margin: "15vh auto", padding: 16, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, fontWeight: 600 }}>Sztafeta chwilowo nie działa</h1>
          <p style={{ color: "#5f5d59", fontSize: 14 }}>Spróbuj ponownie za chwilę.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ marginTop: 16, padding: "8px 14px", borderRadius: 6, border: "1px solid #4f46e5", background: "#4f46e5", color: "#fff" }}
          >
            Spróbuj ponownie
          </button>
        </main>
      </body>
    </html>
  );
}
