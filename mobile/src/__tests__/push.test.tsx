import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import App from "../App";
import { setCsrfToken } from "../api/client";
import type { CurrentUser } from "../api/types";
import { APP_VERSION } from "../config";
import { mockServer } from "../test/fetch";

interface PushMock {
  granted: boolean;
  canAskAgain: boolean;
  askAnswer: boolean;
  token: string;
  tokenError: string | null;
  lastResponse: unknown;
  tapListeners: ((response: unknown) => void)[];
  tokenListeners: ((token: { data: string }) => void)[];
  asked: number;
  reset: () => void;
}

const push = (globalThis as unknown as { __push: PushMock }).__push;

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

const security = {
  otp_enabled: false,
  otp_required: false,
  recovery_codes_remaining: 0,
  field_device: false,
  idle_timeout_seconds: 1800,
  password_help: [],
};

const empty = { status: 200, body: { count: 0, next: null, previous: null, results: [] } };

function routes(extra: Record<string, unknown> = {}) {
  return {
    "GET /auth/csrf/": { status: 204, setCookie: "csrftoken=tok; Path=/" },
    "GET /auth/me/": { status: 200, body: staff },
    "GET /auth/security/": { status: 200, body: security },
    "GET /workflow/notifications/unread-count/": { status: 200, body: { count: 0 } },
    "GET /workflow/tasks/": empty,
    "GET /workflow/notifications/": empty,
    "POST /workflow/push-devices/": { status: 201, body: { registered: true } },
    "POST /workflow/push-devices/unregister/": { status: 200, body: { deleted: 1 } },
    "POST /auth/logout/": { status: 204 },
    ...extra,
  } as Parameters<typeof mockServer>[0];
}

function tap(data: Record<string, string>) {
  return { notification: { request: { content: { data } } } };
}

beforeEach(async () => {
  push.reset();
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

it("girişte izin ister ve cihazı kaydeder; çıkışta kaydı oturum kapanmadan siler", async () => {
  push.canAskAgain = true;
  const { calls } = mockServer(routes());
  await render(<App />);

  await waitFor(() =>
    expect(calls.some((c) => c.url.endsWith("/workflow/push-devices/"))).toBe(true),
  );
  expect(push.asked).toBe(1);
  const registered = calls.find((c) => c.url.endsWith("/workflow/push-devices/"))!;
  expect(registered.body).toEqual({
    token: "fcm-jeton",
    platform: "android",
    app_version: APP_VERSION,
  });

  await fireEvent.press(screen.getByTestId("nav-account"));
  await fireEvent.press(await screen.findByTestId("logout"));
  expect(await screen.findByTestId("username")).toBeTruthy();
  const order = calls
    .map((c) => c.url.replace(/^.*\/api\/v1/, ""))
    .filter((u) => u === "/workflow/push-devices/unregister/" || u === "/auth/logout/");
  expect(order).toEqual(["/workflow/push-devices/unregister/", "/auth/logout/"]);
  expect(calls.find((c) => c.url.endsWith("/unregister/"))!.body).toEqual({ token: "fcm-jeton" });
});

it("Hesabım'dan kapatılan bildirim bir daha sorulmaz, yeniden açılabilir", async () => {
  push.granted = true;
  push.canAskAgain = true;
  const { calls } = mockServer(routes());
  await render(<App />);
  await fireEvent.press(await screen.findByTestId("nav-account"));

  await waitFor(() => expect(screen.getByTestId("push-toggle")).toBeTruthy());
  expect(screen.getByText("Bildirimleri kapat")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("push-toggle"));
  expect(await screen.findByText("Bildirimleri aç")).toBeTruthy();
  expect(calls.filter((c) => c.url.endsWith("/unregister/"))).toHaveLength(1);
  expect(await AsyncStorage.getItem("bildirim.kapali")).toBe("1");

  await fireEvent.press(screen.getByTestId("push-toggle"));
  expect(await screen.findByText("Bildirimleri kapat")).toBeTruthy();
  expect(calls.filter((c) => c.url.endsWith("/workflow/push-devices/"))).toHaveLength(2);
  expect(await AsyncStorage.getItem("bildirim.kapali")).toBeNull();
});

it("kapalı tercihle girişte cihaz kaydedilmez", async () => {
  push.granted = true;
  await AsyncStorage.setItem("bildirim.kapali", "1");
  const { calls } = mockServer(routes());
  await render(<App />);
  expect(await screen.findByText("Ayşe Yılmaz")).toBeTruthy();

  await fireEvent.press(screen.getByTestId("nav-account"));
  expect(await screen.findByText("Bildirimleri aç")).toBeTruthy();
  expect(calls.some((c) => c.url.includes("/push-devices/"))).toBe(false);
});

it("izin verilmediyse cihaz ayarlarına yönlendirir", async () => {
  mockServer(routes());
  await render(<App />);
  await fireEvent.press(await screen.findByTestId("nav-account"));

  expect(await screen.findByTestId("push-settings")).toBeTruthy();
  expect(screen.getByTestId("push-state").props.children).toContain("izni verilmedi");
});

it("Firebase yapılandırması olmayan sürümde kullanılamaz der", async () => {
  push.granted = true;
  push.tokenError = "Default FirebaseApp is not initialized";
  const { calls } = mockServer(routes());
  await render(<App />);
  await fireEvent.press(await screen.findByTestId("nav-account"));
  await fireEvent.press(await screen.findByTestId("push-toggle"));

  expect(await screen.findByText("Anlık bildirim bu sürümde kullanılamıyor.")).toBeTruthy();
  expect(calls.some((c) => c.url.includes("/push-devices/"))).toBe(false);
});

it("bildirime dokununca görevi ya da bildirim listesini açar", async () => {
  push.lastResponse = tap({ notification_id: "5", task_id: "11" });
  mockServer(routes());
  await render(<App />);
  expect(await screen.findByText("Görevlerim")).toBeTruthy();

  await act(async () => {
    push.tapListeners.forEach((listener) => listener(tap({ notification_id: "6", task_id: "" })));
  });
  expect(await screen.findByText("Bildirim yok.")).toBeTruthy();
});
