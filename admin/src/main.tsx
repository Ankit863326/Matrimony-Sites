import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type ApiStatus = { status: string; database: { status: string; connected: boolean } };

function App() {
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/v1/public/status")
      .then(async (response) => {
        if (!response.ok) throw new Error(`API status returned HTTP ${response.status}.`);
        return response.json() as Promise<ApiStatus>;
      })
      .then((result) => { if (active) setStatus(result); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load API status."); });
    return () => { active = false; };
  }, []);

  return <main>
    <span>Lovely Friendship Club</span>
    <h1>Staff console is prepared for Phase 2.</h1>
    <p>The protected API supports Super Admin, Manager and Support roles. This build does not yet include moderation, payment or chat controls.</p>
    <p className="api-status" role={error ? "alert" : "status"}>API status: {error || (status ? `${status.status}; database ${status.database.status}` : "Checking…")}</p>
  </main>;
}

createRoot(document.getElementById("root")!).render(<App/>);
