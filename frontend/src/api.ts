let csrf = "";

/** An error with a readable message and, for forms, the message for each field. */
export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string> = {}) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const { method = "GET", body } = options;
  const isFile = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      headers: {
        ...(method !== "GET" && { "X-CSRFToken": csrf }),
        ...(body !== undefined && !isFile && { "Content-Type": "application/json" }),
      },
      body: isFile ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (data && typeof data === "object" && "csrf" in data) csrf = data.csrf as string;
  if (!response.ok) {
    if (response.status === 429) throw new ApiError("Too many tries. Wait a minute, then try again.", 429);
    const fields: Record<string, string> = {};
    for (const [key, value] of Object.entries(data ?? {})) {
      fields[key] = Array.isArray(value) ? value.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join(" ") : String(value);
    }
    const message = fields.detail ?? (Object.keys(fields).length ? "Check the highlighted fields." : "Something went wrong on the server. Try again.");
    throw new ApiError(message, response.status, fields);
  }
  return data as T;
}