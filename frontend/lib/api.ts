const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export class ApiError extends Error {
  status: number;
  errors?: unknown;

  constructor(status: number, message: string, errors?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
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
  let errors: unknown;
  try {
    const body = (await response.json()) as {
      message?: string | string[] | { message?: string; errors?: unknown };
      errors?: unknown;
    };
    if (Array.isArray(body.message)) message = body.message.join(", ");
    else if (typeof body.message === "string") message = body.message;
    else if (body.message && typeof body.message === "object") {
      if (typeof body.message.message === "string") message = body.message.message;
      if (body.message.errors !== undefined) errors = body.message.errors;
    }
    if (body.errors !== undefined) errors = body.errors;
  } catch {
    // keep fallback message
  }
  throw new ApiError(response.status, message, errors);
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

/** Multipart POST (do not set Content-Type — browser sets the boundary). */
export async function apiPostFormData<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(buildUrl(path), {
    method: "POST",
    headers: { Accept: "application/json" },
    body: formData,
  });

  if (!response.ok) {
    await parseError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function apiPatch<T>(path: string, body: unknown) {
  return request<T>("PATCH", path, { body });
}

export function apiPut<T>(path: string, body: unknown) {
  return request<T>("PUT", path, { body });
}

export function apiDelete<T>(path: string, params?: Record<string, string | undefined>) {
  return request<T>("DELETE", path, { params });
}
