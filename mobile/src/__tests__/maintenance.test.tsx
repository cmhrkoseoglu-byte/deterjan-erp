import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { Downtime, MaintenancePlan, WorkOrder } from "../api/maintenance";
import type { CurrentUser } from "../api/types";
import { maintenanceTiles } from "../components/WarehouseTiles";
import {
  DowntimesScreen,
  MaintenanceSettingsScreen,
  PlansScreen,
} from "../screens/maintenance/MaintenanceScreens";
import { canWork, parseDateTime } from "../screens/maintenance/shared";
import {
  WorkOrderFormScreen,
  WorkOrderScreen,
  WorkOrdersScreen,
} from "../screens/maintenance/WorkOrderScreens";
import { mockServer } from "../test/fetch";

beforeEach(() => setCsrfToken("tok"));
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;

const user = (access: Record<string, string>, roles: string[] = []): CurrentUser => ({
  id: 3,
  username: "u",
  full_name: "U",
  email: "",
  roles,
  is_superuser: false,
  is_admin: false,
  access,
  account_type: "staff",
  otp_enabled: false,
  password_change_required: false,
  otp_setup_required: false,
});

const noop = { onBack: jest.fn(), onSessionLost: jest.fn() };
const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const order = (over: Partial<WorkOrder> = {}): WorkOrder => ({
  id: 7,
  number: "BI-2026-00007",
  status: "OPEN",
  status_display: "Açık",
  equipment: 2,
  equipment_code: "TANK-01",
  equipment_name: "Karıştırma tankı 1",
  plan: null,
  plan_title: null,
  source_display: "Elle",
  kind: "PERIODIC",
  kind_display: "Periyodik bakım",
  title: "Pompa kontrolü",
  description: "",
  responsible_role: "uretim",
  responsible_role_display: "Üretim",
  due_date: "2026-12-20",
  checklist_rows: [{ item: "Conta", done: false, note: "" }],
  previous_product_code: null,
  started_at: null,
  started_by_name: null,
  completed_at: null,
  completed_by_name: null,
  work_done: "",
  duration_minutes: null,
  calibration_result: "",
  calibration_result_display: "",
  certificate_no: "",
  cancel_reason: "",
  created_at: "2026-12-14T08:00:00Z",
  created_by_name: "Ali",
  parts: [],
  downtime_minutes: null,
  ...over,
});

const MANAGER = {
  "maintenance.work_orders": "vc",
  "maintenance.any_unit": "vc",
  "maintenance.plans": "vc",
  "maintenance.breakdowns": "vc",
};

describe("Bakım kutucukları ve yardımcılar", () => {
  it("arıza bildirimi değiştirme yetkisi ister; sorumlu birim iş yürütür", () => {
    expect(
      maintenanceTiles(user({ "maintenance.work_orders": "v", "maintenance.breakdowns": "v" })).map(
        (tile) => tile.page,
      ),
    ).toEqual(["mWorkOrders"]);
    const worker = user({ "maintenance.work_orders": "vc" }, ["uretim"]);
    expect(canWork(worker, { responsible_role: "uretim" })).toBe(true);
    expect(canWork(worker, { responsible_role: "dolum" })).toBe(false);
    expect(canWork(user(MANAGER), { responsible_role: "dolum" })).toBe(true);
    expect(parseDateTime("")).toBeUndefined();
    expect(parseDateTime("31.02.2026 10:00")).toBeNull();
    expect(parseDateTime("14.12.2026 09:30")).toMatch(/^2026-12-14T/);
  });
});

describe("İş emirleri", () => {
  it("listeler, açık süzgeci ve arama istekte gider", async () => {
    const { calls } = mockServer({
      "GET /maintenance/work-orders/": { status: 200, body: page([order()]) },
    });
    const onOpen = jest.fn();
    await render(
      wrap(<WorkOrdersScreen user={user(MANAGER)} onOpen={onOpen} onNew={jest.fn()} {...noop} />),
    );
    expect(await screen.findByText("BI-2026-00007")).toBeTruthy();
    expect(calls[0].url).toContain("status=OPEN");
    await fireEvent.press(screen.getByTestId("mwo-all"));
    await waitFor(() => expect(calls[calls.length - 1].url).not.toContain("status="));
    await fireEvent.changeText(screen.getByTestId("mwo-search"), "pompa");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=pompa"));
    await fireEvent.press(screen.getByTestId("mwo-7"));
    expect(onOpen).toHaveBeenCalledWith(7);
  });

  it("yeni iş emri: ekipman ve başlık zorunlu, kontrol listesi gider", async () => {
    const { calls } = mockServer({
      "GET /masterdata/equipment/": {
        status: 200,
        body: page([{ id: 2, code: "TANK-01", name: "Karıştırma tankı 1" }]),
      },
      "POST /maintenance/work-orders/": { status: 201, body: order() },
    });
    const onSaved = jest.fn();
    await render(wrap(<WorkOrderFormScreen onSaved={onSaved} {...noop} />));
    await fireEvent.press(screen.getByTestId("mwf-save"));
    expect(screen.getByText("Ekipman ve başlık gerekli.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("mwf-equipment"));
    await fireEvent.press(await screen.findByTestId("mwf-equipment-picker-item-2"));
    await fireEvent.changeText(screen.getByTestId("mwf-title"), "Pompa kontrolü");
    await fireEvent.press(screen.getByTestId("mwf-kind-CALIBRATION"));
    await fireEvent.press(screen.getByTestId("mwf-item-add"));
    await fireEvent.changeText(screen.getByTestId("mwf-item-0"), "Conta");
    await fireEvent.changeText(screen.getByTestId("mwf-due"), "20.12.2026");
    await fireEvent.press(screen.getByTestId("mwf-save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      equipment: 2,
      kind: "CALIBRATION",
      title: "Pompa kontrolü",
      description: "",
      responsible_role: "",
      due_date: "2026-12-20",
      checklist: ["Conta"],
    });
  });

  it("iş emri yetkisi yoksa sorumlu birim de yürütemez", async () => {
    mockServer({ "GET /maintenance/work-orders/7/": { status: 200, body: order() } });
    await render(wrap(<WorkOrderScreen id={7} user={user({}, ["uretim"])} {...noop} />));
    expect(await screen.findByTestId("mwo-header")).toBeTruthy();
    expect(screen.queryByTestId("mwo-start")).toBeNull();
  });

  it("sorumlu birim başlatır, tamamlar", async () => {
    const { calls } = mockServer({
      "GET /maintenance/work-orders/7/": { status: 200, body: order() },
      "POST /maintenance/work-orders/7/start/": { status: 200, body: order() },
      "POST /maintenance/work-orders/7/complete/": { status: 200, body: order() },
    });
    const worker = user({ "maintenance.work_orders": "vc" }, ["uretim"]);
    await render(wrap(<WorkOrderScreen id={7} user={worker} {...noop} />));
    await fireEvent.press(await screen.findByTestId("mwo-start"));
    expect(await screen.findByText("İşe başlandı.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("mwo-complete"));
    await fireEvent.changeText(screen.getByTestId("mwo-work"), "Conta değişti");
    await fireEvent.press(screen.getByTestId("mwo-complete-confirm"));
    expect(screen.getByText("Yapılan iş yazılmalı ve tüm maddeler işaretlenmeli.")).toBeTruthy();
    await fireEvent(screen.getByTestId("mwo-check-0"), "valueChange", true);
    await fireEvent.changeText(screen.getByTestId("mwo-duration"), "45");
    await fireEvent.press(screen.getByTestId("mwo-complete-confirm"));
    expect(await screen.findByText("İş emri tamamlandı.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/complete/"))?.body).toEqual({
      work_done: "Conta değişti",
      duration_minutes: 45,
      checklist: [{ done: true, note: "" }],
      calibration_result: "",
      certificate_no: "",
    });
  });

  it("başka birimin işinde uyarı gösterir, iptal gerekçe ister", async () => {
    mockServer({
      "GET /maintenance/work-orders/7/": {
        status: 200,
        body: order({ responsible_role: "dolum" }),
      },
    });
    await render(
      wrap(
        <WorkOrderScreen
          id={7}
          user={user({ "maintenance.work_orders": "vc" }, ["uretim"])}
          {...noop}
        />,
      ),
    );
    expect(
      await screen.findByText("Bu iş emrini yalnızca sorumlu birim ya da yönetim yürütür."),
    ).toBeTruthy();
    expect(screen.queryByTestId("mwo-complete")).toBeNull();
  });

  it("stoklu parça: serbest lot bakiyesi seçilir", async () => {
    const { calls } = mockServer({
      "GET /maintenance/work-orders/7/": {
        status: 200,
        body: order({ status: "IN_PROGRESS", status_display: "Yapılıyor" }),
      },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([{ id: 30, code: "YP-CONTA", name: "Conta", base_unit_code: "ADET" }]),
      },
      "GET /inventory/balances/": {
        status: 200,
        body: page([
          {
            id: 90,
            material: 30,
            lot: 12,
            lot_no: "L-12",
            location: 3,
            location_code: "DEPO",
            quantity: "10.0000",
            unit: "ADET",
          },
        ]),
      },
      "POST /maintenance/work-orders/7/parts/": { status: 200, body: order() },
    });
    await render(wrap(<WorkOrderScreen id={7} user={user(MANAGER)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("mwo-add-part"));
    await fireEvent.press(screen.getByTestId("mwo-part-material"));
    await fireEvent.press(await screen.findByTestId("mwo-part-material-picker-item-30"));
    await fireEvent.press(await screen.findByTestId("mwo-part-balance-90"));
    await fireEvent.changeText(screen.getByTestId("mwo-part-quantity"), "2");
    await fireEvent.press(screen.getByTestId("mwo-part-save"));
    expect(await screen.findByText("Parça eklendi.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/parts/"))?.body).toMatchObject({
      material: 30,
      lot: 12,
      location: 3,
      quantity: "2",
    });
  });
});

describe("Duruş, plan, ayar", () => {
  const downtime = (over: Partial<Downtime> = {}): Downtime => ({
    id: 4,
    equipment: 2,
    equipment_code: "TANK-01",
    equipment_name: "Karıştırma tankı 1",
    reason: "BREAKDOWN",
    reason_display: "Arıza",
    started_at: "2026-12-14T07:00:00Z",
    ended_at: null,
    note: "",
    end_note: "",
    work_order: null,
    work_order_number: null,
    created_by_name: "Ali",
    ended_by_name: null,
    minutes: null,
    ...over,
  });

  it("açık duruşu bitirir", async () => {
    const { calls } = mockServer({
      "GET /maintenance/downtimes/": { status: 200, body: page([downtime()]) },
      "GET /maintenance/downtime-summary/": { status: 200, body: [] },
      "POST /maintenance/downtimes/4/end/": { status: 200, body: downtime() },
    });
    await render(
      wrap(<DowntimesScreen user={user({ "maintenance.downtimes": "vc" })} {...noop} />),
    );
    await fireEvent.press(await screen.findByTestId("mdt-end-4"));
    await fireEvent.changeText(screen.getByTestId("mdt-end-note"), "Onarıldı");
    await fireEvent.press(screen.getByTestId("mdt-end-confirm"));
    expect(await screen.findByText("Duruş bitirildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/end/"))?.body).toEqual({ note: "Onarıldı" });
    expect(calls[0].url).toContain("is_open=true");
  });

  it("plan pasife alınır; görüntüleyende düzenleme yok", async () => {
    const plan: MaintenancePlan = {
      id: 5,
      equipment: 2,
      equipment_code: "TANK-01",
      equipment_name: "Karıştırma tankı 1",
      kind: "PERIODIC",
      kind_display: "Periyodik bakım",
      title: "Aylık bakım",
      interval_days: 30,
      interval_runs: null,
      checklist: [],
      responsible_role: "uretim",
      responsible_role_display: "Üretim",
      next_due_date: "2026-12-30",
      last_done_at: null,
      note: "",
      is_active: true,
      runs_done: null,
      is_due: false,
      is_overdue: false,
    };
    const { calls } = mockServer({
      "GET /maintenance/plans/": { status: 200, body: page([plan]) },
      "POST /maintenance/plans/5/deactivate/": { status: 200, body: plan },
    });
    const view = await render(
      wrap(<PlansScreen user={user({ "maintenance.plans": "vc" })} {...noop} />),
    );
    await fireEvent.press(await screen.findByTestId("mpl-toggle-5"));
    await waitFor(() =>
      expect(calls.some((call) => call.url.includes("/plans/5/deactivate/"))).toBe(true),
    );
    await view.unmount();
    await render(wrap(<PlansScreen user={user({ "maintenance.plans": "v" })} {...noop} />));
    expect(await screen.findByTestId("mpl-5")).toBeTruthy();
    expect(screen.queryByTestId("mpl-edit-5")).toBeNull();
  });

  it("ayarları kaydeder", async () => {
    const { calls } = mockServer({
      "GET /maintenance/settings/": {
        status: 200,
        body: { calibration_warning_days: 15, plan_lead_days: 3 },
      },
      "PATCH /maintenance/settings/": {
        status: 200,
        body: { calibration_warning_days: 20, plan_lead_days: 3 },
      },
    });
    await render(
      wrap(<MaintenanceSettingsScreen user={user({ "maintenance.settings": "vc" })} {...noop} />),
    );
    await fireEvent.changeText(await screen.findByTestId("mset-warning"), "20");
    await fireEvent.press(screen.getByTestId("mset-save"));
    expect(await screen.findByText("Ayarlar kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      calibration_warning_days: 20,
      plan_lead_days: 3,
    });
  });
});
