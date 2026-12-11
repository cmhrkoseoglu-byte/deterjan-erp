import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { AppNotification, CurrentUser, Task } from "../api/types";
import { formatDateTime } from "../format";
import { AccountScreen, groupSecret } from "../screens/AccountScreen";
import { NotificationsScreen } from "../screens/NotificationsScreen";
import { TasksScreen } from "../screens/TasksScreen";
import { mockServer } from "../test/fetch";

afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const task = (over: Partial<Task>): Task => ({
  id: 1,
  title: "Mal kabul lotunu yerleştir",
  description: "",
  status: "OPEN",
  status_label: "Açık",
  priority: 2,
  priority_label: "Normal",
  due_at: null,
  assigned_role: "depo",
  assigned_user: null,
  claimed_by: null,
  related: null,
  created_at: "2026-12-10T08:00:00+03:00",
  can_act: true,
  ...over,
});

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

describe("Görevlerim", () => {
  it("görevi üstlenir ve notla tamamlar", async () => {
    const { calls } = mockServer({
      "GET /workflow/tasks/": {
        status: 200,
        body: page([task({ id: 5 }), task({ id: 6, title: "Başkasının işi", can_act: false })]),
      },
      "POST /workflow/tasks/5/claim/": {
        status: 200,
        body: task({ id: 5, status: "IN_PROGRESS", status_label: "Üzerinde çalışılıyor" }),
      },
      "POST /workflow/tasks/5/complete/": { status: 200, body: task({ id: 5, status: "DONE" }) },
    });
    await render(
      <SafeAreaProvider>
        <TasksScreen onSessionLost={jest.fn()} />
      </SafeAreaProvider>,
    );
    await fireEvent.press(await screen.findByTestId("claim-5"));
    expect(await screen.findByText('"Mal kabul lotunu yerleştir" üstlenildi.')).toBeTruthy();
    expect(screen.queryByTestId("claim-5")).toBeNull();
    // Yetkisi olmayan görevde düğme yok (yetki yine sunucuda denetlenir).
    expect(screen.queryByTestId("complete-6")).toBeNull();

    await fireEvent.press(screen.getByTestId("complete-5"));
    await fireEvent.changeText(await screen.findByTestId("complete-note"), " raf A-3 ");
    await fireEvent.press(screen.getByTestId("complete-confirm"));
    expect(await screen.findByText('"Mal kabul lotunu yerleştir" tamamlandı.')).toBeTruthy();
    expect(screen.queryByTestId("task-5")).toBeNull();
    const done = calls.find((c) => c.url.endsWith("/tasks/5/complete/"))!;
    expect(done.body).toEqual({ note: "raf A-3" });
  });

  it("sunucunun reddini gösterir", async () => {
    mockServer({
      "GET /workflow/tasks/": { status: 200, body: page([task({ id: 5 })]) },
      "POST /workflow/tasks/5/claim/": {
        status: 400,
        body: { code: "task_already_claimed", detail: "Görevi başka biri üstlenmiş." },
      },
    });
    await render(
      <SafeAreaProvider>
        <TasksScreen onSessionLost={jest.fn()} />
      </SafeAreaProvider>,
    );
    await fireEvent.press(await screen.findByTestId("claim-5"));
    expect(await screen.findByText("Görevi başka biri üstlenmiş.")).toBeTruthy();
  });
});

describe("Bildirimler", () => {
  const note = (over: Partial<AppNotification>): AppNotification => ({
    id: 1,
    title: "Lot karantinada",
    body: "",
    level: "WARNING",
    related: null,
    task: null,
    is_read: false,
    created_at: "2026-12-10T08:00:00+03:00",
    ...over,
  });

  it("dokununca okundu işaretler, okunmamış süzgecini uygular", async () => {
    const onUnreadChanged = jest.fn();
    const { calls } = mockServer({
      "GET /workflow/notifications/": [
        {
          status: 200,
          body: page([note({ id: 3 }), note({ id: 4, is_read: true, title: "Eski" })]),
        },
        { status: 200, body: page([note({ id: 3 })]) },
      ],
      "POST /workflow/notifications/mark-read/": { status: 200, body: { updated: 1 } },
    });
    await render(
      <SafeAreaProvider>
        <NotificationsScreen onSessionLost={jest.fn()} onUnreadChanged={onUnreadChanged} />
      </SafeAreaProvider>,
    );
    await fireEvent.press(await screen.findByTestId("notification-3"));
    const mark = calls.find((c) => c.url.endsWith("/mark-read/"))!;
    expect(mark.body).toEqual({ ids: [3] });
    expect(onUnreadChanged).toHaveBeenCalled();
    expect(screen.queryByTestId("mark-all")).toBeNull();

    await fireEvent.press(screen.getByTestId("filter-unread"));
    await screen.findByTestId("notification-3");
    expect(calls.at(-1)!.url).toContain("unread=true");
  });
});

describe("Hesabım", () => {
  it("iki aşamalı doğrulamayı kurar ve kurtarma kodlarını gösterir", async () => {
    const onUserChanged = jest.fn();
    const { calls } = mockServer({
      "GET /auth/security/": {
        status: 200,
        body: {
          otp_enabled: false,
          otp_required: true,
          recovery_codes_remaining: 0,
          password_help: [],
        },
      },
      "POST /auth/otp/setup/": {
        status: 200,
        body: {
          secret: "JBSWY3DPEHPK3PXP",
          uri: "otpauth://totp/Inncos:ayse?secret=JBSWY3DPEHPK3PXP",
          qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>',
        },
      },
      "POST /auth/otp/confirm/": [
        { status: 400, body: { code: "invalid_otp", detail: "Kod hatalı." } },
        { status: 200, body: { recovery_codes: ["AAAA-1111", "BBBB-2222"] } },
      ],
    });
    await render(
      <SafeAreaProvider>
        <AccountScreen
          user={{ ...staff, otp_setup_required: true }}
          forced
          onUserChanged={onUserChanged}
          onLogout={jest.fn()}
          onSessionLost={jest.fn()}
        />
      </SafeAreaProvider>,
    );
    expect(await screen.findByText(/iki aşamalı doğrulama istiyor/)).toBeTruthy();
    await fireEvent.press(await screen.findByTestId("otp-start"));
    expect(await screen.findByText("JBSW Y3DP EHPK 3PXP")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("otp-code"), "000000");
    await fireEvent.press(screen.getByTestId("otp-confirm"));
    expect(await screen.findByText("Kod hatalı.")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("otp-code"), "123456");
    await fireEvent.press(screen.getByTestId("otp-confirm"));
    expect(await screen.findByText("AAAA-1111")).toBeTruthy();
    expect(onUserChanged).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("recovery-done"));
    expect(onUserChanged).toHaveBeenCalled();
    expect(calls.filter((c) => c.url.endsWith("/otp/confirm/")).map((c) => c.body)).toEqual([
      { code: "000000" },
      { code: "123456" },
    ]);
  });

  it("yeni şifreler farklıysa sunucuya gitmez", async () => {
    const { calls } = mockServer({
      "GET /auth/security/": {
        status: 200,
        body: {
          otp_enabled: true,
          otp_required: true,
          recovery_codes_remaining: 8,
          password_help: [],
        },
      },
    });
    await render(
      <SafeAreaProvider>
        <AccountScreen
          user={staff}
          forced={false}
          onUserChanged={jest.fn()}
          onLogout={jest.fn()}
          onSessionLost={jest.fn()}
        />
      </SafeAreaProvider>,
    );
    expect(await screen.findByText("Açık · 8 kurtarma kodu kaldı")).toBeTruthy();
    expect(screen.getByText("Rolünüz gerektirdiği için kapatılamaz.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("old-password"), "eski");
    await fireEvent.changeText(screen.getByTestId("new-password"), "bir");
    await fireEvent.changeText(screen.getByTestId("new-password2"), "iki");
    await fireEvent.press(screen.getByTestId("change-password"));
    expect(await screen.findByText("Yeni şifreler aynı değil.")).toBeTruthy();
    expect(calls.some((c) => c.url.endsWith("/auth/password/"))).toBe(false);
  });
});

describe("biçimler", () => {
  it("gizli anahtarı 4'lü gruplar, tarihi gün.ay.yıl saat:dakika yazar", () => {
    expect(groupSecret("ABCDEFGHIJ")).toBe("ABCD EFGH IJ");
    expect(formatDateTime("2026-12-10T08:05:00Z")).toMatch(/^10\.12\.2026 \d\d:05$/);
    expect(formatDateTime(null)).toBe("");
  });
});
