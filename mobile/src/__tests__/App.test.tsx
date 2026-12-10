import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import App from "../App";
import { setCsrfToken } from "../api/client";
import type { CurrentUser } from "../api/types";
import { mockServer } from "../test/fetch";

jest.mock("react-native-webview", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    WebView: ({ source }: { source: { uri: string } }) => <Text>webview:{source.uri}</Text>,
  };
});

const staff: CurrentUser = {
  id: 7,
  username: "ayse",
  full_name: "Ayşe Yılmaz",
  email: "",
  roles: ["depo", "dolum"],
  is_superuser: false,
  is_admin: false,
  access: {},
  account_type: "staff",
  otp_enabled: false,
  password_change_required: false,
  otp_setup_required: false,
};

const notSignedIn = { status: 401, body: { code: "not_authenticated", detail: "Giriş yapın." } };
const csrf = { status: 204, setCookie: "csrftoken=tok; Path=/" };

const homeRoutes = {
  "GET /workflow/notifications/unread-count/": { status: 200, body: { count: 3 } },
  "GET /workflow/tasks/": {
    status: 200,
    body: {
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 11,
          title: "Mal kabul lotunu yerleştir",
          description: "",
          status: "OPEN",
          status_label: "Açık",
          priority: 3,
          priority_label: "Yüksek",
          due_at: null,
          assigned_role: "depo",
          assigned_user: null,
          claimed_by: null,
          related: { model: "inventory.lot", id: 4, repr: "L-2026-00004" },
          created_at: "2026-12-10T08:00:00+03:00",
          can_act: true,
        },
      ],
    },
  },
};

afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

async function fillLogin() {
  await fireEvent.changeText(await screen.findByTestId("username"), " ayse ");
  await fireEvent.changeText(screen.getByTestId("password"), "gizli-sifre");
  await fireEvent.press(screen.getByTestId("submit"));
}

it("oturum yoksa giriş ekranını, giriş sonrası görevleri gösterir", async () => {
  const { calls } = mockServer({
    "GET /auth/csrf/": csrf,
    "GET /auth/me/": notSignedIn,
    "POST /auth/login/": { status: 200, body: staff },
    ...homeRoutes,
  });
  await render(<App />);
  await fillLogin();

  expect(await screen.findByText("Ayşe Yılmaz")).toBeTruthy();
  expect(screen.getByText("Depo")).toBeTruthy();
  expect(screen.getByText("Dolum")).toBeTruthy();
  expect(await screen.findByText("3 okunmamış bildirim")).toBeTruthy();
  expect(screen.getByText("Mal kabul lotunu yerleştir")).toBeTruthy();

  const loginCall = calls.find((c) => c.url.endsWith("/auth/login/"))!;
  expect(loginCall.body).toEqual({ username: "ayse", password: "gizli-sifre" });
  expect(loginCall.headers["X-CSRFToken"]).toBe("tok");
  const tasksCall = calls.find((c) => c.url.includes("/workflow/tasks/"))!;
  expect(tasksCall.url).toContain("mine=true&open=true");
});

it("iki aşamalı doğrulamada kod alanını açar ve kodla yeniden gönderir", async () => {
  const { calls } = mockServer({
    "GET /auth/csrf/": csrf,
    "GET /auth/me/": notSignedIn,
    "POST /auth/login/": [
      { status: 400, body: { code: "otp_required", detail: "Doğrulama kodu gerekli." } },
      { status: 400, body: { code: "invalid_otp", detail: "Kod hatalı." } },
      { status: 200, body: staff },
    ],
    ...homeRoutes,
  });
  await render(<App />);
  await fillLogin();

  await fireEvent.changeText(await screen.findByTestId("otp"), "111111");
  await fireEvent.press(screen.getByTestId("submit"));
  expect(await screen.findByText("Kod hatalı.")).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId("otp"), "123456");
  await fireEvent.press(screen.getByTestId("submit"));
  expect(await screen.findByText("Ayşe Yılmaz")).toBeTruthy();
  const logins = calls.filter((c) => c.url.endsWith("/auth/login/"));
  expect(logins.map((c) => (c.body as { otp_code?: string }).otp_code)).toEqual([
    undefined,
    "111111",
    "123456",
  ]);
});

it("hatalı şifrede sunucunun mesajını gösterir", async () => {
  mockServer({
    "GET /auth/csrf/": csrf,
    "GET /auth/me/": notSignedIn,
    "POST /auth/login/": {
      status: 400,
      body: { code: "invalid_credentials", detail: "Kullanıcı adı ya da şifre hatalı." },
    },
  });
  await render(<App />);
  await fillLogin();
  expect(await screen.findByText("Kullanıcı adı ya da şifre hatalı.")).toBeTruthy();
});

it("portal hesabını kabul etmez ve oturumu kapatır", async () => {
  const { calls } = mockServer({
    "GET /auth/csrf/": csrf,
    "GET /auth/me/": notSignedIn,
    "POST /auth/login/": { status: 200, body: { ...staff, account_type: "customer_portal" } },
    "POST /auth/logout/": { status: 204 },
  });
  await render(<App />);
  await fillLogin();
  expect(await screen.findByText(/yalnız çalışan hesaplarıyla/)).toBeTruthy();
  expect(calls.some((c) => c.url.endsWith("/auth/logout/"))).toBe(true);
});

it("açık oturumla doğrudan ana ekrana gelir, web ekranını ve çıkışı yönetir", async () => {
  const { calls } = mockServer({
    "GET /auth/csrf/": csrf,
    "GET /auth/me/": { status: 200, body: staff },
    "POST /auth/logout/": { status: 204 },
    ...homeRoutes,
  });
  await render(<App />);
  await fireEvent.press(await screen.findByTestId("open-web"));
  expect(await screen.findByText("webview:https://136-144-201-99.sslip.io/")).toBeTruthy();

  await fireEvent.press(screen.getByTestId("web-back"));
  await fireEvent.press(await screen.findByTestId("logout"));
  expect(await screen.findByTestId("username")).toBeTruthy();
  expect(calls.some((c) => c.url.endsWith("/auth/logout/"))).toBe(true);
});

it("hareketsizlikten kapanan oturumda açıklama gösterir", async () => {
  mockServer({
    "GET /auth/csrf/": csrf,
    "GET /auth/me/": { status: 401, body: { code: "session_expired", detail: "Oturum kapandı." } },
  });
  await render(<App />);
  expect(await screen.findByText(/Uzun süre işlem yapılmadığı için/)).toBeTruthy();
});

it("geçici şifreyle girende görevleri yüklemez, güvenlik sayfasına yönlendirir", async () => {
  const { calls } = mockServer({
    "GET /auth/csrf/": csrf,
    "GET /auth/me/": { status: 200, body: { ...staff, password_change_required: true } },
  });
  await render(<App />);
  expect(await screen.findByText(/geçici şifreyle girdiniz/)).toBeTruthy();
  await fireEvent.press(screen.getByText("Güvenlik sayfasını aç"));
  expect(await screen.findByText("webview:https://136-144-201-99.sslip.io/guvenlik")).toBeTruthy();
  expect(calls.some((c) => c.url.includes("/workflow/"))).toBe(false);
});

it("sunucuya ulaşılamazsa tekrar deneme sunar", async () => {
  mockServer({ "GET /auth/csrf/": new TypeError("Network request failed") });
  await render(<App />);
  expect(await screen.findByText(/Sunucuya ulaşılamadı/)).toBeTruthy();
  await waitFor(() => expect(screen.getByText("Tekrar dene")).toBeTruthy());
});
