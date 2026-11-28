export type Envelope<T> = { ok: boolean; data?: T; error?: { code: string; message?: string }; metadata?: unknown };

export class InfraiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
}

export class InfraiClient {
  private key: string;
  private baseUrl = "https://api.infrai.cc";
  constructor(key: string) { this.key = key; }

  async request<T>(path: string, method: "POST", body: Record<string, unknown>, attempt = 0): Promise<T> {
    const requestHeaders: Record<string, string> = { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" };
    if (typeof body.idempotency_key === "string") requestHeaders["Idempotency-Key"] = body.idempotency_key;
    const response = await fetch(`${this.baseUrl}${path}`, { method, headers: requestHeaders, body: JSON.stringify(Object.fromEntries(Object.entries(body).filter(([key]) => key !== "idempotency_key"))) });
    const envelope = await response.json() as Envelope<T>;
    if (!envelope.ok) {
      const error = envelope.error ?? { code: "REQUEST_REJECTED", message: "The request was rejected" };
      if (response.status === 429 && attempt < 3) {
        const retryAfter = Number(response.headers.get("Retry-After") ?? 0);
        const delay = retryAfter > 0 ? retryAfter * 1000 : 250 * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, delay));
        return this.request(path, method, body, attempt + 1);
      }
      throw new InfraiError(error.code, error.message ?? error.code, response.status);
    }
    if (response.status >= 500) throw new InfraiError("UPSTREAM_REJECTED", "The upstream request could not be completed", response.status);
    return envelope.data as T;
  }

  async sendMagicLink(to: string, link: string, idempotency_key: string) {
    return this.request<{ message_id: string }>("/v1/email/send", "POST", { to, subject: "Your marketplace sign-in link", html: `<p>Sign in: <a href="${link}">${link}</a></p>`, idempotency_key });
  }

  async createSession(user_id: string) {
    return this.request<{ session_id: string }>("/v1/auth/session/create", "POST", { user_id, method: "magic_link", require_mfa: false });
  }
}
