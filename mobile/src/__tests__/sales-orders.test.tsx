import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Vibration } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { ShipmentDetail } from "../api/sales";
import type { SalesOrderDetail } from "../api/salesOrders";
import type { CurrentUser } from "../api/types";
import { SalesOrderScreen, SalesOrdersScreen } from "../screens/manage/SalesOrdersScreen";
import { SalesOrderFormScreen } from "../screens/sales/SalesOrderFormScreen";
import { ShipmentScreen } from "../screens/sales/ShipmentScreen";
import { ShipmentsScreen } from "../screens/sales/ShipmentsScreen";
import { mockServer } from "../test/fetch";

beforeEach(() => {
  jest.spyOn(Vibration, "vibrate").mockImplementation(() => undefined);
  setCsrfToken("tok");
});
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;

const user = (access: Record<string, string>): CurrentUser => ({
  id: 3,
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

const order = (over: Partial<SalesOrderDetail> = {}): SalesOrderDetail => ({
  id: 10,
  number: "SS-2026-00010",
  status: "DRAFT",
  status_display: "Taslak",
  customer: 1,
  customer_code: "M-001",
  customer_name: "Örnek Market",
  order_date: "2026-12-01",
  requested_delivery_date: "2026-12-10",
  promised_date: null,
  delivery_address: "",
  customer_po_no: "PO-77",
  notes: "",
  line_count: 1,
  has_shortage: false,
  confirmed_at: null,
  confirmed_by_name: null,
  closed_at: null,
  cancel_reason: "",
  cancelled_at: null,
  created_at: "2026-12-01T09:00:00+03:00",
  created_by_name: null,
  min_remaining_shelf_life_days: null,
  is_editable: true,
  lines: [
    {
      id: 51,
      line_no: 1,
      product: 60,
      product_code: "MM-SIVI-1L",
      product_name: "Sıvı deterjan 1 L",
      quantity: "120.0000",
      unit: 4,
      unit_code: "ADET",
      base_quantity: "120.0000",
      base_unit_code: "ADET",
      unit_price: "25.0000",
      currency: "TRY",
      line_total: "3000.00",
      note: "",
      reserved_quantity: "0",
      shipped_quantity: "0",
      shortage_quantity: "0",
      planned_quantity: "0",
      plannable_quantity: "0",
    },
  ],
  totals: [{ currency: "TRY", amount: "3000.00" }],
  reservations: [],
  shipments: [],
  ...over,
});

const confirmed = (over: Partial<SalesOrderDetail> = {}) =>
  order({
    status: "CONFIRMED",
    status_display: "Onaylandı",
    promised_date: "2026-12-12",
    is_editable: false,
    ...over,
  });

const SATIS: Record<string, string> = { "sales.orders": "vca", "sales.shipments": "vc" };

describe("Satış siparişi girişi", () => {
  it("yeni sipariş düğmesi yalnız yazma yetkisiyle görünür", async () => {
    mockServer({ "GET /sales/orders/": { status: 200, body: page([order()]) } });
    const onNew = jest.fn();
    await render(
      wrap(
        <SalesOrdersScreen
          user={user(SATIS)}
          onNew={onNew}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("so-new"));
    expect(onNew).toHaveBeenCalled();
  });

  it("salt okuyan kullanıcı yeni sipariş düğmesini görmez", async () => {
    mockServer({ "GET /sales/orders/": { status: 200, body: page([]) } });
    await render(
      wrap(
        <SalesOrdersScreen
          user={user({ "sales.orders": "v" })}
          onNew={jest.fn()}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await screen.findByTestId("so-search");
    expect(screen.queryByTestId("so-new")).toBeNull();
  });

  it("yeni siparişi müşteri, tarih ve satırla kaydeder; birim mamulün temel birimi gelir", async () => {
    const { calls } = mockServer({
      "GET /masterdata/customers/": {
        status: 200,
        body: page([{ id: 1, code: "M-001", name: "Örnek Market" }]),
      },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([
          {
            id: 60,
            code: "MM-SIVI-1L",
            name: "Sıvı deterjan 1 L",
            base_unit: 4,
            base_unit_code: "ADET",
          },
        ]),
      },
      "POST /sales/orders/": { status: 201, body: order() },
    });
    const onSaved = jest.fn();
    await render(
      wrap(<SalesOrderFormScreen onSaved={onSaved} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    await fireEvent.press(screen.getByTestId("sof-customer"));
    await fireEvent.press(await screen.findByTestId("sof-customer-picker-item-1"));
    await fireEvent.changeText(screen.getByTestId("sof-order-date"), "01.12.2026");
    await fireEvent.changeText(screen.getByTestId("sof-requested"), "10.12.2026");
    await fireEvent.press(screen.getByTestId("sof-product-0"));
    await fireEvent.press(await screen.findByTestId("sof-product-picker-item-60"));
    await fireEvent.changeText(screen.getByTestId("sof-quantity-0"), "120");
    await fireEvent.changeText(screen.getByTestId("sof-price-0"), "25,5");
    await fireEvent.press(screen.getByTestId("sof-currency-0-EUR"));
    await fireEvent.press(screen.getByTestId("sof-save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(10));
    const post = calls.find((call) => call.method === "POST");
    expect(post?.body).toEqual({
      customer: 1,
      order_date: "2026-12-01",
      requested_delivery_date: "2026-12-10",
      promised_date: null,
      delivery_address: "",
      customer_po_no: "",
      notes: "",
      lines: [
        { product: 60, quantity: "120", unit: 4, unit_price: "25.5", currency: "EUR", note: "" },
      ],
    });
  });

  it("satırsız siparişi göndermez", async () => {
    const { calls } = mockServer({});
    await render(
      wrap(
        <SalesOrderFormScreen onSaved={jest.fn()} onBack={jest.fn()} onSessionLost={jest.fn()} />,
      ),
    );
    await fireEvent.press(screen.getByTestId("sof-save"));
    expect(await screen.findByText("En az bir satır ekleyin.")).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it("taslağı satır kimliğiyle PATCH eder", async () => {
    const { calls } = mockServer({
      "GET /sales/orders/10/": { status: 200, body: order() },
      "PATCH /sales/orders/10/": { status: 200, body: order() },
    });
    const onSaved = jest.fn();
    await render(
      wrap(
        <SalesOrderFormScreen
          id={10}
          onSaved={onSaved}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.changeText(await screen.findByTestId("sof-quantity-0"), "150");
    await fireEvent.press(screen.getByTestId("sof-save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(10));
    const patch = calls.find((call) => call.method === "PATCH");
    expect((patch?.body as { lines: unknown }).lines).toEqual([
      {
        id: 51,
        product: 60,
        quantity: "150",
        unit: 4,
        unit_price: "25",
        currency: "TRY",
        note: "",
      },
    ]);
  });
});

async function openOrder(
  doc: SalesOrderDetail,
  routes: Record<string, unknown> = {},
  access = SATIS,
) {
  const server = mockServer({
    "GET /sales/orders/10/": [{ status: 200, body: doc }],
    ...(routes as Record<string, { status: number; body: unknown }>),
  });
  const handlers = { onEdit: jest.fn(), onOpenShipment: jest.fn() };
  await render(
    wrap(
      <SalesOrderScreen
        id={10}
        user={user(access)}
        onEdit={handlers.onEdit}
        onOpenShipment={handlers.onOpenShipment}
        onBack={jest.fn()}
        onSessionLost={jest.fn()}
      />,
    ),
  );
  await screen.findByTestId("so-header");
  return { ...server, ...handlers };
}

describe("Satış siparişi işlemleri", () => {
  it("taslağı termin girerek onaylar", async () => {
    const { calls, onEdit } = await openOrder(order(), {
      "POST /sales/orders/10/confirm/": { status: 200, body: confirmed() },
    });
    await fireEvent.press(screen.getByTestId("so-edit"));
    expect(onEdit).toHaveBeenCalledWith(10);
    await fireEvent.press(screen.getByTestId("so-confirm"));
    await fireEvent.changeText(screen.getByTestId("so-date"), "12.12.2026");
    await fireEvent.press(screen.getByTestId("so-date-confirm"));
    expect(await screen.findByText("Sipariş onaylandı.")).toBeTruthy();
    const post = calls.find((call) => call.url.includes("/confirm/"));
    expect(post?.body).toEqual({ note: "", promised_date: "2026-12-12" });
  });

  it("onay yetkisi olmayan taslağı onaylayamaz ama iptal edebilir", async () => {
    await openOrder(order(), {}, { "sales.orders": "vc" });
    expect(screen.queryByTestId("so-confirm")).toBeNull();
    expect(screen.getByTestId("so-cancel")).toBeTruthy();
  });

  it("onaylı siparişin iptali onay yetkisi ister", async () => {
    await openOrder(confirmed(), {}, { "sales.orders": "vc" });
    expect(screen.queryByTestId("so-cancel")).toBeNull();
  });

  it("termini gerekçeyle değiştirir", async () => {
    const { calls } = await openOrder(confirmed(), {
      "POST /sales/orders/10/promised-date/": { status: 200, body: confirmed() },
    });
    await fireEvent.press(screen.getByTestId("so-promise"));
    await fireEvent.changeText(screen.getByTestId("so-date"), "20.12.2026");
    await fireEvent.changeText(screen.getByTestId("so-date-reason"), "Müşteri istedi");
    await fireEvent.press(screen.getByTestId("so-date-confirm"));
    expect(await screen.findByText("Termin değiştirildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("promised-date"))?.body).toEqual({
      promised_date: "2026-12-20",
      reason: "Müşteri istedi",
    });
  });

  it("eksik satıra lot rezerve eder ve rezervasyonu bırakır", async () => {
    const short = confirmed({
      has_shortage: true,
      lines: [{ ...order().lines[0], reserved_quantity: "100", shortage_quantity: "20" }],
      reservations: [
        {
          id: 70,
          line: 51,
          line_no: 1,
          lot: 77,
          lot_no: "MM-2026-0050",
          expiry_date: "2028-12-01",
          location: 3,
          location_code: "LOKASYON-0003",
          location_type: "STORAGE",
          quantity: "100.0000",
          unit: "ADET",
          status: "ACTIVE",
          status_display: "Aktif",
        },
      ],
    });
    const { calls } = await openOrder(short, {
      "GET /sales/orders/10/candidates/": {
        status: 200,
        body: [
          {
            lot: 78,
            lot_no: "MM-2026-0051",
            expiry_date: "2028-06-01",
            location: 3,
            location_code: "LOKASYON-0003",
            quantity: "50.0000",
            reserved_quantity: "0",
            available_quantity: "50.0000",
            unit: "ADET",
            meets_shelf_life: false,
          },
        ],
      },
      "POST /sales/orders/10/reserve/": { status: 200, body: short },
      "POST /sales/orders/10/release/": { status: 200, body: short },
    });
    await fireEvent.press(screen.getByTestId("so-reserve-51"));
    expect(await screen.findByText("Raf ömrü yetersiz")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("so-cand-78-3"));
    expect(screen.getByTestId("so-reserve-quantity").props.value).toBe("20");
    await fireEvent.press(screen.getByTestId("so-reserve-confirm"));
    expect(await screen.findByText("Rezervasyon güncellendi.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/reserve/"))?.body).toEqual({
      line: 51,
      lot: 78,
      location: 3,
      quantity: "20",
    });
    await fireEvent.press(screen.getByTestId("so-release-70"));
    await fireEvent.press(screen.getByTestId("so-release-confirm"));
    await waitFor(() =>
      expect(calls.find((call) => call.url.includes("/release/"))?.body).toEqual({
        reservation: 70,
        note: "",
      }),
    );
  });

  it("sevkiyat planlar ve sevkiyatı açar", async () => {
    const plannable = confirmed({
      lines: [{ ...order().lines[0], reserved_quantity: "120", plannable_quantity: "120.0000" }],
    });
    const { calls, onOpenShipment } = await openOrder(
      plannable,
      { "POST /sales/shipments/": { status: 201, body: { id: 8, number: "SV-2026-00008" } } },
      { ...SATIS, "sales.picking": "vc" },
    );
    await fireEvent.press(screen.getByTestId("so-plan"));
    await fireEvent.changeText(screen.getByTestId("plan-date"), "11.12.2026");
    await fireEvent.changeText(screen.getByTestId("plan-plate"), "34 ABC 12");
    await fireEvent.changeText(screen.getByTestId("plan-qty-51"), "100");
    await fireEvent.press(screen.getByTestId("plan-confirm"));
    await waitFor(() => expect(onOpenShipment).toHaveBeenCalledWith(8));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      sales_order: 10,
      planned_date: "2026-12-11",
      vehicle_plate: "34 ABC 12",
      driver_name: "",
      carrier: "",
      notes: "",
      lines: [{ order_line: 51, quantity: "100" }],
    });
  });

  it("kısmen sevk edilen siparişi kapatır", async () => {
    const { calls } = await openOrder(
      confirmed({ status: "PARTIALLY_SHIPPED", status_display: "Kısmen sevk edildi" }),
      {
        "POST /sales/orders/10/close/": { status: 200, body: confirmed({ status: "CLOSED" }) },
      },
    );
    await fireEvent.press(screen.getByTestId("so-close"));
    await fireEvent.press(screen.getByTestId("so-close-confirm"));
    expect(await screen.findByText("Sipariş kapandı.")).toBeTruthy();
    expect(calls.some((call) => call.url.includes("/close/"))).toBe(true);
  });

  it("taslağı gerekçeyle iptal eder", async () => {
    const { calls } = await openOrder(order(), {
      "POST /sales/orders/10/cancel/": { status: 200, body: order({ status: "CANCELLED" }) },
    });
    await fireEvent.press(screen.getByTestId("so-cancel"));
    await fireEvent.changeText(screen.getByTestId("so-reason"), "Müşteri vazgeçti");
    await fireEvent.press(screen.getByTestId("so-reason-confirm"));
    expect(await screen.findByText("Sipariş iptal edildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/cancel/"))?.body).toEqual({
      reason: "Müşteri vazgeçti",
    });
  });
});

const shipment = (over: Partial<ShipmentDetail> = {}): ShipmentDetail => ({
  id: 8,
  number: "SV-2026-00008",
  status: "PLANNED",
  status_display: "Planlandı",
  sales_order: 10,
  order_number: "SS-2026-00010",
  customer_code: "M-001",
  customer_name: "Örnek Market",
  planned_date: "2026-12-11",
  loading_location_code: "SEVK-01",
  vehicle_plate: "",
  driver_name: "",
  carrier: "",
  notes: "",
  driver_id_no_masked: "123******01",
  delivery_address: "",
  min_remaining_shelf_life_days: null,
  lines: [],
  picks: [],
  ...over,
});

describe("Sevkiyatlar", () => {
  it("açık sevkiyatları listeler; tümü ve arama istekte gider", async () => {
    const { calls } = mockServer({
      "GET /sales/shipments/": { status: 200, body: page([shipment()]) },
    });
    const onOpen = jest.fn();
    await render(
      wrap(<ShipmentsScreen onOpen={onOpen} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("SV-2026-00008")).toBeTruthy();
    expect(calls[0].url).toContain("status=PLANNED");
    await fireEvent.press(screen.getByTestId("shl-all"));
    await waitFor(() => expect(calls[calls.length - 1].url).not.toContain("status="));
    await fireEvent.changeText(screen.getByTestId("shl-search"), "34 ABC");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=34"));
    await fireEvent.press(screen.getByTestId("shl-8"));
    expect(onOpen).toHaveBeenCalledWith(8);
  });

  it("araç ve şoförü düzenler; boş TC no gönderilmez", async () => {
    const { calls } = mockServer({
      "GET /sales/shipments/8/": { status: 200, body: shipment() },
      "PATCH /sales/shipments/8/": { status: 200, body: shipment({ vehicle_plate: "34 ABC 12" }) },
    });
    const onOpenOrder = jest.fn();
    await render(
      wrap(
        <ShipmentScreen
          id={8}
          user={user({ "sales.shipments": "vc", "sales.orders": "v" })}
          onOpenOrder={onOpenOrder}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Şoför TC: 123******01")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sh-order"));
    expect(onOpenOrder).toHaveBeenCalledWith(10);
    await fireEvent.press(screen.getByTestId("sh-edit"));
    await fireEvent.changeText(screen.getByTestId("sh-plate"), "34 ABC 12");
    await fireEvent.press(screen.getByTestId("sh-header-save"));
    expect(await screen.findByText("Sevkiyat güncellendi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      planned_date: "2026-12-11",
      vehicle_plate: "34 ABC 12",
      driver_name: "",
      carrier: "",
      notes: "",
    });
  });

  it("sevkiyatı gerekçeyle iptal eder", async () => {
    const { calls } = mockServer({
      "GET /sales/shipments/8/": { status: 200, body: shipment() },
      "POST /sales/shipments/8/cancel/": {
        status: 200,
        body: shipment({ status: "CANCELLED", status_display: "İptal" }),
      },
    });
    await render(
      wrap(
        <ShipmentScreen
          id={8}
          user={user({ "sales.shipments": "vc" })}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("sh-cancel"));
    await fireEvent.changeText(screen.getByTestId("sh-cancel-reason"), "Araç gelmedi");
    await fireEvent.press(screen.getByTestId("sh-cancel-confirm"));
    expect(
      await screen.findByText("Sevkiyat iptal edildi; okutulan lotlar yerine döndü."),
    ).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/cancel/"))?.body).toEqual({
      reason: "Araç gelmedi",
    });
    expect(screen.queryByTestId("sh-cancel")).toBeNull();
  });
});
