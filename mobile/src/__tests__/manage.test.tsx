import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { ManagementDashboard, ShippingDashboard, WarehouseDashboard } from "../api/reporting";
import type { BackwardNode, ForwardNode, RecallResult } from "../api/traceability";
import type { CurrentUser } from "../api/types";
import { managementTiles } from "../components/WarehouseTiles";
import { ApprovalsScreen } from "../screens/manage/ApprovalsScreen";
import { DashboardsScreen } from "../screens/manage/DashboardsScreen";
import { PurchaseApprovalScreen } from "../screens/manage/PurchaseApprovalScreen";
import { SalesOrderScreen, SalesOrdersScreen } from "../screens/manage/SalesOrdersScreen";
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
    // Şartlı kabulü yalnız gören onay kutucuğunu görmez; onaylayan görür.
    expect(managementTiles(user({ "quality.conditional": "v" }))).toEqual([]);
    expect(
      managementTiles(user({ "purchasing.over_limit": "va", "sales.orders": "v" })).map(
        (t) => t.page,
      ),
    ).toEqual(["approvals", "salesOrders"]);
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

const decision = {
  id: 4,
  sample: 8,
  sample_number: "NM-2026-00008",
  lot_no: "HM-2026-0042",
  material_code: "HM-LAS",
  material_name: "LABSA",
  decision: "CONDITIONAL_RELEASE",
  decision_display: "Şartlı kabul",
  reason: "pH sınırda",
  decided_by_name: "Lab Kullanıcı",
  decided_at: "2026-12-13T09:00:00+03:00",
  release_location: null,
  release_location_code: null,
  approval_status: "PENDING",
  approval_status_display: "Onay bekliyor",
  approved_by_name: null,
  approved_at: null,
  approval_note: "",
};

const purchase = {
  id: 6,
  number: "SA-2026-00006",
  status: "PENDING_APPROVAL",
  status_display: "Yönetim onayında",
  supplier: 4,
  supplier_code: "T-004",
  supplier_name: "Kimya A.Ş.",
  order_date: "2026-12-12",
  currency: "TRY",
  notes: "",
  total: "48000.00",
  total_try: "48000.00",
  expected_date: "2026-12-20",
  approval_total_try: "48000.00",
  approval_limit_try: "25000.00",
  created_at: "2026-12-12T10:00:00+03:00",
  created_by_name: "Satın alma",
};

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

describe("Onaylar", () => {
  it("şartlı kabulü reddederken not ister, onaylar ve listeyi yeniler", async () => {
    const { calls } = mockServer({
      "GET /quality/decisions/": [
        { status: 200, body: page([decision]) },
        { status: 200, body: page([]) },
      ],
      "POST /quality/decisions/4/review/": { status: 200, body: decision },
    });
    await render(
      wrap(
        <ApprovalsScreen
          user={user({ "quality.conditional": "va" })}
          onOpenOrder={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Gerekçe: pH sınırda")).toBeTruthy();
    // Satın alma onayı yetkisi yok: sipariş bölümü görünmez, istek de gitmez.
    expect(screen.queryByText("Yönetim onayındaki satın alma siparişleri")).toBeNull();

    await fireEvent.press(screen.getByTestId("refuse-4"));
    expect(screen.getByText("Ret nedeni (zorunlu)")).toBeTruthy();
    expect(screen.getByTestId("review-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("review-note"), "Tekrar ölçülsün");
    await fireEvent.press(screen.getByTestId("review-confirm"));
    expect(await screen.findByText("Karar işlendi.")).toBeTruthy();
    expect(await screen.findByText("Onay bekleyen şartlı kabul yok.")).toBeTruthy();
    const review = calls.find((c) => c.method === "POST");
    expect(review?.body).toEqual({ approve: false, note: "Tekrar ölçülsün" });
    expect(calls.some((c) => c.url.includes("/purchasing/"))).toBe(false);
  });

  it("şartlı kabulü yalnız gören onay düğmesi görmez", async () => {
    mockServer({ "GET /quality/decisions/": { status: 200, body: page([decision]) } });
    await render(
      wrap(
        <ApprovalsScreen
          user={user({ "quality.conditional": "v" })}
          onOpenOrder={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByTestId("decision-4")).toBeTruthy();
    expect(screen.queryByTestId("approve-4")).toBeNull();
  });

  it("yönetim onayındaki siparişleri listeler ve açar", async () => {
    mockServer({ "GET /purchasing/orders/": { status: 200, body: page([purchase]) } });
    const onOpenOrder = jest.fn();
    await render(
      wrap(
        <ApprovalsScreen
          user={user({ "purchasing.over_limit": "va" })}
          onOpenOrder={onOpenOrder}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Tutar: 48.000,00 TL")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("purchase-6"));
    expect(onOpenOrder).toHaveBeenCalledWith(6);
  });

  it("siparişi onaylar; taslağa geri göndermede gerekçe ister", async () => {
    const detail = {
      ...purchase,
      can_approve: true,
      lines: [
        {
          id: 1,
          line_no: 1,
          material_code: "HM-LAS",
          material_name: "LABSA",
          quantity: "2000.0000",
          unit_code: "KG",
          unit_price: "24.00",
          line_total: "48000.00",
          expected_date: "2026-12-20",
        },
      ],
    };
    const { calls } = mockServer({
      "GET /purchasing/orders/6/": [
        { status: 200, body: detail },
        { status: 200, body: { ...detail, status: "APPROVED", status_display: "Onaylandı" } },
      ],
      "POST /purchasing/orders/6/approve/": { status: 200, body: detail },
    });
    await render(
      wrap(
        <PurchaseApprovalScreen
          id={6}
          user={user({ "purchasing.over_limit": "va" })}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Onay tutarı 48.000,00 TL · limit 25.000,00 TL")).toBeTruthy();
    expect(screen.getByText("Miktar: 2.000 KG")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("po-return"));
    expect(screen.getByTestId("po-return-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId("po-approve"));
    expect(
      screen.getByText("Sipariş onaylanacak (tutar 48.000,00 TL). Devam edilsin mi?"),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("po-approve-confirm"));
    expect(await screen.findByText("Sipariş onaylandı")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("po-approve")).toBeNull());
    expect(calls.filter((c) => c.method === "POST").map((c) => c.url)).toEqual([
      expect.stringMatching(/\/purchasing\/orders\/6\/approve\/$/),
    ]);
  });

  it("onay yetkisi olmayan siparişte bilgi verir, düğme göstermez", async () => {
    mockServer({
      "GET /purchasing/orders/6/": {
        status: 200,
        body: { ...purchase, can_approve: false, lines: [] },
      },
    });
    await render(
      wrap(
        <PurchaseApprovalScreen
          id={6}
          user={user({ "purchasing.orders": "v" })}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(
      await screen.findByText(
        "Bu siparişi Limit üstü sipariş onayı yetkisi olan onaylar (onay limiti).",
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("po-approve")).toBeNull();
    expect(screen.queryByTestId("po-return")).toBeNull();
  });
});

const salesOrder = {
  id: 10,
  number: "SS-2026-00010",
  status: "PARTIALLY_SHIPPED",
  status_display: "Kısmen sevk edildi",
  customer: 1,
  customer_code: "M-001",
  customer_name: "Örnek Market",
  order_date: "2026-12-01",
  requested_delivery_date: "2026-12-10",
  promised_date: "2026-12-12",
  delivery_address: "",
  customer_po_no: "PO-77",
  notes: "",
  line_count: 1,
  has_shortage: true,
  confirmed_at: null,
  confirmed_by_name: null,
  closed_at: null,
  cancel_reason: "",
  cancelled_at: null,
  created_at: "2026-12-01T09:00:00+03:00",
  created_by_name: null,
};

describe("Satış siparişleri", () => {
  it("açık siparişleri listeler; tümü, eksikli ve arama süzgeçleri istekte gider", async () => {
    const { calls } = mockServer({
      "GET /sales/orders/": { status: 200, body: page([salesOrder]) },
    });
    const onOpen = jest.fn();
    await render(
      wrap(<SalesOrdersScreen onOpen={onOpen} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("SS-2026-00010")).toBeTruthy();
    expect(
      screen.getByText("Sipariş 01.12.2026 · istenen 10.12.2026 · termin 12.12.2026"),
    ).toBeTruthy();
    expect(screen.getByText("Eksik var")).toBeTruthy();
    expect(calls[0].url).toContain("status=CONFIRMED&status=PARTIALLY_SHIPPED");

    await fireEvent.press(screen.getByTestId("so-all"));
    await fireEvent.press(screen.getByTestId("so-shortage"));
    // Art arda değişen süzgeçlerde yalnız son durumun isteği gider.
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("has_shortage=true"));
    expect(calls[calls.length - 1].url).not.toContain("status=");

    await fireEvent.changeText(screen.getByTestId("so-search"), "Örnek");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=%C3%96rnek"));
    await fireEvent.press(screen.getByTestId("so-10"));
    expect(onOpen).toHaveBeenCalledWith(10);
  });

  it("sipariş ayrıntısında satır ilerlemesini, eksiği ve sevkiyatları gösterir", async () => {
    mockServer({
      "GET /sales/orders/10/": {
        status: 200,
        body: {
          ...salesOrder,
          lines: [
            {
              id: 1,
              line_no: 1,
              product_code: "MM-BUL-1L",
              product_name: "Bulaşık 1 L",
              quantity: "50",
              unit_code: "KOLI",
              base_quantity: "600",
              base_unit_code: "ADET",
              reserved_quantity: "100",
              planned_quantity: "0",
              shipped_quantity: "300",
              shortage_quantity: "200",
            },
          ],
          totals: [],
          shipments: [
            {
              id: 5,
              number: "SV-2026-00005",
              status: "DISPATCHED",
              status_display: "Sevk edildi",
              planned_date: "2026-12-05",
              vehicle_plate: "34 ABC 12",
              dispatched_at: "2026-12-05T14:00:00+03:00",
            },
          ],
        },
      },
    });
    await render(wrap(<SalesOrderScreen id={10} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    expect(await screen.findByText("M-001 - Örnek Market")).toBeTruthy();
    expect(screen.getByText("Müşteri sipariş no: PO-77")).toBeTruthy();
    expect(screen.getByText("Miktar: 50 KOLI")).toBeTruthy();
    expect(screen.getByText("Rezerve 100 · planlanan 0 · sevk edilen 300 ADET")).toBeTruthy();
    expect(screen.getByText("Eksik: 200 ADET")).toBeTruthy();
    expect(screen.getByText("SV-2026-00005")).toBeTruthy();
    expect(screen.getByText(/34 ABC 12$/)).toBeTruthy();
  });
});
