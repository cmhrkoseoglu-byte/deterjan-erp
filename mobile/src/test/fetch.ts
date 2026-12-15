// Test yardımcısı: sunucu yanıtı benzetimi ve fetch çağrılarının kaydı.
export interface FakeResponse {
  status: number;
  body?: unknown;
  setCookie?: string;
  /** Dosya yanıtı (Excel / PDF): içerik ve başlıklar (content-type, content-disposition). */
  file?: { content: string; type: string; name?: string };
}

export interface FetchCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function toResponse({ status, body, setCookie, file }: FakeResponse) {
  const headers: Record<string, string | null> = {
    "set-cookie": setCookie ?? null,
    "content-type": file ? file.type : "application/json",
    "content-disposition": file?.name ? `attachment; filename="${file.name}"` : null,
  };
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    arrayBuffer: async () => new TextEncoder().encode(file?.content ?? "").buffer,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body ?? "")),
    json: async () => {
      if (body === undefined) throw new Error("gövde yok");
      return body;
    },
  };
}

/**
 * `routes`: "METHOD /yol" → yanıt ya da sıradaki yanıtlar listesi. Eşleşmeyen istek testi düşürür.
 * Yol, /api/v1 sonrası ve sorgu dizgisi olmadan yazılır.
 */
export function mockServer(routes: Record<string, FakeResponse | FakeResponse[] | Error>) {
  const calls: FetchCall[] = [];
  const queues = new Map<string, FakeResponse[] | FakeResponse | Error>(Object.entries(routes));
  const spy = jest.spyOn(globalThis, "fetch").mockImplementation((async (
    input: string,
    init: { method?: string; headers?: Record<string, string>; body?: unknown } = {},
  ) => {
    const method = init.method ?? "GET";
    const path = String(input)
      .replace(/^https?:\/\/[^/]+\/api\/v1/, "")
      .split("?")[0];
    calls.push({
      url: String(input),
      method,
      headers: init.headers ?? {},
      // JSON gövde çözülür; çok parçalı form (FormData) olduğu gibi kaydedilir.
      body: typeof init.body === "string" ? JSON.parse(init.body) : init.body,
    });
    const key = `${method} ${path}`;
    const route = queues.get(key);
    if (route === undefined) throw new Error(`Beklenmeyen istek: ${key}`);
    if (route instanceof Error) throw route;
    if (Array.isArray(route)) {
      const next = route.length > 1 ? route.shift()! : route[0];
      return toResponse(next);
    }
    return toResponse(route);
  }) as unknown as typeof fetch);
  return { calls, spy };
}
