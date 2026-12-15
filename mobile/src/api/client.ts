// /api/v1 istemcisi: Django oturumu + CSRF (web ile aynı kimlik doğrulama).
//
// - Oturum çerezi Android'in çerez deposunda tutulur (web görünümüyle ortak).
// - CSRF: sunucu `csrftoken` çerezini Set-Cookie ile gönderir; değer bellekte tutulup yazma
//   isteklerinde `X-CSRFToken` başlığına konur. HTTPS'te Django köken denetimi yapar: `Origin` ve
//   `Referer` sunucu adresidir.
// - Her istek hareketsizlik süresini bildirir (idle.ts).
import { API_BASE, SERVER_URL } from "../config";
import { t } from "../strings";
import { IDLE_HEADER, idleSeconds } from "./idle";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly data: unknown;

  constructor(status: number, code: string, message: string, data: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

let csrfToken = "";

export function getCsrfToken(): string {
  return csrfToken;
}

export function setCsrfToken(token: string): void {
  csrfToken = token;
}

/** Set-Cookie başlığından (birden çok çerez virgülle birleşmiş olabilir) `csrftoken` değeri. */
export function readCsrfCookie(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /(?:^|[\s,;])csrftoken=([^;,\s]*)/.exec(header);
  return match ? match[1] : null;
}

type Scalar = string | number | boolean;
/** Dizi değer anahtarı tekrarlar (`status=A&status=B`, django-filter çoklu seçim). */
type Params = Record<string, Scalar | Scalar[] | undefined>;

function buildUrl(path: string, params?: Params): string {
  const query = Object.entries(params ?? {})
    .flatMap(([key, value]) =>
      value === undefined ? [] : (Array.isArray(value) ? value : [value]).map((v) => [key, v]),
    )
    .map(
      ([key, value]) => `${encodeURIComponent(String(key))}=${encodeURIComponent(String(value))}`,
    )
    .join("&");
  return `${API_BASE}${path}${query ? `?${query}` : ""}`;
}

interface RequestOptions {
  params?: Params;
  body?: unknown;
  /** Çok parçalı form (dosya yükleme); Content-Type'ı fetch sınır değeriyle koyar. */
  form?: FormData;
  /** Başarılı yanıt düz metin (ZPL etiket); hata yanıtı yine JSON okunur. */
  text?: boolean;
}

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  options: RequestOptions = {},
  retried = false,
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: options.text ? "text/plain, application/json" : "application/json",
    Origin: SERVER_URL,
    Referer: `${SERVER_URL}/`,
    [IDLE_HEADER]: String(idleSeconds()),
  };
  if (method !== "GET") {
    if (!options.form) headers["Content-Type"] = "application/json";
    if (csrfToken) headers["X-CSRFToken"] = csrfToken;
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      headers,
      credentials: "include",
      body: options.form
        ? options.form
        : method === "GET" || options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, "network_error", t.common.networkError);
  }

  const token = readCsrfCookie(response.headers.get("set-cookie"));
  if (token) csrfToken = token;

  if (response.status === 204) return undefined as T;
  if (options.text && response.ok) return (await response.text()) as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const body = (data && typeof data === "object" ? data : {}) as {
      code?: unknown;
      detail?: unknown;
    };
    const code = typeof body.code === "string" ? body.code : "";
    // CSRF çerezi yoksa ya da eskidiyse yenilenir ve istek bir kez tekrarlanır.
    if (response.status === 403 && code === "csrf_failed" && !retried) {
      await request<void>("GET", "/auth/csrf/");
      return request<T>(method, path, options, true);
    }
    const message = typeof body.detail === "string" ? body.detail : t.common.unexpectedError;
    throw new ApiError(response.status, code, message, data);
  }
  return data as T;
}

/** Dosya yanıtı (Excel / PDF): içerik, sunucunun verdiği ad ve tür. 202 ise gövde JSON'dur
 * (arka planda hazırlanan rapor işi). */
export type FileResponse =
  | { kind: "file"; bytes: ArrayBuffer; fileName: string; contentType: string }
  | { kind: "json"; status: number; data: unknown };

function fileNameFrom(disposition: string | null, fallback: string): string {
  const encoded = disposition ? /filename\*=UTF-8''([^;]+)/i.exec(disposition) : null;
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1]);
    } catch {
      // Bozuk kodlama: düz ada bakılır.
    }
  }
  const plain = disposition ? /filename="?([^";]+)"?/i.exec(disposition) : null;
  return plain ? plain[1] : fallback;
}

/** Dosya indirir (GET ya da POST). Hata yanıtı JSON okunur, `ApiError` fırlatılır. */
async function requestFile(
  method: "GET" | "POST",
  path: string,
  options: { params?: Params; body?: unknown; fallbackName: string },
  retried = false,
): Promise<FileResponse> {
  const headers: Record<string, string> = {
    Accept: "*/*",
    Origin: SERVER_URL,
    Referer: `${SERVER_URL}/`,
    [IDLE_HEADER]: String(idleSeconds()),
  };
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    if (csrfToken) headers["X-CSRFToken"] = csrfToken;
  }
  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      headers,
      credentials: "include",
      body: method === "GET" ? undefined : JSON.stringify(options.body ?? {}),
    });
  } catch {
    throw new ApiError(0, "network_error", t.common.networkError);
  }
  const token = readCsrfCookie(response.headers.get("set-cookie"));
  if (token) csrfToken = token;
  const contentType = response.headers.get("content-type") ?? "";
  if (response.ok && !contentType.includes("application/json")) {
    return {
      kind: "file",
      bytes: await response.arrayBuffer(),
      fileName: fileNameFrom(response.headers.get("content-disposition"), options.fallbackName),
      contentType: contentType.split(";")[0].trim(),
    };
  }
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) return { kind: "json", status: response.status, data };
  const body = (data && typeof data === "object" ? data : {}) as {
    code?: unknown;
    detail?: unknown;
  };
  const code = typeof body.code === "string" ? body.code : "";
  if (response.status === 403 && code === "csrf_failed" && !retried) {
    await request<void>("GET", "/auth/csrf/");
    return requestFile(method, path, options, true);
  }
  const message = typeof body.detail === "string" ? body.detail : t.common.unexpectedError;
  throw new ApiError(response.status, code, message, data);
}

export const api = {
  get: <T>(path: string, params?: Params) => request<T>("GET", path, { params }),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, { body }),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, { body }),
  delete: (path: string) => request<void>("DELETE", path, {}),
  text: (path: string, params?: Params) => request<string>("GET", path, { params, text: true }),
  upload: <T>(path: string, form: FormData) => request<T>("POST", path, { form }),
  file: (path: string, fallbackName: string, params?: Params) =>
    requestFile("GET", path, { params, fallbackName }),
  postFile: (path: string, fallbackName: string, body?: unknown) =>
    requestFile("POST", path, { body, fallbackName }),
};

/** Kullanıcıya gösterilecek Türkçe hata metni. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : t.common.unexpectedError;
}

export function isUnauthenticated(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export function isSessionExpired(error: unknown): boolean {
  return isUnauthenticated(error) && (error as ApiError).code === "session_expired";
}
