const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function buildUrl(path: string, params?: Record<string, string | undefined>) {
  const url = new URL(`${API_BASE}${path.startsWith("/") ? path : `/${path}`}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value) url.searchParams.set(key, value);
    }
  }
  return url.toString();
}

async function parseError(response: Response) {
  let message = `Request failed (${response.status})`;
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) message = body.message.join(", ");
    else if (body.message) message = body.message;
  } catch {
    // keep fallback message
  }
  throw new ApiError(response.status, message);
}

async function request<T>(
  method: string,
  path: string,
  options?: {
    params?: Record<string, string | undefined>;
    body?: unknown;
  },
): Promise<T> {
  const response = await fetch(buildUrl(path, options?.params), {
    method,
    headers: {
      Accept: "application/json",
      ...(options?.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    await parseError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function apiGet<T>(path: string, params?: Record<string, string | undefined>) {
  return request<T>("GET", path, { params });
}

export function apiPost<T>(path: string, body: unknown) {
  return request<T>("POST", path, { body });
}

export function apiPatch<T>(path: string, body: unknown) {
  return request<T>("PATCH", path, { body });
}

export function apiDelete<T>(path: string, params?: Record<string, string | undefined>) {
  return request<T>("DELETE", path, { params });
}
