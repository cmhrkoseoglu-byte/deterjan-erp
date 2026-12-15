import { fireEvent, render, screen } from "@testing-library/react-native";
import { Vibration } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { LineSuggestion, ShipmentDetail, ShipmentPick } from "../api/sales";
import type { CurrentUser } from "../api/types";
import { salesTiles } from "../components/WarehouseTiles";
import { ShipmentScreen } from "../screens/sales/ShipmentScreen";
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

const DEPO = { "sales.picking": "vc" };
const SEVKIYAT = { "sales.shipments": "vca" };

const pick = (over: Partial<ShipmentPick> = {}): ShipmentPick => ({
  id: 90,
  line: 31,
  line_no: 1,
  product_code: "MM-SIVI-1L",
  lot: 77,
  lot_no: "MM-2026-0050",
  expiry_date: "2028-12-01",
  quantity: "120.0000",
  from_location_code: "LOKASYON-0003",
  to_location_code: "SEVK-01",
  picked_by_name: "U",
  picked_at: "2026-12-11T09:00:00+03:00",
  deviation_reason: "",
  returned_at: null,
  is_shipped: false,
  ...over,
});

const shipment = (over: Partial<ShipmentDetail> = {}): ShipmentDetail => ({
  id: 8,
  number: "SV-2026-00008",
  status: "PLANNED",
  status_display: "Planlandı",
  sales_order: 5,
  order_number: "SS-2026-00005",
  customer_code: "MUS-0001",
  customer_name: "Örnek Market",
  planned_date: "2026-12-11",
  loading_location_code: "SEVK-01",
  vehicle_plate: "",
  driver_name: "",
  carrier: "",
  notes: "",
  delivery_address: "İstanbul",
  min_remaining_shelf_life_days: 180,
  lines: [
    {
      id: 31,
      line_no: 1,
      product: 60,
      product_code: "MM-SIVI-1L",
      product_name: "Sıvı deterjan 1 L",
      quantity: "120.0000",
      unit: "ADET",
      picked_quantity: "0.0000",
    },
  ],
  picks: [],
  ...over,
});

const suggestions: LineSuggestion[] = [
  {
    line: 31,
    line_no: 1,
    product_code: "MM-SIVI-1L",
    product_name: "Sıvı deterjan 1 L",
    unit: "ADET",
    quantity: "120.0000",
    picked_quantity: "0.0000",
    remaining_quantity: "120.0000",
    suggestions: [
      {
        lot: 77,
        lot_no: "MM-2026-0050",
        expiry_date: "2028-12-01",
        location: 3,
        location_code: "LOKASYON-0003",
        quantity: "300.0000",
        reserved_quantity: "120.0000",
        reserved: true,
        meets_shelf_life: true,
      },
      {
        lot: 78,
        lot_no: "MM-2026-0060",
        expiry_date: "2027-01-10",
        location: 3,
        location_code: "LOKASYON-0003",
        quantity: "50.0000",
        reserved_quantity: "0.0000",
        reserved: false,
        meets_shelf_life: false,
      },
    ],
  },
];

const picked = shipment({
  status: "PICKING",
  status_display: "Toplanıyor",
  lines: [{ ...shipment().lines[0], picked_quantity: "120.0000" }],
  picks: [pick()],
});

describe("salesTiles", () => {
  it("toplama ya da sevk onayı yetkisine göre görünür", () => {
    expect(salesTiles(user({}))).toEqual([]);
    expect(salesTiles(user({ "sales.picking": "v" }))).toEqual([]);
    expect(salesTiles(user(DEPO)).map((tile) => tile.page)).toEqual(["shipping"]);
    expect(salesTiles(user(SEVKIYAT)).map((tile) => tile.page)).toEqual(["shipping", "shipments"]);
  });
});

describe("ShipmentScreen", () => {
  it("önerilen rezerve lotu toplar ve yüklemeyi tamamlar", async () => {
    const { calls } = mockServer({
      "GET /sales/shipments/8/": { status: 200, body: shipment() },
      "GET /sales/shipments/8/suggestions/": { status: 200, body: suggestions },
      "POST /sales/shipments/8/pick/": { status: 200, body: picked },
      "POST /sales/shipments/8/load/": {
        status: 200,
        body: { ...picked, status: "LOADED", status_display: "Yüklendi" },
      },
    });
    await render(
      wrap(
        <ShipmentScreen id={8} user={user(DEPO)} onBack={jest.fn()} onSessionLost={jest.fn()} />,
      ),
    );
    expect(await screen.findByText("Müşteri en az 180 gün kalan raf ömrü istiyor.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("line-31"));
    expect(await screen.findByText(/Rezerve/)).toBeTruthy();
    expect(screen.getByText(/Raf ömrü yetersiz/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("ship-lot-77"));
    await fireEvent.press(screen.getByTestId("ship-submit"));
    expect(await screen.findByText("MM-2026-0050: 120 ADET toplandı.")).toBeTruthy();
    expect(calls.find((c) => c.url.endsWith("/pick/"))?.body).toEqual({
      lot: 77,
      quantity: "120",
    });
    expect(screen.getByText("Tamam")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("load"));
    await fireEvent.press(await screen.findByTestId("load-confirm"));
    expect(await screen.findByText("SV-2026-00008 yüklendi.")).toBeTruthy();
    expect(screen.getByText("Yüklendi; sevk onayını sevkiyat yetkilisi verir.")).toBeTruthy();
  });

  it("rezerve olmayan lotta gerekçe ister ve gerekçeyle yeniden gönderir", async () => {
    const { calls } = mockServer({
      "GET /sales/shipments/8/": { status: 200, body: shipment() },
      "GET /sales/shipments/8/suggestions/": { status: 200, body: suggestions },
      "POST /sales/shipments/8/pick/": [
        {
          status: 400,
          body: {
            code: "lot_not_reserved",
            detail: "Lot MM-2026-0060 bu sipariş için rezerve edilmemiş.",
          },
        },
        { status: 200, body: picked },
      ],
    });
    await render(
      wrap(
        <ShipmentScreen id={8} user={user(DEPO)} onBack={jest.fn()} onSessionLost={jest.fn()} />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("line-31"));
    const scan = await screen.findByTestId("ship-scan");
    await fireEvent.changeText(scan, "MM-2026-0060");
    await fireEvent(scan, "submitEditing");
    await fireEvent.changeText(screen.getByTestId("ship-quantity"), "50");
    await fireEvent.press(screen.getByTestId("ship-submit"));
    expect(
      await screen.findByText("Lot MM-2026-0060 bu sipariş için rezerve edilmemiş."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("ship-submit"));
    expect(await screen.findByText("Gerekçe yazın.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("ship-reason"), "Rezerve lot hasarlı");
    await fireEvent.press(screen.getByTestId("ship-submit"));
    expect(await screen.findByText("MM-2026-0060: 50 ADET toplandı.")).toBeTruthy();
    expect(calls.filter((c) => c.url.endsWith("/pick/")).map((c) => c.body)).toEqual([
      { lot_no: "MM-2026-0060", quantity: "50" },
      { lot_no: "MM-2026-0060", quantity: "50", reason: "Rezerve lot hasarlı" },
    ]);
  });

  it("okutmayı notla geri alır", async () => {
    const { calls } = mockServer({
      "GET /sales/shipments/8/": { status: 200, body: picked },
      "GET /sales/shipments/8/suggestions/": { status: 200, body: suggestions },
      "POST /sales/shipments/8/undo-pick/": { status: 200, body: shipment() },
    });
    await render(
      wrap(
        <ShipmentScreen id={8} user={user(DEPO)} onBack={jest.fn()} onSessionLost={jest.fn()} />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("undo-90"));
    await fireEvent.changeText(await screen.findByTestId("undo-note"), "Yanlış lot");
    await fireEvent.press(screen.getByTestId("undo-confirm"));
    expect(await screen.findByText("MM-2026-0050 geri alındı.")).toBeTruthy();
    expect(calls.find((c) => c.url.endsWith("/undo-pick/"))?.body).toEqual({
      pick: 90,
      note: "Yanlış lot",
    });
    expect(screen.getByText("Henüz lot okutulmadı.")).toBeTruthy();
  });

  it("sevk onayında araç bilgisini kaydedip sevki onaylar", async () => {
    const loaded = { ...picked, status: "LOADED" as const, status_display: "Yüklendi" };
    const { calls } = mockServer({
      "GET /sales/shipments/8/": { status: 200, body: loaded },
      "PATCH /sales/shipments/8/": {
        status: 200,
        body: { ...loaded, vehicle_plate: "34 ABC 123", driver_name: "Ali Veli" },
      },
      "POST /sales/shipments/8/dispatch/": {
        status: 200,
        body: { ...loaded, status: "DISPATCHED", status_display: "Sevk edildi" },
      },
    });
    await render(
      wrap(
        <ShipmentScreen
          id={8}
          user={user(SEVKIYAT)}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("dispatch"));
    await fireEvent.press(await screen.findByTestId("dispatch-confirm"));
    expect(await screen.findByText("Araç plakası ve şoför adı gerekli.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("plate"), "34 ABC 123");
    await fireEvent.changeText(screen.getByTestId("driver"), "Ali Veli");
    await fireEvent.press(screen.getByTestId("dispatch"));
    await fireEvent.press(await screen.findByTestId("dispatch-confirm"));
    expect(await screen.findByText("SV-2026-00008 sevk edildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({
      vehicle_plate: "34 ABC 123",
      driver_name: "Ali Veli",
      carrier: "",
    });
    expect(screen.getByText("Sevkiyat sevk edildi; değiştirilemez.")).toBeTruthy();
    expect(screen.queryByTestId("undo-90")).toBeNull();
  });

  it("araç bilgisi değişmediyse yalnız sevki onaylar; toplama yetkisi yoksa okutma kapalı", async () => {
    const loaded = {
      ...picked,
      status: "LOADED" as const,
      status_display: "Yüklendi",
      vehicle_plate: "34 ABC 123",
      driver_name: "Ali Veli",
    };
    const { calls } = mockServer({
      "GET /sales/shipments/8/": { status: 200, body: loaded },
      "POST /sales/shipments/8/dispatch/": {
        status: 200,
        body: { ...loaded, status: "DISPATCHED", status_display: "Sevk edildi" },
      },
    });
    await render(
      wrap(
        <ShipmentScreen
          id={8}
          user={user(SEVKIYAT)}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("dispatch"));
    await fireEvent.press(await screen.findByTestId("dispatch-confirm"));
    expect(await screen.findByText("SV-2026-00008 sevk edildi.")).toBeTruthy();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    expect(calls.some((c) => c.url.includes("/suggestions/"))).toBe(false);
  });
});
