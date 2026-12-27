const apiBase = import.meta.env.VITE_API_URL || "/api/v1";
let csrfToken = "";

export class ApiError extends Error {
  constructor(message: string, public code?: string, public details?: Record<string, unknown>) { super(message); }
}

async function csrf(): Promise<string> {
  if (csrfToken) return csrfToken;
  const response = await fetch(`${apiBase}/auth/csrf`, { credentials: "include" });
  if (!response.ok) throw new ApiError("Could not establish a secure session.");
  const data = await response.json() as { csrfToken: string }; csrfToken = data.csrfToken; return csrfToken;
}

export async function api<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const method = options.method || "GET";
  const stateChanging = !["GET", "HEAD"].includes(method.toUpperCase());
  const headers = new Headers(options.headers);
  if (stateChanging) headers.set("X-CSRF-Token", await csrf());
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  let response: Response;
  try { response = await fetch(`${apiBase}${path}`, { ...options, headers, credentials: "include" }); } catch { throw new ApiError("We could not reach the service. Please try again shortly.", "NETWORK_ERROR"); }
  const data = await response.json().catch(() => ({})) as { error?: string; code?: string; details?: Record<string, unknown> } & T;
  if (!response.ok) throw new ApiError(data.error || "Something went wrong.", data.code, data.details);
  return data;
}
