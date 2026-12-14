import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { PurchaseOrderDetail, PurchaseRequest } from "../api/purchasing";
import type { CurrentUser } from "../api/types";
import { purchasingTiles } from "../components/WarehouseTiles";
import {
  DeliveriesScreen,
  PerformanceScreen,
  PurchasingSettingsScreen,
} from "../screens/purchasing/InsightScreens";
import { PurchaseOrderFormScreen } from "../screens/purchasing/OrderFormScreen";
import { PurchaseOrderScreen, PurchaseOrdersScreen } from "../screens/purchasing/OrderScreens";
import { PurchaseRequestsScreen, SuggestionsScreen } from "../screens/purchasing/RequestScreens";
import { mockServer } from "../test/fetch";

beforeEach(() => setCsrfToken("tok"));
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;

const user = (access: Record<string, string>, id = 3): CurrentUser => ({
  id,
  username: "u",
  full_name: "U",
  email: "",
  roles: [],
  is_superuser: false,
  is_admin: false,
  access,
  account_type: "staff",
  otp_enabled: false,
  password_change_required: false,
  otp_setup_required: false,
});

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });
const noop = { onBack: jest.fn(), onSessionLost: jest.fn() };

const request = (over: Partial<PurchaseRequest> = {}): PurchaseRequest => ({
  id: 11,
  number: "ST-2026-00011",
  status: "OPEN",
  status_display: "Açık",
  source: "MANUAL",
  source_display: "Elle",
  material: 20,
  material_code: "HM-LABSA",
  material_name: "LABSA",
  unit_code: "KG",
  quantity: "500.0000",
  need_date: "2026-12-20",
  reason: "Stok azaldı",
  order_id: null,
  order_number: null,
  cancel_reason: "",
  created_by: 9,
  created_by_name: "Depo",
  ...over,
});

const order = (over: Partial<PurchaseOrderDetail> = {}): PurchaseOrderDetail => ({
  id: 7,
  number: "SAS-2026-00007",
  status: "DRAFT",
  status_display: "Taslak",
  supplier: 4,
  supplier_code: "T-004",
  supplier_name: "Kimya AŞ",
  supplier_email: "satis@kimya.test",
  order_date: "2026-12-14",
  currency: "TRY",
  exchange_rate: "1.000000",
  notes: "",
  total: "12500.00",
  total_try: "12500.00",
  expected_date: "2026-12-20",
  approved_at: null,
  approved_by_name: null,
  sent_at: null,
  sent_by_name: null,
  sent_to: "",
  closed_note: "",
  cancel_reason: "",
  can_approve: true,
  receipts: [],
  lines: [
    {
      id: 71,
      line_no: 1,
      material: 20,
      material_code: "HM-LABSA",
      material_name: "LABSA",
      quantity: "500.0000",
      unit: 1,
      unit_code: "KG",
      base_quantity: "500.0000",
      base_unit_code: "KG",
      unit_price: "25.0000",
      line_total: "12500.00",
      expected_date: "2026-12-20",
      note: "",
      requests: [11],
      request_numbers: ["ST-2026-00011"],
      received_quantity: "0",
      pending_quantity: "500.0000",
    },
  ],
  ...over,
});

const BUYER = {
  "purchasing.orders": "vca",
  "purchasing.requests": "vc",
  "purchasing.deliveries": "vc",
  "sensitive.prices": "v",
};

describe("Satın alma kutucukları", () => {
  it("yetkiye göre görünür", () => {
    expect(purchasingTiles(user(BUYER)).map((tile) => tile.page)).toEqual([
      "pchOrders",
      "pRequests",
      "pDeliveries",
    ]);
    expect(purchasingTiles(user({}))).toEqual([]);
  });
});

describe("Satın alma talepleri", () => {
  it("listeler, süzer; kendi talebini düzenler, başkasınınkini düzenleyemez", async () => {
    const { calls } = mockServer({
      "GET /purchasing/requests/": {
        status: 200,
        body: page([request(), request({ id: 12, number: "ST-2026-00012", created_by: 3 })]),
      },
    });
    await render(
      wrap(<PurchaseRequestsScreen user={user({ "purchasing.requests": "vc" })} {...noop} />),
    );
    expect(await screen.findByText("ST-2026-00011")).toBeTruthy();
    expect(screen.queryByTestId("pq-edit-11")).toBeNull();
    expect(screen.getByTestId("pq-edit-12")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("pq-status-OPEN"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("status=OPEN"));
  });

  it("yeni talep açar", async () => {
    const { calls } = mockServer({
      "GET /purchasing/requests/": { status: 200, body: page([]) },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([
          { id: 20, code: "HM-LABSA", name: "LABSA", base_unit: 1, base_unit_code: "KG" },
        ]),
      },
      "POST /purchasing/requests/": { status: 201, body: request() },
    });
    await render(wrap(<PurchaseRequestsScreen user={user(BUYER)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("pq-new"));
    await fireEvent.press(screen.getByTestId("pq-material"));
    await fireEvent.press(await screen.findByTestId("pq-material-picker-item-20"));
    await fireEvent.changeText(screen.getByTestId("pq-quantity"), "250,5");
    await fireEvent.changeText(screen.getByTestId("pq-date"), "20.12.2026");
    await fireEvent.press(screen.getByTestId("pq-save"));
    expect(await screen.findByText("Talep kaydedildi.")).toBeTruthy();
    const post = calls.find((call) => call.method === "POST");
    expect(post?.body).toEqual({
      material: 20,
      quantity: "250.5",
      need_date: "2026-12-20",
      reason: "",
    });
    expect(calls.find((c) => c.url.includes("materials"))?.url).toContain(
      "material_type__in=RAW%2CPACKAGING",
    );
  });

  it("talebi gerekçeyle iptal eder", async () => {
    const { calls } = mockServer({
      "GET /purchasing/requests/": { status: 200, body: page([request()]) },
      "POST /purchasing/requests/11/cancel/": {
        status: 200,
        body: request({ status: "CANCELLED" }),
      },
    });
    await render(wrap(<PurchaseRequestsScreen user={user(BUYER)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("pq-cancel-11"));
    await fireEvent.changeText(screen.getByTestId("pq-cancel-reason"), "Gerek kalmadı");
    await fireEvent.press(screen.getByTestId("pq-cancel-confirm"));
    expect(await screen.findByText("Talep iptal edildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ reason: "Gerek kalmadı" });
  });

  it("öneriden talep açar", async () => {
    const { calls } = mockServer({
      "GET /purchasing/suggestions/": {
        status: 200,
        body: [
          {
            material: 20,
            material_code: "HM-LABSA",
            material_name: "LABSA",
            unit_code: "KG",
            demand: "800",
            min_stock: "200",
            free_stock: "300",
            open_orders: "0",
            open_requests: "0",
            suggested: "700.0000",
            need_date: "2026-12-18",
            sources: [
              { order_number: "UE-2026-00003", planned_date: "2026-12-18", quantity: "800" },
            ],
          },
        ],
      },
      "POST /purchasing/requests/": { status: 201, body: request() },
    });
    await render(wrap(<SuggestionsScreen user={user(BUYER)} {...noop} />));
    expect(await screen.findByText("UE-2026-00003")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("ps-create-20"));
    await fireEvent.press(screen.getByTestId("pq-save"));
    await waitFor(() =>
      expect(calls.find((c) => c.method === "POST")?.body).toEqual({
        material: 20,
        quantity: "700",
        need_date: "2026-12-18",
        reason: "",
      }),
    );
  });
});

describe("Satın alma siparişleri", () => {
  it("listeler; yeni sipariş ve açma", async () => {
    const { calls } = mockServer({
      "GET /purchasing/orders/": { status: 200, body: page([order()]) },
    });
    const onOpen = jest.fn();
    const onNew = jest.fn();
    await render(
      wrap(<PurchaseOrdersScreen user={user(BUYER)} onOpen={onOpen} onNew={onNew} {...noop} />),
    );
    expect(await screen.findByText("SAS-2026-00007")).toBeTruthy();
    expect(screen.getByText(/12\.500,00 TRY/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("pch-search"), "Kimya");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=Kimya"));
    await fireEvent.press(screen.getByTestId("pch-new"));
    expect(onNew).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("pch-7"));
    expect(onOpen).toHaveBeenCalledWith(7);
  });

  it("fiyat yetkisi yoksa tutar görünmez", async () => {
    mockServer({
      "GET /purchasing/orders/7/": {
        status: 200,
        body: order({ total: undefined, lines: [{ ...order().lines[0], unit_price: undefined }] }),
      },
    });
    await render(
      wrap(
        <PurchaseOrderScreen
          id={7}
          user={user({ "purchasing.orders": "v" })}
          onEdit={jest.fn()}
          {...noop}
        />,
      ),
    );
    expect(
      await screen.findByText("Tutarlar yalnızca satın alma ve yönetime görünür."),
    ).toBeTruthy();
    expect(screen.queryByTestId("pch-approve")).toBeTruthy();
    expect(screen.queryByTestId("pch-edit")).toBeNull();
  });

  it("taslağı onaylar", async () => {
    const { calls } = mockServer({
      "GET /purchasing/orders/7/": [
        { status: 200, body: order() },
        { status: 200, body: order({ status: "APPROVED", status_display: "Onaylandı" }) },
      ],
      "POST /purchasing/orders/7/approve/": { status: 200, body: order({ status: "APPROVED" }) },
    });
    await render(
      wrap(<PurchaseOrderScreen id={7} user={user(BUYER)} onEdit={jest.fn()} {...noop} />),
    );
    expect(await screen.findByText("ST-2026-00011", { exact: false })).toBeTruthy();
    await fireEvent.press(screen.getByTestId("pch-approve"));
    await fireEvent.press(screen.getByTestId("pch-approve-confirm"));
    expect(await screen.findByText("Sipariş onaylandı.")).toBeTruthy();
    expect(calls.some((c) => c.method === "POST" && c.url.endsWith("/approve/"))).toBe(true);
  });

  it("limit üstünde yönetim onayına gönderir", async () => {
    const { calls } = mockServer({
      "GET /purchasing/orders/7/": { status: 200, body: order({ can_approve: false }) },
      "POST /purchasing/orders/7/submit/": {
        status: 200,
        body: order({ status: "PENDING_APPROVAL" }),
      },
    });
    await render(
      wrap(<PurchaseOrderScreen id={7} user={user(BUYER)} onEdit={jest.fn()} {...noop} />),
    );
    expect(await screen.findByTestId("pch-submit")).toBeTruthy();
    expect(screen.queryByTestId("pch-approve")).toBeNull();
    await fireEvent.press(screen.getByTestId("pch-submit"));
    await fireEvent.press(screen.getByTestId("pch-submit-confirm"));
    expect(await screen.findByText("Sipariş yönetim onayına gönderildi.")).toBeTruthy();
    expect(calls.some((c) => c.url.endsWith("/submit/"))).toBe(true);
  });

  it("onaylı siparişi e-postasız gönderildi işaretler", async () => {
    const { calls } = mockServer({
      "GET /purchasing/orders/7/": {
        status: 200,
        body: order({ status: "APPROVED", supplier_email: "" }),
      },
      "POST /purchasing/orders/7/send/": { status: 200, body: order({ status: "SENT" }) },
    });
    await render(
      wrap(<PurchaseOrderScreen id={7} user={user(BUYER)} onEdit={jest.fn()} {...noop} />),
    );
    await fireEvent.press(await screen.findByTestId("pch-send"));
    expect(screen.getByText("Gönderildi olarak işaretlenir (e-postasız).")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("pch-send-confirm"));
    expect(await screen.findByText("Sipariş gönderildi.")).toBeTruthy();
    expect(calls.find((c) => c.url.endsWith("/send/"))?.body).toEqual({ email: "" });
  });

  it("siparişten taslak mal kabul açar ve kabul ekranına gider", async () => {
    const sent = order({ status: "SENT", status_display: "Gönderildi" });
    const { calls } = mockServer({
      "GET /purchasing/orders/7/": { status: 200, body: sent },
      "GET /masterdata/locations/": {
        status: 200,
        body: page([
          {
            id: 9,
            code: "KARANTINA",
            name: "Karantina",
            warehouse_code: "D1",
            location_type: "QUARANTINE",
          },
        ]),
      },
      "POST /purchasing/orders/7/receive/": {
        status: 201,
        body: { id: 300, number: "MK-2026-00300" },
      },
    });
    const onReceipt = jest.fn();
    await render(
      wrap(
        <PurchaseOrderScreen
          id={7}
          user={user(BUYER)}
          onEdit={jest.fn()}
          onReceipt={onReceipt}
          {...noop}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("pch-receive"));
    expect(screen.getByTestId("rcv-qty-71").props.value).toBe("500");
    await fireEvent.changeText(screen.getByTestId("rcv-qty-71"), "480");
    await fireEvent.changeText(screen.getByTestId("rcv-lot-71"), "TL-55");
    await fireEvent.changeText(screen.getByTestId("rcv-exp-71"), "01.12.2027");
    await fireEvent.changeText(screen.getByTestId("rcv-note-no"), "IRS-1");
    await fireEvent.press(screen.getByTestId("rcv-quarantine"));
    await fireEvent.press(await screen.findByTestId("rcv-location-picker-item-9"));
    await fireEvent.press(screen.getByTestId("rcv-confirm"));
    await waitFor(() => expect(onReceipt).toHaveBeenCalledWith(300));
    expect(calls.find((c) => c.url.endsWith("/receive/"))?.body).toEqual({
      receipt_date: expect.any(String),
      delivery_note_no: "IRS-1",
      quarantine_location: 9,
      storage_location: null,
      note: "",
      lines: [
        {
          order_line: 71,
          quantity: "480",
          supplier_lot_no: "TL-55",
          manufactured_at: null,
          expiry_date: "2027-12-01",
        },
      ],
    });
  });

  it("kısmen teslim alınmışı gerekçeyle kapatır; onaylıyı iptal etmek onay yetkisi ister", async () => {
    const { calls } = mockServer({
      "GET /purchasing/orders/7/": { status: 200, body: order({ status: "PARTIALLY_RECEIVED" }) },
      "POST /purchasing/orders/7/close/": { status: 200, body: order({ status: "RECEIVED" }) },
    });
    await render(
      wrap(
        <PurchaseOrderScreen
          id={7}
          user={user({ "purchasing.orders": "vc" })}
          onEdit={jest.fn()}
          {...noop}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("pch-close"));
    expect(screen.queryByTestId("pch-cancel")).toBeNull();
    await fireEvent.changeText(screen.getByTestId("pch-note"), "Kalan gelmeyecek");
    await fireEvent.press(screen.getByTestId("pch-note-confirm"));
    expect(await screen.findByText("Sipariş kapatıldı.")).toBeTruthy();
    expect(calls.find((c) => c.url.endsWith("/close/"))?.body).toEqual({
      note: "Kalan gelmeyecek",
    });
  });

  it("formda satır doldurur, açık talebi bağlar ve kaydeder", async () => {
    const { calls } = mockServer({
      "GET /masterdata/suppliers/": {
        status: 200,
        body: page([{ id: 4, code: "T-004", name: "Kimya AŞ" }]),
      },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([
          { id: 20, code: "HM-LABSA", name: "LABSA", base_unit: 1, base_unit_code: "KG" },
        ]),
      },
      "GET /purchasing/requests/": { status: 200, body: page([request()]) },
      "POST /purchasing/orders/": { status: 201, body: order() },
    });
    const onSaved = jest.fn();
    await render(wrap(<PurchaseOrderFormScreen user={user(BUYER)} onSaved={onSaved} {...noop} />));
    await fireEvent.press(screen.getByTestId("pof-supplier"));
    await fireEvent.press(await screen.findByTestId("pof-supplier-picker-item-4"));
    await fireEvent.press(screen.getByTestId("pof-currency-EUR"));
    await fireEvent.changeText(screen.getByTestId("pof-rate"), "36,5");
    await fireEvent.press(screen.getByTestId("pof-material-0"));
    await fireEvent.press(await screen.findByTestId("pof-material-picker-item-20"));
    await fireEvent.changeText(screen.getByTestId("pof-quantity-0"), "500");
    await fireEvent.changeText(screen.getByTestId("pof-price-0"), "1,25");
    await fireEvent.changeText(screen.getByTestId("pof-expected-0"), "20.12.2026");
    await fireEvent.press(await screen.findByTestId("pof-req-11"));
    await fireEvent.press(screen.getByTestId("pof-save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7));
    const post = calls.find((c) => c.method === "POST");
    expect(post?.body).toEqual({
      supplier: 4,
      order_date: expect.any(String),
      currency: "EUR",
      exchange_rate: "36.5",
      notes: "",
      lines: [
        {
          material: 20,
          quantity: "500",
          unit: 1,
          unit_price: "1.25",
          expected_date: "2026-12-20",
          note: "",
          requests: [11],
        },
      ],
    });
    expect(calls.find((c) => c.url.includes("/purchasing/requests/"))?.url).toContain(
      "material=20",
    );
  });
});

describe("Teslimat, performans, ayarlar", () => {
  it("geciken teslimatı işaretler ve siparişi açar", async () => {
    mockServer({
      "GET /purchasing/expected-deliveries/": {
        status: 200,
        body: [
          {
            order_line: 71,
            order_id: 7,
            order_number: "SAS-2026-00007",
            supplier_name: "Kimya AŞ",
            material_code: "HM-LABSA",
            material_name: "LABSA",
            base_unit_code: "KG",
            base_quantity: "500",
            received_quantity: "0",
            pending_quantity: "500",
            expected_date: "2026-12-01",
            is_late: true,
          },
        ],
      },
    });
    const onOpenOrder = jest.fn();
    await render(wrap(<DeliveriesScreen user={user(BUYER)} onOpenOrder={onOpenOrder} {...noop} />));
    expect(await screen.findByText("Gecikti")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("pd-71"));
    expect(onOpenOrder).toHaveBeenCalledWith(7);
  });

  it("performansı tarih aralığıyla getirir", async () => {
    const { calls } = mockServer({
      "GET /purchasing/supplier-performance/": {
        status: 200,
        body: [
          {
            supplier: 4,
            supplier_code: "T-004",
            supplier_name: "Kimya AŞ",
            due_lines: 4,
            on_time_lines: 3,
            on_time_rate: "75.0",
            received_lots: 5,
            rejected_lots: 1,
            reject_rate: "20.0",
          },
        ],
      },
    });
    await render(wrap(<PerformanceScreen {...noop} />));
    expect(await screen.findByText(/Zamanında 3 \/ 4 satır/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("perf-from"), "01.11.2026");
    await fireEvent.changeText(screen.getByTestId("perf-to"), "30.11.2026");
    await fireEvent.press(screen.getByTestId("perf-apply"));
    await waitFor(() =>
      expect(calls[calls.length - 1].url).toContain("date_from=2026-11-01&date_to=2026-11-30"),
    );
  });

  it("ayarları kaydeder; boş limit null gider", async () => {
    const settings = {
      approval_limit_try: "50000.00",
      over_receipt_tolerance_pct: "5.00",
      updated_at: "2026-12-01T10:00:00+03:00",
      updated_by_name: "Yönetim",
    };
    const { calls } = mockServer({
      "GET /purchasing/settings/": { status: 200, body: settings },
      "PATCH /purchasing/settings/": {
        status: 200,
        body: { ...settings, approval_limit_try: null },
      },
    });
    await render(
      wrap(<PurchasingSettingsScreen user={user({ "purchasing.settings": "vc" })} {...noop} />),
    );
    expect((await screen.findByTestId("pset-limit")).props.value).toBe("50000");
    await fireEvent.changeText(screen.getByTestId("pset-limit"), "");
    await fireEvent.press(screen.getByTestId("pset-save"));
    expect(await screen.findByText("Ayarlar kaydedildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({
      approval_limit_try: null,
      over_receipt_tolerance_pct: "5",
    });
  });

  it("değiştirme yetkisi yoksa ayar salt okunur", async () => {
    mockServer({
      "GET /purchasing/settings/": {
        status: 200,
        body: {
          approval_limit_try: null,
          over_receipt_tolerance_pct: "0",
          updated_at: "2026-12-01T10:00:00+03:00",
          updated_by_name: null,
        },
      },
    });
    await render(
      wrap(<PurchasingSettingsScreen user={user({ "purchasing.settings": "v" })} {...noop} />),
    );
    expect((await screen.findByTestId("pset-limit")).props.editable).toBe(false);
    expect(screen.queryByTestId("pset-save")).toBeNull();
  });
});
