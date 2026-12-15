import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { readFileSync } from "fs";
import { join } from "path";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { UserAccess } from "../api/access";
import { setCsrfToken } from "../api/client";
import type { SystemStatus, UserRecord } from "../api/system";
import type { CurrentUser } from "../api/types";
import { helpTiles, systemTiles } from "../components/WarehouseTiles";
import { ACCESS_CATALOG_HASH } from "../screens/system/access.gen";
import {
  DeviceScreen,
  RoleAccessScreen,
  SystemStatusScreen,
  UsersScreen,
  formatBytes,
  lettersFor,
  suggestUsername,
} from "../screens/system/SystemScreens";
import { UserAccessScreen, moduleVisibleFor } from "../screens/system/UserAccessScreen";
import { mockServer } from "../test/fetch";

declare const globalThis: {
  __files: { written: unknown[]; shared: { uri: string }[]; pick: unknown };
};

beforeEach(() => {
  setCsrfToken("tok");
  globalThis.__files.written.length = 0;
  globalThis.__files.shared.length = 0;
});
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;

const admin = (over: Partial<CurrentUser> = {}): CurrentUser => ({
  id: 1,
  username: "admin",
  full_name: "Yönetici",
  email: "",
  roles: ["admin"],
  is_superuser: false,
  is_admin: true,
  access: {},
  account_type: "staff",
  otp_enabled: true,
  password_change_required: false,
  otp_setup_required: false,
  ...over,
});

const noop = { onBack: jest.fn(), onSessionLost: jest.fn() };
const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const record = (over: Partial<UserRecord> = {}): UserRecord => ({
  id: 5,
  username: "ali.veli",
  full_name: "Ali Veli",
  email: "",
  phone: "",
  roles: ["depo"],
  is_active: true,
  is_superuser: false,
  must_change_password: false,
  last_login: null,
  date_joined: "2026-01-01T09:00:00Z",
  is_locked: false,
  otp_enabled: false,
  personal_counts: { granted: 1, revoked: 0 },
  ...over,
});

describe("yardımcılar", () => {
  it("yetki kataloğu web'dekiyle aynıdır (değiştiyse: node scripts/sync-web.mjs)", () => {
    const read = (...parts: string[]) =>
      readFileSync(join(__dirname, "..", ...parts), "utf8").replace(/\r\n/g, "\n");
    expect(read("screens", "system", "access.gen.ts")).toBe(
      read("..", "..", "frontend", "src", "auth", "access.gen.ts"),
    );
  });

  it("kullanıcı adı önerir, boyut ve yetki harflerini web'deki gibi yazar", () => {
    expect(suggestUsername("  Ahmet  Yılmaz ")).toBe("ahmet.yilmaz");
    expect(suggestUsername("Şükrü Öztürk-Çelik")).toBe("sukru.ozturk-celik");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBytes(512)).toBe("512 B");
    expect(lettersFor("depo", "filling.prep")).toEqual([
      { level: "view", anyRole: false },
      { level: "change", anyRole: false },
    ]);
    expect(moduleVisibleFor(["admin"], {}, "masterdata")).toBe(true);
    expect(moduleVisibleFor([], { "masterdata.cards": "r" }, "masterdata")).toBe(false);
    expect(moduleVisibleFor([], { "masterdata.cards": "rv" }, "masterdata")).toBe(true);
  });

  it("sistem kutucukları yalnız admine, yardım herkese", () => {
    expect(systemTiles(admin({ roles: ["depo"], is_admin: false })).length).toBe(0);
    expect(systemTiles(admin()).map((tile) => tile.page)).toEqual([
      "sysStatus",
      "sysUsers",
      "sysRoles",
      "sysCoding",
      "sysDevice",
    ]);
    expect(helpTiles().map((tile) => tile.page)).toEqual(["help"]);
  });
});

describe("sistem durumu", () => {
  it("kontrolleri, diski ve yedekleri gösterir", async () => {
    const status: SystemStatus = {
      checks: [
        {
          check: "backup",
          label: "Gece yedeği",
          status: "ok",
          title: "Yedek alındı",
          detail: "",
          since: null,
        },
        {
          check: "disk",
          label: "Disk",
          status: "error",
          title: "Disk dolu",
          detail: "/ %95",
          since: "2026-12-15T02:00:00Z",
        },
      ],
      disks: [{ path: "/", total_bytes: 1024 ** 3 * 100, free_bytes: 1024 ** 3 * 5, used_pct: 95 }],
      load_15: 0.5,
      cpu_count: 4,
      queue_length: 0,
      runs: [
        {
          id: 1,
          kind: "backup",
          kind_display: "Yedek",
          run_id: "r1",
          source_run_id: "",
          started_at: "2026-12-15T02:00:00Z",
          finished_at: "2026-12-15T02:05:00Z",
          status: "failed",
          status_display: "Başarısız",
          message: "",
          database_bytes: 2048,
          media_bytes: 0,
          media_files: 0,
          tables: 10,
          rows: 1200,
          offsite: "disabled",
          offsite_display: "Kapalı",
          offsite_message: "",
          mismatches: [{ table: "lots", expected: 10, actual: 9 }],
        },
      ],
    };
    mockServer({ "GET /ops/status/": { status: 200, body: status } });
    await render(wrap(<SystemStatusScreen {...noop} />));
    expect(await screen.findByText("Disk dolu")).toBeTruthy();
    expect(screen.getByText("Sorun")).toBeTruthy();
    expect(screen.getByText("%95")).toBeTruthy();
    expect(screen.getByText("Boş: 5 GB / 100 GB")).toBeTruthy();
    expect(screen.getByText("4 işlemci")).toBeTruthy();
    expect(screen.getByText("Veritabanı 2 KB · Ekler 0 B (0 dosya)")).toBeTruthy();
    expect(screen.getByText("1 tabloda satır sayısı tutmadı")).toBeTruthy();
    expect(screen.getByText("lots: beklenen 10, bulunan 9")).toBeTruthy();
  });
});

describe("kullanıcılar", () => {
  it("hesap açar ve geçici şifreyi bir kez gösterir", async () => {
    const { calls } = mockServer({
      "GET /users/": { status: 200, body: page([record()]) },
      "POST /users/": {
        status: 201,
        body: {
          user: record({ id: 6, username: "ayse.kaya", full_name: "Ayşe Kaya" }),
          temporary_password: "Gecici-123",
        },
      },
    });
    await render(wrap(<UsersScreen user={admin()} onOpenAccess={jest.fn()} {...noop} />));
    expect(await screen.findByText("Ali Veli")).toBeTruthy();
    expect(screen.getByText("Kişiye özel: 1")).toBeTruthy();
    expect(screen.getByText("Hiç giriş yapmadı", { exact: false })).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sys-users-new"));
    await fireEvent.press(screen.getByTestId("sys-user-save"));
    expect(screen.getByText("Gerekli")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("sys-user-full-name"), "Ayşe Kaya");
    expect(screen.getByTestId("sys-user-username").props.value).toBe("ayse.kaya");
    expect(screen.getByText("Rol seçmediniz: kullanıcı sistemde işlem yapamaz.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sys-user-role-depo"));
    await fireEvent.changeText(screen.getByTestId("sys-user-email"), "ayse@");
    await fireEvent.press(screen.getByTestId("sys-user-save"));
    expect(screen.getByText("Geçerli bir e-posta adresi girin.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("sys-user-email"), "");
    await fireEvent.press(screen.getByTestId("sys-user-save"));
    expect(await screen.findByText("Gecici-123")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      username: "ayse.kaya",
      full_name: "Ayşe Kaya",
      phone: "",
      email: "",
      roles: ["depo"],
    });
    await fireEvent.press(screen.getByTestId("sys-temp-done"));
    await waitFor(() => expect(screen.queryByText("Gecici-123")).toBeNull());
  });

  it("onayla pasife alır, sunucu hatasını gösterir", async () => {
    const { calls } = mockServer({
      "GET /users/": {
        status: 200,
        body: page([record(), record({ id: 1, username: "admin", full_name: "Yönetici" })]),
      },
      "POST /users/5/deactivate/": [
        {
          status: 400,
          body: {
            code: "last_admin",
            detail: "Başka aktif sistem yöneticisi olmadığı için bu hesap pasife alınamaz.",
          },
        },
        { status: 200, body: record({ is_active: false }) },
      ],
    });
    await render(wrap(<UsersScreen user={admin()} onOpenAccess={jest.fn()} {...noop} />));
    await screen.findByText("Ali Veli");
    expect(screen.getByText("Siz")).toBeTruthy();
    expect(screen.queryByTestId("sys-user-active-1")).toBeNull();
    await fireEvent.press(screen.getByTestId("sys-user-active-5"));
    expect(screen.getByText(/Ali Veli pasife alınsın mı\?/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sys-user-confirm"));
    expect(
      await screen.findByText(
        "Başka aktif sistem yöneticisi olmadığı için bu hesap pasife alınamaz.",
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sys-user-confirm"));
    expect(await screen.findByText("Ali Veli pasife alındı.")).toBeTruthy();
    expect(calls.filter((call) => call.url.includes("/deactivate/")).length).toBe(2);
  });

  it("portal hesabı açar", async () => {
    const account = {
      id: 3,
      kind: "customer",
      username: "abc.satin",
      full_name: "ABC Satın Alma",
      email: "",
      phone: "",
      is_active: true,
      last_login: null,
      password_change_required: true,
      firm_id: 9,
      firm_code: "M-001",
      firm_name: "ABC Ltd",
      firm_is_active: true,
      created_at: "2026-12-01T09:00:00Z",
    };
    const { calls } = mockServer({
      "GET /users/": { status: 200, body: page([]) },
      "GET /portal/accounts/": { status: 200, body: page([account]) },
      "GET /masterdata/customers/": {
        status: 200,
        body: page([{ id: 9, code: "M-001", name: "ABC Ltd", is_active: true }]),
      },
      "POST /portal/accounts/": { status: 201, body: { account, temporary_password: "Portal-9" } },
    });
    await render(wrap(<UsersScreen user={admin()} onOpenAccess={jest.fn()} {...noop} />));
    await fireEvent.press(screen.getByTestId("sys-tab-portal"));
    expect(await screen.findByText("ABC Satın Alma")).toBeTruthy();
    expect(screen.getByText("Geçici şifre")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sys-portal-new"));
    expect(screen.getByTestId("sys-portal-create")).toBeDisabled();
    await fireEvent.press(screen.getByTestId("sys-portal-firm"));
    await fireEvent.press(await screen.findByTestId("sys-portal-firm-picker-item-9"));
    await fireEvent.changeText(screen.getByTestId("sys-portal-username"), " abc.satin ");
    await fireEvent.changeText(screen.getByTestId("sys-portal-name"), "ABC Satın Alma");
    await fireEvent.press(screen.getByTestId("sys-portal-create"));
    expect(await screen.findByText("Portal-9")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      username: "abc.satin",
      full_name: "ABC Satın Alma",
      email: "",
      phone: "",
      customer: 9,
      supplier: null,
    });
  });
});

describe("rol yetkileri ve bu cihaz", () => {
  it("harfe basınca kimde var listesini açar", async () => {
    const onOpenAccess = jest.fn();
    const { calls } = mockServer({
      "GET /access/report/holders/": {
        status: 200,
        body: {
          key: "filling.prep",
          level: "change",
          holders: [
            {
              user: { id: 5, username: "ali", full_name: "Ali Veli", roles: ["depo"] },
              source: "role",
              roles: ["depo"],
              segregation: [],
            },
            {
              user: { id: 7, username: "can", full_name: "Can", roles: ["dolum"] },
              source: "granted",
              roles: [],
              segregation: ["Ön hazırlık ve onay aynı kişide"],
            },
          ],
        },
      },
    });
    await render(wrap(<RoleAccessScreen onOpenAccess={onOpenAccess} {...noop} />));
    await fireEvent.press(screen.getByTestId("sys-roles-holder-depo"));
    await fireEvent.press(screen.getByTestId("sys-roles-cell-depo-filling.prep-change"));
    expect(await screen.findByText("Rolden (Depo)")).toBeTruthy();
    expect(calls[0].url).toContain("key=filling.prep");
    expect(calls[0].url).toContain("level=change");
    expect(screen.queryByText("Can")).toBeNull();
    await fireEvent.press(screen.getByText("Tüm roller"));
    expect(screen.getByText("Kişiye özel eklendi")).toBeTruthy();
    expect(screen.getByText("Görev ayrılığı")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sys-whohas-5"));
    expect(onOpenAccess).toHaveBeenCalledWith(5);
  });

  it("cihazı saha tableti olarak işaretler", async () => {
    const { calls } = mockServer({
      "GET /auth/me/": [
        { status: 200, body: admin({ field_device: false, idle_timeout_seconds: 3600 }) },
        { status: 200, body: admin({ field_device: true, idle_timeout_seconds: 600 }) },
      ],
      "POST /auth/field-device/": { status: 200, body: { enabled: true } },
    });
    await render(wrap(<DeviceScreen {...noop} />));
    expect(await screen.findByText("Bu cihaz saha tableti olarak işaretli değil.")).toBeTruthy();
    expect(screen.getByText("Bu cihazda şu anki hareketsizlik süresi: 60 dakika")).toBeTruthy();
    await fireEvent(screen.getByTestId("sys-device-switch"), "valueChange", true);
    expect(await screen.findByText("Bu cihaz saha tableti olarak işaretlendi.")).toBeTruthy();
    expect(await screen.findByText("Bu cihaz saha tableti olarak işaretli.")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({ enabled: true });
  });
});

const access = (over: Partial<UserAccess> = {}): UserAccess => ({
  user: {
    id: 5,
    username: "ali.veli",
    full_name: "Ali Veli",
    is_active: true,
    is_superuser: false,
    otp_enabled: false,
  },
  roles: ["depo"],
  is_admin: false,
  is_self: false,
  version: "v1",
  catalog_hash: ACCESS_CATALOG_HASH,
  default: {},
  effective: {},
  overrides: [],
  open_records_effects: {},
  ...over,
});

describe("kişinin yetkileri", () => {
  it("hücreye basınca ekler, özeti gösterip notla kaydeder", async () => {
    const dryRun = {
      dry_run: true,
      changed: true,
      saved: false,
      roles: { before: ["depo"], after: ["depo"] },
      overrides: {
        created: [{ key: "masterdata.cards", level: "view", effect: "grant" }],
        ended: [],
      },
      access: {
        before: {},
        after: {},
        granted: [{ key: "masterdata.cards", level: "view" }],
        removed: [],
      },
      warnings: [{ code: "sensitive_without_otp", text: "Kişide iki aşamalı doğrulama yok." }],
      matrix: null,
    };
    const saved = {
      ...dryRun,
      dry_run: false,
      saved: true,
      matrix: access({
        version: "v2",
        overrides: [
          {
            id: 1,
            key: "masterdata.cards",
            level: "view",
            effect: "grant",
            note: "Kart bakımı",
            created_at: "2026-12-15T09:00:00Z",
            created_by_name: "Yönetici",
            known: true,
            ineffective: false,
          },
        ],
      }),
    };
    const { calls } = mockServer({
      "GET /users/5/access/": { status: 200, body: access() },
      "PUT /users/5/access/": [
        { status: 200, body: dryRun },
        { status: 200, body: saved },
      ],
    });
    await render(wrap(<UserAccessScreen id={5} {...noop} />));
    expect(await screen.findByText("Ali Veli · Yetkiler")).toBeTruthy();
    expect(screen.getByText("2FA yok")).toBeTruthy();
    expect(screen.queryByTestId("ua-cell-masterdata.cards-view")).toBeNull();
    await fireEvent.press(screen.getByTestId("ua-module-toggle-masterdata"));
    await fireEvent.press(screen.getByTestId("ua-cell-masterdata.cards-view"));
    expect(screen.getByText("1 değişiklik kaydedilmedi")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("ua-save"));
    expect(
      await screen.findByText("Ana veriler › Ana veri kartları (Görür)", { exact: false }),
    ).toBeTruthy();
    expect(screen.getByText(/Kişide iki aşamalı doğrulama yok\./)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("ua-note"), "abc");
    await fireEvent.press(screen.getByTestId("ua-confirm"));
    expect(screen.getByText("Değişikliğin gerekçesini yazın.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("ua-note"), "Kart bakımı");
    await fireEvent.press(screen.getByTestId("ua-confirm"));
    expect(await screen.findByText("Ali Veli kullanıcısının yetkileri kaydedildi.")).toBeTruthy();
    const puts = calls.filter((call) => call.method === "PUT");
    expect(puts[0].body).toEqual({
      version: "v1",
      overrides: [{ key: "masterdata.cards", level: "view", effect: "grant" }],
      dry_run: true,
    });
    expect(puts[1].body).toEqual({
      version: "v1",
      overrides: [{ key: "masterdata.cards", level: "view", effect: "grant" }],
      note: "Kart bakımı",
    });
    expect(screen.queryByTestId("ua-savebar")).toBeNull();
  });

  it("sistem yöneticisinde matris yerine açıklama, geçmişte satırlar", async () => {
    mockServer({
      "GET /users/5/access/": { status: 200, body: access({ roles: ["admin"], is_admin: true }) },
      "GET /users/5/access/history/": {
        status: 200,
        body: page([
          {
            id: 1,
            timestamp: "2026-12-15T09:00:00Z",
            actor_name: "Yönetici",
            note: "Görev değişti",
            roles: { before: ["depo"], after: ["admin"] },
            lines: [
              {
                kind: "ended",
                key: "masterdata.cards",
                level: "view",
                reason: "admin",
                reason_label: "",
              },
            ],
          },
        ]),
      },
    });
    await render(wrap(<UserAccessScreen id={5} {...noop} />));
    expect(
      await screen.findByText(
        "Sistem yöneticisi her ekranı görür ve her işlemi yapar; kişiye özel yetki uygulanmaz.",
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("ua-tab-history"));
    expect(await screen.findByText("“Görev değişti”")).toBeTruthy();
    expect(screen.getByText("Roller: Depo → Sistem yöneticisi")).toBeTruthy();
    expect(
      screen.getByText("Sistem yöneticisi oldu: Ana veriler › Ana veri kartları (Görür)"),
    ).toBeTruthy();
  });
});
