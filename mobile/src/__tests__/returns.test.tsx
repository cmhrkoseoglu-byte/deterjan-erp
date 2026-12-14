import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { CustomerReturnDetail } from "../api/returns";
import type { CurrentUser } from "../api/types";
import { salesTiles } from "../components/WarehouseTiles";
import { ReturnFormScreen, ReturnScreen, ReturnsScreen } from "../screens/sales/ReturnsScreens";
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
