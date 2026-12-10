import { api, ApiError, getCsrfToken, readCsrfCookie, setCsrfToken } from "../api/client";
import { IDLE_HEADER, markActivity } from "../api/idle";
import { mockServer } from "../test/fetch";

const SERVER = "https://136-144-201-99.sslip.io";

afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

describe("readCsrfCookie", () => {
  it("birden çok çerez içinden csrftoken değerini okur", () => {
    expect(readCsrfCookie("csrftoken=abc123; expires=Thu, 09 Dec 2027 10:00:00 GMT; Path=/")).toBe(
      "abc123",
    );
    expect(
      readCsrfCookie("sessionid=s1; HttpOnly; Path=/, csrftoken=xyz; Path=/; SameSite=Lax"),
    ).toBe("xyz");
  });

  it("çerez yoksa null döner", () => {
    expect(readCsrfCookie(null)).toBeNull();
    expect(readCsrfCookie("sessionid=s1; Path=/")).toBeNull();
    expect(readCsrfCookie("xcsrftoken=nope")).toBeNull();
  });
});

describe("api", () => {
  it("sunucu adresine Origin, Referer ve hareketsizlik başlığıyla istek atar", async () => {
    markActivity();
    const { calls } = mockServer({ "GET /auth/me/": { status: 200, body: { id: 1 } } });
    await api.get("/auth/me/", { page: 2, skip: undefined });
    expect(calls[0].url).toBe(`${SERVER}/api/v1/auth/me/?page=2`);
    expect(calls[0].headers.Origin).toBe(SERVER);
    expect(calls[0].headers.Referer).toBe(`${SERVER}/`);
    expect(calls[0].headers[IDLE_HEADER]).toBe("0");
    expect(calls[0].headers["X-CSRFToken"]).toBeUndefined();
  });

  it("Set-Cookie'deki CSRF değerini saklar ve yazma isteğinde gönderir", async () => {
    const { calls } = mockServer({
      "GET /auth/csrf/": { status: 204, setCookie: "csrftoken=tok1; Path=/; SameSite=Lax" },
      "POST /auth/logout/": { status: 204 },
    });
    await api.get("/auth/csrf/");
    expect(getCsrfToken()).toBe("tok1");
    await api.post("/auth/logout/");
    expect(calls[1].headers["X-CSRFToken"]).toBe("tok1");
    expect(calls[1].headers["Content-Type"]).toBe("application/json");
  });

  it("csrf_failed yanıtında çerezi yeniler ve isteği bir kez tekrarlar", async () => {
    setCsrfToken("eski");
    const { calls } = mockServer({
      "POST /workflow/tasks/5/claim/": [
        { status: 403, body: { code: "csrf_failed", detail: "CSRF" } },
        { status: 200, body: { id: 5 } },
      ],
      "GET /auth/csrf/": { status: 204, setCookie: "csrftoken=yeni; Path=/" },
    });
    await expect(api.post("/workflow/tasks/5/claim/")).resolves.toEqual({ id: 5 });
    expect(calls.map((c) => c.method + " " + c.url.split("/api/v1")[1])).toEqual([
      "POST /workflow/tasks/5/claim/",
      "GET /auth/csrf/",
      "POST /workflow/tasks/5/claim/",
    ]);
    expect(calls[2].headers["X-CSRFToken"]).toBe("yeni");
  });

  it("iş kuralı hatasında kodu ve Türkçe mesajı taşır", async () => {
    mockServer({
      "POST /auth/login/": {
        status: 400,
        body: { code: "invalid_credentials", detail: "Kullanıcı adı ya da şifre hatalı." },
      },
    });
    const error = await api.post("/auth/login/", {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(400);
    expect((error as ApiError).code).toBe("invalid_credentials");
    expect((error as ApiError).message).toBe("Kullanıcı adı ya da şifre hatalı.");
  });

  it("ağ hatasında bağlantı mesajı verir", async () => {
    mockServer({ "GET /auth/me/": new TypeError("Network request failed") });
    await expect(api.get("/auth/me/")).rejects.toMatchObject({
      status: 0,
      code: "network_error",
      message: "Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.",
    });
  });

  it("gövdesiz hata yanıtında genel mesaj verir", async () => {
    mockServer({ "GET /auth/me/": { status: 502 } });
    await expect(api.get("/auth/me/")).rejects.toMatchObject({
      status: 502,
      message: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.",
    });
  });
});
