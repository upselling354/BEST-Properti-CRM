import { auth } from "../firebase";

function readCsrfCookie(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)best_crm_ai_csrf=([^;]+)/);
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Authenticated CRM API fetch helper.
 * Automatically attaches:
 * - credentials: "include" (for HttpOnly AI session cookie when active)
 * - Authorization: Bearer <Firebase ID Token> (when auth.currentUser is signed in)
 * - X-CSRF-Token (double-submit CSRF cookie when present)
 * - X-Requested-With: BEST-CRM-UI (same-origin CSRF/intent header)
 */
export async function crmApiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (!headers.has("X-Requested-With")) {
    headers.set("X-Requested-With", "BEST-CRM-UI");
  }
  const csrf = readCsrfCookie();
  if (csrf && !headers.has("X-CSRF-Token")) {
    headers.set("X-CSRF-Token", csrf);
  }

  if (!headers.has("Authorization") && auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers.set("Authorization", `Bearer ${idToken}`);
      }
    } catch {
      // Proceed gracefully if token refresh fails transiently
    }
  }

  return fetch(input, {
    ...init,
    credentials: init.credentials ?? "include",
    headers,
  });
}
