import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import "./admin.css";

type AdminRole = "SUPER_ADMIN" | "MANAGER" | "SUPPORT";
type ApiStatus = { status: string; database: { status: string; connected: boolean } };

export function AdminConsole({
  token,
  role,
  onLogout,
  onUnauthorized,
}: {
  token: string;
  role: AdminRole;
  onLogout: () => void;
  onUnauthorized: () => void;
}) {
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [error, setError] = useState("");
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let active = true;
    void api("/admin/reports?limit=1", {}, token)
      .then(() => {
        if (!active) return;
        setAuthorized(true);
        return api<ApiStatus>("/public/status").then((result) => {
          if (active) setStatus(result);
        });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ApiError && ["UNAUTHENTICATED", "INVALID_TOKEN", "FORBIDDEN"].includes(cause.code || "")) {
          onUnauthorized();
          return;
        }
        setError(cause instanceof Error ? cause.message : "Could not verify staff access.");
      });
    return () => {
      active = false;
    };
  }, [token, onUnauthorized]);

  const statusText = error || (status ? `${status.status}; database ${status.database.status}` : "Checking…");

  return (
    <div className="admin-console">
      <main>
        <div className="admin-console-heading">
          <div>
            <span>Lovely Friendship Club</span>
            <h1>Staff console is prepared for Phase 2.</h1>
          </div>
          <div className="admin-console-actions">
            <span className="admin-role">{role.replace("_", " ")}</span>
            <button type="button" onClick={onLogout}>Sign out</button>
          </div>
        </div>
        <p>The protected API supports Super Admin, Manager and Support roles. This build does not yet include moderation, payment or chat controls.</p>
        <p className="api-status" role={error ? "alert" : "status"}>
          {authorized ? `API status: ${statusText}` : `Admin access: ${error || "Verifying staff permissions…"}`}
        </p>
      </main>
    </div>
  );
}
