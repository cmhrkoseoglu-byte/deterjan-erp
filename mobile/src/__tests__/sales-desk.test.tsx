import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { CustomerReturnDetail } from "../api/returns";
import type { CurrentUser } from "../api/types";
import { salesTiles } from "../components/WarehouseTiles";
import { PortalRequestScreen, PortalRequestsScreen } from "../screens/sales/PortalRequestsScreens";
import { ReturnFormScreen, ReturnScreen, ReturnsScreen } from "../screens/sales/ReturnsScreens";
import { CustomerTrackingScreen, TrackingScreen } from "../screens/sales/TrackingScreens";
import { mockServer } from "../test/fetch";

beforeEach(() => setCsrfToken("tok"));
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

const doc = (over: Partial<CustomerReturnDetail> = {}): CustomerReturnDetail => ({
  id: 5,
  number: "IA-2026-00005",
  status: "DRAFT",
  status_display: "Taslak",
  cancel_reason: "",
  received_at: null,
  received_by_name: null,
  closed_at: null,
  customer: 1,
  customer_code: "M-001",
  customer_name: "Örnek Market",
  shipment: null,
  shipment_number: null,
  return_date: "2026-12-14",
  reason: "Ambalaj hasarlı",
  quarantine_location: 9,
  quarantine_location_code: "KARANTINA",
  note: "",
  line_count: 1,
  lines: [
    {
      id: 41,
      line_no: 1,
      product: 60,
      product_code: "MM-SIVI-1L",
      product_name: "Sıvı deterjan 1 L",
      lot: 77,
      lot_no: "MM-2026-0050",
      quantity: "12.0000",
      unit: 4,
      unit_code: "ADET",
      disposition: "PENDING",
      disposition_display: "Karar bekliyor",
    },
  ],
  ...over,
});

const FULL = { "returns.returns": "vc", "returns.receiving": "vc" };

describe("İade kutucuğu", () => {
  it("iade ya da iade kabul yetkisiyle görünür", () => {
    expect(salesTiles(user({ "returns.receiving": "v" })).map((tile) => tile.page)).toEqual([
      "returns",
    ]);
    expect(salesTiles(user({})).map((tile) => tile.page)).toEqual([]);
  });
});

describe("İadeler", () => {
  it("listeler, durum ve arama süzgeci istekte gider", async () => {
    const { calls } = mockServer({ "GET /returns/": { status: 200, body: page([doc()]) } });
    const onOpen = jest.fn();
    const onNew = jest.fn();
    await render(
      wrap(
        <ReturnsScreen
          user={user(FULL)}
          onOpen={onOpen}
          onNew={onNew}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("IA-2026-00005")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rt-status-RECEIVED"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("status=RECEIVED"));
    await fireEvent.changeText(screen.getByTestId("rt-search"), "MM-2026");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=MM-2026"));
    await fireEvent.press(screen.getByTestId("rt-new"));
    expect(onNew).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("rt-5"));
    expect(onOpen).toHaveBeenCalledWith(5);
  });

  it("taslağı teslim alır", async () => {
    const { calls } = mockServer({
      "GET /returns/5/": [{ status: 200, body: doc() }],
      "POST /returns/5/receive/": {
        status: 200,
        body: doc({ status: "RECEIVED", status_display: "Teslim alındı" }),
      },
    });
    await render(
      wrap(
        <ReturnScreen
          id={5}
          user={user(FULL)}
          onEdit={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("rt-receive"));
    await fireEvent.press(screen.getByTestId("rt-receive-confirm"));
    expect(await screen.findByText("İade teslim alındı; laboratuvara numune açıldı.")).toBeTruthy();
    expect(calls.some((call) => call.url.includes("/receive/"))).toBe(true);
  });

  it("yalnız iade yetkisi olan teslim alamaz, iptal eder", async () => {
    const { calls } = mockServer({
      "GET /returns/5/": { status: 200, body: doc() },
      "POST /returns/5/cancel/": { status: 200, body: doc({ status: "CANCELLED" }) },
    });
    await render(
      wrap(
        <ReturnScreen
          id={5}
          user={user({ "returns.returns": "vc" })}
          onEdit={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await screen.findByTestId("rt-header");
    expect(screen.queryByTestId("rt-receive")).toBeNull();
    await fireEvent.press(screen.getByTestId("rt-cancel"));
    await fireEvent.changeText(screen.getByTestId("rt-note"), "Yanlış giriş");
    await fireEvent.press(screen.getByTestId("rt-note-confirm"));
    expect(await screen.findByText("İade iptal edildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/cancel/"))?.body).toEqual({
      reason: "Yanlış giriş",
    });
  });

  it("imha kararlı satırı imha eder; lot ve numune açılır", async () => {
    const received = doc({
      status: "RECEIVED",
      status_display: "Teslim alındı",
      lines: [
        {
          ...doc().lines[0],
          disposition: "SCRAP",
          disposition_display: "İmha",
          sample: 30,
          sample_number: "NM-2026-00030",
        },
      ],
    });
    const { calls } = mockServer({
      "GET /returns/5/": { status: 200, body: received },
      "POST /returns/5/lines/41/scrap/": { status: 200, body: received },
    });
    const onOpenLot = jest.fn();
    const onOpenSample = jest.fn();
    await render(
      wrap(
        <ReturnScreen
          id={5}
          user={user(FULL)}
          onEdit={jest.fn()}
          onOpenLot={onOpenLot}
          onOpenSample={onOpenSample}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByText("Numune NM-2026-00030"));
    expect(onOpenSample).toHaveBeenCalledWith(30);
    await fireEvent.press(screen.getByText("MM-2026-0050 · 12 ADET"));
    expect(onOpenLot).toHaveBeenCalledWith(77);
    await fireEvent.press(screen.getByTestId("rt-scrap-41"));
    await fireEvent.press(screen.getByTestId("rt-note-confirm"));
    expect(await screen.findByText("İmha kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/scrap/"))?.body).toEqual({ note: "" });
  });

  it("yeni iadeyi müşteri, sevkiyat, karantina ve lotlu satırla kaydeder", async () => {
    const { calls } = mockServer({
      "GET /masterdata/customers/": {
        status: 200,
        body: page([{ id: 1, code: "M-001", name: "Örnek Market" }]),
      },
      "GET /returns/shipments/": {
        status: 200,
        body: page([
          {
            id: 8,
            number: "SV-2026-00008",
            order_number: "SS-2026-00010",
            planned_date: "2026-12-11",
          },
        ]),
      },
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
      "GET /inventory/lots/": {
        status: 200,
        body: page([
          {
            id: 77,
            lot_no: "MM-2026-0050",
            material: 60,
            expiry_date: "2028-12-01",
            status: "RELEASED",
            status_display: "Serbest",
          },
        ]),
      },
      "POST /returns/": { status: 201, body: doc() },
    });
    const onSaved = jest.fn();
    await render(
      wrap(<ReturnFormScreen onSaved={onSaved} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    await fireEvent.press(screen.getByTestId("rtf-customer"));
    await fireEvent.press(await screen.findByTestId("rtf-customer-picker-item-1"));
    await fireEvent.press(screen.getByTestId("rtf-shipment"));
    await fireEvent.press(await screen.findByTestId("rtf-shipment-picker-item-8"));
    await fireEvent.changeText(screen.getByTestId("rtf-date"), "14.12.2026");
    await fireEvent.press(screen.getByTestId("rtf-location"));
    await fireEvent.press(await screen.findByTestId("rtf-location-picker-item-9"));
    await fireEvent.changeText(screen.getByTestId("rtf-reason"), "Ambalaj hasarlı");
    await fireEvent.press(screen.getByTestId("rtf-product-0"));
    await fireEvent.press(await screen.findByTestId("rtf-product-picker-item-60"));
    await fireEvent.press(screen.getByTestId("rtf-lot-0"));
    await fireEvent.press(await screen.findByTestId("rtf-lot-picker-item-77"));
    await fireEvent.changeText(screen.getByTestId("rtf-quantity-0"), "12");
    await fireEvent.press(screen.getByTestId("rtf-save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(5));
    expect(calls.find((call) => call.url.includes("/inventory/lots/"))?.url).toContain(
      "material=60",
    );
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      customer: 1,
      shipment: 8,
      return_date: "2026-12-14",
      reason: "Ambalaj hasarlı",
      quarantine_location: 9,
      note: "",
      lines: [{ product: 60, lot: 77, quantity: "12", unit: 4 }],
    });
  });

  it("lotu eksik satırı göndermez", async () => {
    const { calls } = mockServer({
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
    });
    await render(
      wrap(<ReturnFormScreen onSaved={jest.fn()} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    await fireEvent.press(screen.getByTestId("rtf-product-0"));
    await fireEvent.press(await screen.findByTestId("rtf-product-picker-item-60"));
    await fireEvent.changeText(screen.getByTestId("rtf-quantity-0"), "12");
    await fireEvent.press(screen.getByTestId("rtf-save"));
    expect(await screen.findByText("Satırlarda ürün, lot, miktar ve birim zorunlu.")).toBeTruthy();
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });
});

const request = {
  id: 3,
  number: "PT-2026-00003",
  status: "SUBMITTED" as const,
  status_display: "Karar bekliyor",
  requested_delivery_date: "2026-12-20",
  customer_po_no: "PO-9",
  delivery_address: "",
  note: "",
  lines: [
    {
      line_no: 1,
      product: 60,
      product_code: "MM-SIVI-1L",
      product_name: "Sıvı deterjan 1 L",
      quantity: "240.0000",
      unit: 4,
      unit_code: "ADET",
    },
  ],
  reject_reason: "",
  order_number: null,
  created_at: "2026-12-14T09:00:00+03:00",
  decided_at: null,
  customer: 1,
  customer_code: "M-001",
  customer_name: "Örnek Market",
  created_by_name: "Portal Kullanıcı",
  decided_by_name: "",
  sales_order: null,
};

describe("Portal talepleri", () => {
  it("karar bekleyenleri listeler, hepsi süzgeci durumu kaldırır", async () => {
    const { calls } = mockServer({
      "GET /portal/requests/": { status: 200, body: page([request]) },
    });
    const onOpen = jest.fn();
    await render(
      wrap(<PortalRequestsScreen onOpen={onOpen} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("MM-SIVI-1L × 240 ADET")).toBeTruthy();
    expect(calls[0].url).toContain("status=SUBMITTED");
    await fireEvent.press(screen.getByTestId("pr-all"));
    await waitFor(() => expect(calls[calls.length - 1].url).not.toContain("status="));
    await fireEvent.press(screen.getByTestId("pr-3"));
    expect(onOpen).toHaveBeenCalledWith(3);
  });

  it("talebi siparişe çevirir ve siparişi açar", async () => {
    mockServer({
      "GET /portal/requests/3/": { status: 200, body: request },
      "POST /portal/requests/3/convert/": {
        status: 200,
        body: { ...request, status: "CONVERTED", sales_order: 10, order_number: "SS-2026-00010" },
      },
    });
    const onOpenOrder = jest.fn();
    await render(
      wrap(
        <PortalRequestScreen
          id={3}
          user={user({ "sales.orders": "vc" })}
          onOpenOrder={onOpenOrder}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("pr-convert"));
    await fireEvent.press(screen.getByTestId("pr-convert-confirm"));
    await waitFor(() => expect(onOpenOrder).toHaveBeenCalledWith(10));
  });

  it("gerekçeyle reddeder", async () => {
    const { calls } = mockServer({
      "GET /portal/requests/3/": { status: 200, body: request },
      "POST /portal/requests/3/reject/": {
        status: 200,
        body: { ...request, status: "REJECTED", reject_reason: "Stok yok" },
      },
    });
    await render(
      wrap(
        <PortalRequestScreen
          id={3}
          user={user({ "sales.orders": "vc" })}
          onOpenOrder={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("pr-reject"));
    await fireEvent.changeText(screen.getByTestId("pr-reason"), "Stok yok");
    await fireEvent.press(screen.getByTestId("pr-reject-confirm"));
    expect(await screen.findByText("Talep reddedildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/reject/"))?.body).toEqual({
      reason: "Stok yok",
    });
  });

  it("salt okuyan çevirme ve ret düğmelerini görmez", async () => {
    mockServer({ "GET /portal/requests/3/": { status: 200, body: request } });
    await render(
      wrap(
        <PortalRequestScreen
          id={3}
          user={user({ "sales.orders": "v" })}
          onOpenOrder={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await screen.findByTestId("pr-header");
    expect(screen.queryByTestId("pr-convert")).toBeNull();
    expect(screen.queryByTestId("pr-reject")).toBeNull();
  });
});

describe("Sipariş takibi", () => {
  it("müşterileri listeler; geciken süzgeci ve arama istekte gider", async () => {
    const { calls } = mockServer({
      "GET /sales/tracking/customers/": {
        status: 200,
        body: page([
          {
            id: 1,
            code: "M-001",
            name: "Örnek Market",
            open_orders: 3,
            late_orders: 1,
            due_soon: 2,
            oldest_due_date: "2026-12-01",
            max_days_late: 13,
          },
        ]),
      },
    });
    const onOpen = jest.fn();
    await render(
      wrap(<TrackingScreen onOpen={onOpen} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("3 açık · 1 geciken · 2 yakında")).toBeTruthy();
    expect(screen.getByText("En uzun gecikme 13 gün")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("trk-late"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("late=true"));
    await fireEvent.changeText(screen.getByTestId("trk-search"), "Örnek");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search="));
    await fireEvent.press(screen.getByTestId("trk-1"));
    expect(onOpen).toHaveBeenCalledWith(1);
  });

  it("müşteri kartı, gecikmiş sipariş ve sevk edilen lotları gösterir", async () => {
    const { calls } = mockServer({
      "GET /masterdata/customers/1/": {
        status: 200,
        body: { id: 1, code: "M-001", name: "Örnek Market", phone: "0212 000 00 00" },
      },
      "GET /sales/tracking/orders/": {
        status: 200,
        body: page([
          {
            id: 10,
            number: "SS-2026-00010",
            status: "CONFIRMED",
            status_display: "Onaylandı",
            order_date: "2026-12-01",
            promised_date: "2026-12-05",
            due_date: "2026-12-05",
            days_late: 9,
            is_late: true,
            customer_po_no: "",
            lines: [
              {
                id: 51,
                line_no: 1,
                product_code: "MM-SIVI-1L",
                product_name: "Sıvı deterjan 1 L",
                quantity: "10.0000",
                unit_code: "KOLI",
                base_unit_code: "ADET",
                shipped_quantity: "60",
                planned_quantity: "0",
                remaining_quantity: "60",
                shipped_in_unit: "5.0000",
              },
            ],
            shipments: [
              {
                id: 8,
                number: "SV-2026-00008",
                status_display: "Sevk edildi",
                planned_date: "2026-12-04",
                dispatched_at: "2026-12-04T10:00:00+03:00",
              },
            ],
            totals: [],
          },
        ]),
      },
      "GET /sales/shipped-lots/": {
        status: 200,
        body: {
          count: 1,
          next: null,
          previous: null,
          results: [
            {
              id: 90,
              shipment_number: "SV-2026-00008",
              order_number: "SS-2026-00010",
              dispatched_at: "2026-12-04T10:00:00+03:00",
              product_code: "MM-SIVI-1L",
              product_name: "Sıvı deterjan 1 L",
              lot: 77,
              lot_no: "MM-2026-0050",
              expiry_date: null,
              quantity: "60.0000",
            },
          ],
        },
      },
    });
    const onOpenOrder = jest.fn();
    await render(
      wrap(
        <CustomerTrackingScreen
          id={1}
          user={user({ "sales.orders": "v", "sales.shipped_lots": "v" })}
          onOpenOrder={onOpenOrder}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Telefon: 0212 000 00 00")).toBeTruthy();
    expect(await screen.findByText("9 gün gecikti")).toBeTruthy();
    expect(screen.getByText("MM-SIVI-1L: Sevk 5 / 10 KOLI")).toBeTruthy();
    expect(await screen.findByText("MM-2026-0050 · SV-2026-00008")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("trko-toggle-10"));
    expect(screen.getByText("SV-2026-00008 · Sevk edildi · 04.12.2026")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("trko-finished"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("include_finished=true"));
    await fireEvent.press(screen.getByTestId("trko-open-10"));
    expect(onOpenOrder).toHaveBeenCalledWith(10);
  });
});
