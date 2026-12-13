import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { ManagementDashboard, ShippingDashboard, WarehouseDashboard } from "../api/reporting";
import type { BackwardNode, ForwardNode, RecallResult } from "../api/traceability";
import type { CurrentUser } from "../api/types";
import { managementTiles } from "../components/WarehouseTiles";
import { DashboardsScreen } from "../screens/manage/DashboardsScreen";
import { attentionItems, waitText } from "../screens/manage/DashboardViews";
import { TraceScreen } from "../screens/manage/TraceScreen";
import { t } from "../strings";
import { mockServer } from "../test/fetch";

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

function management(over: Partial<ManagementDashboard> = {}): ManagementDashboard {
  return {
    date: "2026-12-13",
    approvals: {
      conditional_acceptance: { count: 2, oldest_wait_hours: "5.5" },
      purchase_orders: { count: 1, total_try: "12500.00" },
    },
    production: {
      today: { bulk: [{ unit: "KG", quantity: "1500.0000", batches: 2 }], units: 240, runs: 1 },
      week: { bulk: [{ unit: "KG", quantity: "6000.0000", batches: 8 }], units: 1200, runs: 4 },
    },
    daily: [
      { date: "2026-12-12", bulk: [{ unit: "KG", quantity: "500" }], units: 100 },
      { date: "2026-12-13", bulk: [{ unit: "KG", quantity: "1500" }], units: 240 },
    ],
    shipping: { dispatched_today: 3, late_orders: 0 },
    open_orders: {
      production: [{ status: "PLANNED", label: "Planlandı", count: 4 }],
      filling: [],
      sales: [],
    },
    qc_pending: { sample_count: 0, lot_count: 0, avg_wait_hours: null, max_wait_hours: null },
    scrap: { days: 30, good_units: "1000", scrap_units: "12", rate: "1.18" },
    critical_stock: {
      count: 1,
      items: [
        { material_id: 7, material: "HM-LAS - LABSA", stock: "40", min_stock: "100", unit: "KG" },
      ],
    },
    expiring_lots: { days: 30, count: 0, expired_count: 0, items: [] },
    tasks: { overdue_total: 0, by_role: [] },
    maintenance: {
      days: 30,
      open_work_orders: 1,
      due_plans: 0,
      overdue_plans: 0,
      open_downtimes: 0,
      downtime_minutes: 135,
    },
    hse: { days: 30, incidents: 0, injuries: 0, open_incidents: 0 },
    stock_value: null,
    ...over,
  };
}

const shipping: ShippingDashboard = {
  date: "2026-12-13",
  status_counts: [{ status: "PICKING", label: "Toplanıyor", count: 2 }],
  dispatched_today: 1,
  today: [
    {
      id: 5,
      number: "SV-2026-00005",
      customer: "Örnek Market",
      order_number: "SS-2026-00010",
      status: "PICKING",
      status_display: "Toplanıyor",
      vehicle_plate: "34 ABC 12",
    },
  ],
  waiting_orders: 3,
  shortage_orders: 0,
  late_orders: [
    {
      id: 9,
      number: "SS-2026-00009",
      customer: "Örnek Market",
      requested_delivery_date: "2026-12-10",
      days_late: 3,
      status_display: "Onaylandı",
    },
  ],
};

describe("Yönetim kutucukları", () => {
  it("pano yalnız bir pano bölümünü göreni, izlenebilirlik yalnız yetkiliyi gösterir", () => {
    expect(managementTiles(user({}))).toEqual([]);
    expect(managementTiles(user({ "reporting.shipping": "v" })).map((t) => t.page)).toEqual([
      "dashboards",
    ]);
    expect(managementTiles(user({ "traceability.trace": "v" })).map((t) => t.page)).toEqual([
      "trace",
    ]);
  });
});

describe("Panolar", () => {
  it("bekleme süresini web'deki gibi yazar", () => {
    expect(waitText(null)).toBe("—");
    expect(waitText("5.54")).toBe("5,5 sa");
    expect(waitText("12.4")).toBe("12 sa");
    expect(waitText("72")).toBe("3 gün");
  });

  it("dikkat gerektirenleri web'deki kurallarla çıkarır", () => {
    expect(attentionItems(management())).toEqual([
      { severity: "critical", text: "1 malzeme minimum stokun altında" },
    ]);
    const quiet = management({
      critical_stock: { count: 0, items: [] },
      qc_pending: { sample_count: 1, lot_count: 1, avg_wait_hours: "30", max_wait_hours: "30" },
    });
    expect(attentionItems(quiet)).toEqual([
      { severity: "warning", text: "QC'de bekleyen numune var · en uzunu 30 sa" },
    ]);
  });

  it("rolüne açık panoları listeler, yönetim panosunu ve seçilen panoyu gösterir", async () => {
    const { calls } = mockServer({
      "GET /reporting/dashboards/": {
        status: 200,
        body: [
          { code: "management", title: "Yönetim panosu" },
          { code: "shipping", title: "Sevkiyat panosu" },
        ],
      },
      "GET /reporting/dashboards/management/": { status: 200, body: management() },
      "GET /reporting/dashboards/shipping/": { status: 200, body: shipping },
    });
    await render(
      wrap(
        <DashboardsScreen
          user={user({ "quality.conditional": "va" })}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Onayınızı bekleyenler")).toBeTruthy();
    expect(screen.getByText("2 karar")).toBeTruthy();
    expect(screen.getByText("En eskisi 5,5 sa bekliyor")).toBeTruthy();
    expect(screen.getByText("12.500,00 TL")).toBeTruthy();
    expect(screen.getByText("1 malzeme minimum stokun altında")).toBeTruthy();
    expect(screen.getByText("1.500 KG")).toBeTruthy();
    expect(screen.getByText("2 sa 15 dk")).toBeTruthy();
    expect(screen.getByText("Planlandı 4")).toBeTruthy();
    expect(screen.getByText("Stok 40 KG · minimum 100 KG")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("dashboard-shipping"));
    expect(await screen.findByText("SV-2026-00005")).toBeTruthy();
    expect(screen.getByText("3 gün gecikti")).toBeTruthy();
    expect(calls.map((c) => c.url.replace(/^.*\/api\/v1/, ""))).toEqual([
      "/reporting/dashboards/",
      "/reporting/dashboards/management/",
      "/reporting/dashboards/shipping/",
    ]);
  });

  it("tek pano varsa seçim göstermez; depo panosunda geciken emri işaretler", async () => {
    const warehouse: WarehouseDashboard = {
      date: "2026-12-13",
      production_prep: [
        {
          id: 1,
          number: "UE-2026-00001",
          product: "Bulaşık deterjanı",
          planned_date: "2026-12-12",
          status: "APPROVED",
          status_display: "Onaylandı",
          late: true,
        },
      ],
      filling_prep: [],
      shipment_picking: [],
      draft_receipts: 2,
      tasks: { open: 4, overdue: 1 },
      expiring_lot_count: 0,
      critical_stock_count: 0,
    };
    mockServer({
      "GET /reporting/dashboards/": {
        status: 200,
        body: [{ code: "warehouse", title: "Depo panosu" }],
      },
      "GET /reporting/dashboards/warehouse/": { status: 200, body: warehouse },
    });
    await render(
      wrap(<DashboardsScreen user={user({})} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("UE-2026-00001")).toBeTruthy();
    expect(screen.getByText("Gecikti")).toBeTruthy();
    expect(screen.getByText("Gecikmiş: 1")).toBeTruthy();
    expect(screen.queryByTestId("dashboard-warehouse")).toBeNull();
  });

  it("açık pano yoksa bilgi verir; oturum düşerse giriş ekranına döner", async () => {
    mockServer({ "GET /reporting/dashboards/": { status: 200, body: [] } });
    await render(
      wrap(<DashboardsScreen user={user({})} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("Rolünüze açık bir pano yok.")).toBeTruthy();

    jest.restoreAllMocks();
    mockServer({ "GET /reporting/dashboards/": { status: 401, body: { detail: "Giriş yapın." } } });
    const onSessionLost = jest.fn();
    await render(
      wrap(<DashboardsScreen user={user({})} onBack={jest.fn()} onSessionLost={onSessionLost} />),
    );
    await waitFor(() => expect(onSessionLost).toHaveBeenCalled());
  });
});

const node = {
  status: "RELEASED" as const,
  status_display: "Serbest",
  lot_source: "PRODUCTION",
  lot_source_display: "Üretim",
  material_type: "BULK" as const,
  expiry_date: null,
};

const backward: BackwardNode = {
  ...node,
  id: 20,
  lot_no: "DK-2026-0001",
  material_id: 2,
  material_code: "YM-BUL",
  material_name: "Bulaşık dökme",
  unit: "KG",
  quantity: null,
  quantity_unit: null,
  manufactured_at: null,
  supplier_id: null,
  supplier_code: null,
  supplier_name: null,
  supplier_lot_no: "",
  receipt_id: null,
  receipt_number: null,
  receipt_date: null,
  children: [
    {
      ...node,
      id: 11,
      lot_no: "HM-2026-0042",
      material_type: "RAW",
      material_id: 7,
      material_code: "HM-LAS",
      material_name: "LABSA",
      unit: "KG",
      quantity: "120.5000",
      quantity_unit: "KG",
      manufactured_at: null,
      supplier_id: 4,
      supplier_code: "T-004",
      supplier_name: "Kimya A.Ş.",
      supplier_lot_no: "KA-778",
      receipt_id: 3,
      receipt_number: "MK-2026-00003",
      receipt_date: "2026-11-02",
      children: [],
    },
  ],
};

const forward: ForwardNode = {
  ...node,
  id: 20,
  lot_no: "DK-2026-0001",
  material_id: 2,
  material_code: "YM-BUL",
  material_name: "Bulaşık dökme",
  unit: "KG",
  quantity: null,
  quantity_unit: null,
  on_hand: "0",
  shipped: "0",
  returned: "0",
  shipments: [],
  children: [
    {
      ...node,
      id: 30,
      lot_no: "MM-2026-0005",
      material_type: "FINISHED",
      material_id: 9,
      material_code: "MM-BUL-1L",
      material_name: "Bulaşık 1 L",
      unit: "ADET",
      quantity: "500",
      quantity_unit: "KG",
      on_hand: "200",
      shipped: "300",
      returned: "0",
      shipments: [
        {
          lot_id: 30,
          document_number: "SV-2026-00005",
          source_model: "sales.shipment",
          source_id: 5,
          shipped_at: "2026-12-01T10:00:00+03:00",
          quantity: "300",
          customer_id: 1,
          customer_code: "M-001",
          customer_name: "Örnek Market",
        },
      ],
      children: [],
    },
  ],
};

const lotScan = (id: number, lotNo: string) => ({
  kind: "lot",
  code: lotNo,
  lots: [
    {
      id,
      lot_no: lotNo,
      material: 2,
      material_code: "YM-BUL",
      material_name: "Bulaşık dökme",
      material_type: "BULK",
      unit: "KG",
      status: "RELEASED",
      status_display: "Serbest",
      expiry_date: null,
      is_expired: false,
    },
  ],
});

describe("İzlenebilirlik", () => {
  it("okut ekranından gelen lotun geri izini tedarikçi ve mal kabulle gösterir", async () => {
    mockServer({ "GET /traceability/lots/20/backward/": { status: 200, body: backward } });
    await render(
      wrap(
        <TraceScreen
          initialLot={{ id: 20, label: "DK-2026-0001 · YM-BUL - Bulaşık dökme" }}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("HM-2026-0042")).toBeTruthy();
    expect(screen.getAllByTestId("trace-row")).toHaveLength(2);
    expect(screen.getByText("Kullanılan: 120,5 KG")).toBeTruthy();
    expect(screen.getByText("Tedarikçi: Kimya A.Ş.")).toBeTruthy();
    expect(screen.getByText("Tedarikçi lot no: KA-778")).toBeTruthy();
    expect(screen.getByText("Mal kabul: MK-2026-00003 (02.11.2026)")).toBeTruthy();
  });

  it("ileri izlemede stok, sevk ve müşteriyi gösterir; lot okutularak seçilir", async () => {
    mockServer({
      "GET /inventory/scan/": { status: 200, body: lotScan(20, "DK-2026-0001") },
      "GET /traceability/lots/20/forward/": { status: 200, body: forward },
    });
    await render(
      wrap(<TraceScreen initialMode="forward" onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(screen.getByText("İzlemek için bir lot seçin.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("trace-lot"), "DK-2026-0001");
    await fireEvent(screen.getByTestId("trace-lot"), "submitEditing");
    expect(await screen.findByText("MM-2026-0005")).toBeTruthy();
    expect(screen.getByText("Stokta: 200 ADET")).toBeTruthy();
    expect(screen.getByText("Sevk: 300 ADET")).toBeTruthy();
    expect(screen.getByText("SV-2026-00005 · Örnek Market · 300 ADET")).toBeTruthy();
  });

  it("geri çağırmada birden çok lotla simüle eder, özet ve müşterileri gösterir", async () => {
    const recall: RecallResult = {
      selected: [20, 21],
      lots: [],
      stock: [],
      shipments: [],
      customers: [
        {
          customer_id: 1,
          customer_code: "M-001",
          customer_name: "Örnek Market",
          material_id: 9,
          material_code: "MM-BUL-1L",
          material_name: "Bulaşık 1 L",
          unit: "ADET",
          quantity: "300",
          lots: ["MM-2026-0005"],
          documents: ["SV-2026-00005"],
        },
      ],
      summary: {
        lot_count: 4,
        finished_lot_count: 1,
        lots_in_stock: 2,
        shipped_lot_count: 1,
        shipment_count: 1,
        customer_count: 1,
      },
    };
    const { calls } = mockServer({
      "GET /inventory/scan/": [
        { status: 200, body: lotScan(20, "DK-2026-0001") },
        { status: 200, body: lotScan(21, "DK-2026-0002") },
      ],
      "GET /traceability/recall/": { status: 200, body: recall },
    });
    await render(
      wrap(<TraceScreen initialMode="recall" onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    for (const code of ["DK-2026-0001", "DK-2026-0002"]) {
      await fireEvent.changeText(screen.getByTestId("trace-lot"), code);
      await fireEvent(screen.getByTestId("trace-lot"), "submitEditing");
      await screen.findByText(`${code} · YM-BUL - Bulaşık dökme`);
    }
    expect(screen.getByText("Seçili lotlar (2)")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("trace-remove-21"));
    expect(screen.getByText("Seçili lotlar (1)")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("trace-lot"), "DK-2026-0002");
    await fireEvent(screen.getByTestId("trace-lot"), "submitEditing");
    await fireEvent.press(await screen.findByTestId("trace-run"));
    expect(await screen.findByTestId("recall-result")).toBeTruthy();
    expect(screen.getByText("Etkilenen müşteri")).toBeTruthy();
    expect(screen.getByText("M-001 - Örnek Market")).toBeTruthy();
    expect(screen.getByText("Müşteriler (1)")).toBeTruthy();
    const recallCall = calls.find((c) => c.url.includes("/traceability/recall/"));
    expect(recallCall?.url).toMatch(/\?lot=20&lot=21$/);
  });

  it("lot olmayan kodda uyarır", async () => {
    mockServer({
      "GET /inventory/scan/": {
        status: 200,
        body: { kind: "location", code: "L1", lots: [], location: { id: 1, code: "L1" } },
      },
    });
    await render(wrap(<TraceScreen onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.changeText(screen.getByTestId("trace-lot"), "L1");
    await fireEvent(screen.getByTestId("trace-lot"), "submitEditing");
    expect(await screen.findByText(t.wh.notLot)).toBeTruthy();
  });
});
