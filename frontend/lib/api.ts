import {
  DASHBOARD_VIEW_KEY,
  isDashboardView,
  readStoredActorIds,
} from "@/lib/dashboard-view";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
const INTERNAL_API_SECRET = process.env.NEXT_PUBLIC_INTERNAL_API_SECRET?.trim() || "";

let activeActor: { id: string; role: string } | null = null;

/** Sync the active dashboard switcher actor so API requests carry verified actor headers. */
export function setApiActor(actor: { id: string; role: string } | null) {
  activeActor = actor;
}

function resolveActorHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (INTERNAL_API_SECRET) {
    headers["x-api-secret"] = INTERNAL_API_SECRET;
  }

  let actorId = activeActor?.id;
  let actorRole = activeActor?.role;

  if (!actorId && typeof window !== "undefined") {
    try {
      const storedView = window.localStorage.getItem(DASHBOARD_VIEW_KEY);
      const view = isDashboardView(storedView) ? storedView : "EMPLOYEE";
      const ids = readStoredActorIds();
      actorId = ids[view];
      actorRole = view;
    } catch {
      // ignore storage errors
    }
  }

  if (actorId) headers["x-actor-user-id"] = actorId;
  if (actorRole) headers["x-actor-role"] = actorRole;
  return headers;
}

export type PaginatedResponse<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};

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

function timeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

async function request<T>(
  method: string,
  path: string,
  options?: {
    params?: Record<string, string | undefined>;
    body?: unknown;
    actorUserId?: string;
    timeoutMs?: number;
  },
): Promise<T> {
  const actorHeaders = resolveActorHeaders();
  if (options?.actorUserId) {
    actorHeaders["x-actor-user-id"] = options.actorUserId;
  }
  const response = await fetch(buildUrl(path, options?.params), {
    method,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...actorHeaders,
      ...(options?.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: timeoutSignal(options?.timeoutMs ?? 30_000),
  });

  if (!response.ok) {
    await parseError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function apiGet<T>(
  path: string,
  params?: Record<string, string | undefined>,
  options?: { actorUserId?: string },
) {
  return request<T>("GET", path, { params, actorUserId: options?.actorUserId });
}

export function apiPost<T>(path: string, body: unknown) {
  return request<T>("POST", path, { body });
}

/** Multipart POST (do not set Content-Type — browser sets the boundary). */
export async function apiPostFormData<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(buildUrl(path), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...resolveActorHeaders(),
    },
    body: formData,
    signal: timeoutSignal(60_000),
  });

  if (!response.ok) {
    await parseError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function apiPatch<T>(
  path: string,
  body: unknown,
  options?: { actorUserId?: string },
) {
  return request<T>("PATCH", path, { body, actorUserId: options?.actorUserId });
}

export function apiPut<T>(path: string, body: unknown) {
  return request<T>("PUT", path, { body });
}

export function apiDelete<T>(path: string, params?: Record<string, string | undefined>) {
  return request<T>("DELETE", path, { params });
}
