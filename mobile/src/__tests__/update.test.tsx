import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AppState, Linking } from "react-native";
import App from "../App";
import { setCsrfToken } from "../api/client";
import type { CurrentUser } from "../api/types";
import { APP_VERSION, SERVER_URL } from "../config";
import { mockServer } from "../test/fetch";
import { CHECK_INTERVAL_MS, compareVersions, updateStatus } from "../update";

const staff: CurrentUser = {
  id: 7,
  username: "ayse",
  full_name: "Ayşe Yılmaz",
  email: "",
  roles: ["depo"],
  is_superuser: false,
  is_admin: false,
  access: {},
  account_type: "staff",
  otp_enabled: false,
  password_change_required: false,
  otp_setup_required: false,
};

const empty = { status: 200, body: { count: 0, next: null, previous: null, results: [] } };

function site(latest: string | null, min = APP_VERSION) {
  return {
    status: 200,
    body: {
      training_mode: false,
      mobile_app: latest
        ? { latest_version: latest, latest_version_code: 99, min_version: min }
        : null,
    },
  };
}

function routes(extra: Record<string, unknown> = {}) {
  return {
    "GET /auth/csrf/": { status: 204, setCookie: "csrftoken=tok; Path=/" },
    "GET /auth/me/": { status: 200, body: staff },
    "GET /auth/security/": {
      status: 200,
      body: {
        otp_enabled: false,
        otp_required: false,
        recovery_codes_remaining: 0,
        field_device: false,
        idle_timeout_seconds: 1800,
        password_help: [],
      },
    },
    "GET /workflow/notifications/unread-count/": { status: 200, body: { count: 0 } },
    "GET /workflow/tasks/": empty,
    "GET /workflow/notifications/": empty,
    "POST /workflow/push-devices/": { status: 201, body: { registered: true } },
    "POST /workflow/push-devices/unregister/": { status: 200, body: { deleted: 1 } },
    "POST /auth/logout/": { status: 204 },
    "POST /mobile-app/link/": {
      status: 200,
      body: { url: "/api/v1/mobile-app/download/?token=abc", expires_in: 600, version: "99.0.0" },
    },
    ...extra,
  } as Parameters<typeof mockServer>[0];
}

let openUrl: jest.SpyInstance;

beforeEach(() => {
  setCsrfToken("");
  openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  openUrl.mockClear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("sürüm karşılaştırma", () => {
  it("sayısal karşılaştırır", () => {
    expect(compareVersions("0.10.0", "0.9.9")).toBe(1);
    expect(compareVersions("0.9.0", "0.10.0")).toBe(-1);
    expect(compareVersions("1.0", "1.0.0")).toBe(0);
  });

  it("durumu belirler", () => {
    const info = { latest_version: "0.12.0", latest_version_code: 13, min_version: "0.10.0" };
    expect(updateStatus("0.12.0", info)).toBe("current");
    expect(updateStatus("0.11.0", info)).toBe("available");
    expect(updateStatus("0.9.5", info)).toBe("required");
    expect(updateStatus("0.9.5", null)).toBe("current");
  });
});

describe("güncelleme", () => {
  it("yeni sürüm varsa ana sayfada şerit çıkar ve bağlantı tarayıcıda açılır", async () => {
    const { calls } = mockServer(routes({ "GET /site/": site("99.0.0") }));
    await render(<App />);

    expect(await screen.findByText("Yeni sürüm var: 99.0.0")).toBeTruthy();
    fireEvent.press(screen.getByTestId("update-download"));

    await waitFor(() =>
      expect(openUrl).toHaveBeenCalledWith(`${SERVER_URL}/api/v1/mobile-app/download/?token=abc`),
    );
    expect(calls.some((c) => c.method === "POST" && c.url.endsWith("/mobile-app/link/"))).toBe(
      true,
    );
  });

  it("güncel uygulamada şerit yok, Hesabım güncel der", async () => {
    mockServer(routes({ "GET /site/": site(APP_VERSION) }));
    await render(<App />);

    await screen.findByText("Ayşe Yılmaz");
    expect(screen.queryByText(/Yeni sürüm var/)).toBeNull();
    await fireEvent.press(screen.getByTestId("nav-account"));
    expect(await screen.findByText("Uygulama güncel.")).toBeTruthy();
    expect(screen.getByText(`Kurulu sürüm: ${APP_VERSION}`)).toBeTruthy();
  });

  it("en düşük sürümün altında yalnız Güncelleme gerekli ekranı görünür", async () => {
    mockServer(routes({ "GET /site/": site("99.0.0", "99.0.0") }));
    await render(<App />);

    expect(await screen.findByText("Güncelleme gerekli")).toBeTruthy();
    expect(screen.queryByText("Ayşe Yılmaz")).toBeNull();
    expect(screen.queryByTestId("nav-account")).toBeNull();
    fireEvent.press(screen.getByTestId("update-required-download"));
    await waitFor(() => expect(openUrl).toHaveBeenCalled());
  });

  it("indirme bağlantısı alınamazsa hata gösterilir", async () => {
    mockServer(
      routes({
        "GET /site/": site("99.0.0"),
        "POST /mobile-app/link/": {
          status: 400,
          body: { code: "no_release", detail: "Henüz yayınlanmış bir uygulama sürümü yok." },
        },
      }),
    );
    await render(<App />);

    fireEvent.press(await screen.findByTestId("update-download"));
    expect(await screen.findByText("Henüz yayınlanmış bir uygulama sürümü yok.")).toBeTruthy();
    expect(openUrl).not.toHaveBeenCalled();
  });

  it("giriş ekranında desteklenmeyen sürüm uyarısı", async () => {
    mockServer(
      routes({
        "GET /site/": site("99.0.0", "99.0.0"),
        "GET /auth/me/": { status: 401, body: { code: "not_authenticated", detail: "x" } },
      }),
    );
    await render(<App />);

    expect(await screen.findByText(/Bu sürüm artık desteklenmiyor/)).toBeTruthy();
  });

  it("öne gelince en çok 10 dakikada bir yeniden bakar", async () => {
    const listeners: ((state: string) => void)[] = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation(((
      _type: string,
      listener: (state: string) => void,
    ) => {
      listeners.push(listener);
      return { remove: () => undefined };
    }) as unknown as typeof AppState.addEventListener);
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    const { calls } = mockServer(routes({ "GET /site/": site(APP_VERSION) }));
    await render(<App />);
    await screen.findByText("Ayşe Yılmaz");
    const siteCalls = () => calls.filter((c) => c.url.includes("/site/")).length;
    expect(siteCalls()).toBe(1);

    act(() => listeners.forEach((listener) => listener("active")));
    expect(siteCalls()).toBe(1);

    now.mockReturnValue(1_000_000 + CHECK_INTERVAL_MS);
    act(() => listeners.forEach((listener) => listener("active")));
    await waitFor(() => expect(siteCalls()).toBe(2));
  });
});
