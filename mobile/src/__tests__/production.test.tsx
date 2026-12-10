import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Vibration } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { BatchDetail, BatchLine, OrderDetail, RequirementRow } from "../api/production";
import type { CurrentUser } from "../api/types";
import { productionTiles } from "../components/WarehouseTiles";
import { BatchScreen, exceedsTolerance } from "../screens/production/BatchScreen";
import { loadProductionOrders, OrderList } from "../screens/production/OrderList";
import { PrepOrderScreen } from "../screens/production/PrepOrderScreen";
import { ProductionOrderScreen } from "../screens/production/ProductionOrderScreen";
import { mockServer } from "../test/fetch";

beforeEach(async () => {
  jest.spyOn(Vibration, "vibrate").mockImplementation(() => undefined);
  setCsrfToken("tok");
  await AsyncStorage.clear();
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

const req = (over: Partial<RequirementRow>): RequirementRow => ({
  id: 1,
  sequence: 1,
  material: 3,
  material_code: "HM-LAS",
  material_name: "LABSA",
  unit: "KG",
  required_quantity: "100.0000",
  tolerance_pct: "2.00",
  is_water: false,
  is_hazardous: false,
  is_picked: true,
  lot: null,
  lot_no: null,
  instruction: "",
  picked_quantity: "40.0000",
  consumed_quantity: "0.0000",
  to_pick: "60.0000",
  is_ready: false,
  ...over,
});

const order = (over: Partial<OrderDetail> = {}): OrderDetail => ({
  id: 9,
  number: "UE-2026-00031",
  status: "MATERIAL_PREP",
  status_display: "Malzeme hazırlanıyor",
  product_code: "BLK-SIVI",
  product_name: "Sıvı deterjan bulk",
  base_unit: "KG",
  planned_quantity: "1000.0000",
  unit_code: "KG",
  planned_base_quantity: "1000.0000",
  planned_date: "2026-12-11",
  equipment: 4,
  equipment_code: "TANK-1",
  equipment_name: "Karıştırma 1",
  production_location_code: "URETIM-1",
  priority: 2,
  priority_display: "Normal",
  requirements: [
    req({}),
    req({ id: 2, sequence: 2, material_code: "SU", material_name: "Şebeke suyu", is_water: true }),
    req({ id: 3, sequence: 3, material_code: "BLK-ESKI", lot: 70, lot_no: "BLK-2026-0005" }),
  ],
  picks: [],
  batches: [],
  allowed_transitions: ["CANCELLED"],
  remaining_quantity: "1000.0000",
  suggested_batch_quantity: "500.0000",
  ...over,
});

const line = (over: Partial<BatchLine> = {}): BatchLine => ({
  requirement: 1,
  sequence: 1,
  material: 3,
  material_code: "HM-LAS",
  material_name: "LABSA",
  unit: "KG",
  tolerance_pct: "2.00",
  is_water: false,
  lot: null,
  lot_no: null,
  instruction: "",
  planned_quantity: "50.0000",
  consumed_quantity: "0.0000",
  deviation_pct: "0.00",
  state: "pending",
  available: [
    {
      lot: 11,
      lot_no: "HM-2026-0042",
      expiry_date: null,
      location: 2,
      location_code: "URETIM-1",
      quantity: "60.0000",
    },
  ],
  ...over,
});

const batch = (over: Partial<BatchDetail> = {}): BatchDetail => ({
  id: 15,
  batch_no: "UE-2026-00031-01",
  sequence: 1,
  order: 9,
  order_number: "UE-2026-00031",
  product_code: "BLK-SIVI",
  product_name: "Sıvı deterjan bulk",
  unit: "KG",
  equipment: 4,
  equipment_code: "TANK-1",
  status: "IN_PROGRESS",
  status_display: "Devam ediyor",
  planned_quantity: "500.0000",
  actual_output_quantity: null,
  yield_pct: null,
  output_lot_no: "BLK-2026-0010",
  output_lot_status_display: "Karantina",
  started_at: "2026-12-10T10:00:00+03:00",
  lines: [
    line(),
    line({
      requirement: 2,
      sequence: 2,
      material_code: "SU",
      material_name: "Şebeke suyu",
      is_water: true,
      available: [
        {
          lot: 12,
          lot_no: "SU-SAYAC",
          expiry_date: null,
          location: 5,
          location_code: "SU",
          quantity: "99999.0000",
        },
      ],
    }),
  ],
  consumptions: [],
  allowed_transitions: ["COMPLETED", "CANCELLED"],
  finish_note: "",
  cancel_reason: "",
  ...over,
});

const scales = [
  {
    equipment: 30,
    equipment_code: "TERAZI-1",
    equipment_name: "Platform",
    status: "OVERDUE",
    label: "Süresi geçti",
    next_due_date: "2026-11-01",
    days_left: -39,
    is_down: false,
  },
  {
    equipment: 31,
    equipment_code: "TERAZI-2",
    equipment_name: "Masa",
    status: "OK",
    label: "Geçerli",
    next_due_date: "2027-03-01",
    days_left: 80,
    is_down: false,
  },
];

describe("Üretim kutucukları", () => {
  it("hazırlama ve şarj yetkiye göre görünür", () => {
    expect(productionTiles(user({})).map((x) => x.page)).toEqual([]);
    expect(productionTiles(user({ "production.prep": "vc" })).map((x) => x.page)).toEqual(["prep"]);
    expect(
      productionTiles(user({ "production.batches": "vc", "production.prep": "v" })).map(
        (x) => x.page,
      ),
    ).toEqual(["production"]);
  });
});

describe("Emir listesi", () => {
  it("birden çok durumu tekrarlanan parametreyle ister", async () => {
    const { calls } = mockServer({
      "GET /production/orders/": {
        status: 200,
        body: { count: 1, next: null, previous: null, results: [order()] },
      },
    });
    const onOpen = jest.fn();
    await render(
      wrap(
        <OrderList
          title="Şarj"
          subtitle=""
          load={loadProductionOrders(["MATERIAL_READY", "IN_PRODUCTION"])}
          onOpen={onOpen}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
          testID="o"
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("o-9"));
    expect(onOpen).toHaveBeenCalledWith(9);
    expect(calls[0].url).toContain("status=MATERIAL_READY&status=IN_PRODUCTION");
  });
});

describe("Malzeme hazırlama", () => {
  it("önerilen lottan kalan miktarı hazırlar, su ve yeniden işlenen satırı hazırlatmaz", async () => {
    const { calls } = mockServer({
      "GET /production/orders/9/": [
        { status: 200, body: order() },
        {
          status: 200,
          body: order({
            requirements: [req({ picked_quantity: "100.0000", to_pick: "0.0000", is_ready: true })],
            allowed_transitions: ["MATERIAL_READY", "CANCELLED"],
          }),
        },
      ],
      "GET /production/orders/9/pick-suggestions/": {
        status: 200,
        body: [
          {
            id: 1,
            lot: 11,
            lot_no: "HM-2026-0042",
            expiry_date: "2027-03-31",
            location: 1,
            location_code: "DEPO-A-01",
            quantity: "500.0000",
            available_quantity: "500.0000",
            unit: "KG",
          },
        ],
      },
      "POST /production/orders/9/picks/": {
        status: 201,
        body: {
          id: 7,
          requirement: 1,
          material_code: "HM-LAS",
          unit: "KG",
          lot: 11,
          lot_no: "HM-2026-0042",
          quantity: "60.0000",
          from_location_code: "DEPO-A-01",
          to_location_code: "URETIM-1",
          picked_by_name: "U",
          picked_at: "2026-12-10T10:00:00+03:00",
          returned_at: null,
        },
      },
      "POST /production/orders/9/mark-ready/": {
        status: 200,
        body: order({ status: "MATERIAL_READY", status_display: "Malzeme hazır" }),
      },
    });
    await render(wrap(<PrepOrderScreen id={9} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    expect(await screen.findByText("Şebeke suyu: hazırlanmaz, tartımda düşülür.")).toBeTruthy();
    expect(screen.getByText("Yeniden işlenen lot BLK-2026-0005: hazırlanmaz.")).toBeTruthy();
    expect(screen.queryByTestId("mark-ready")).toBeNull();

    await fireEvent.press(screen.getByTestId("req-1"));
    await fireEvent.press(await screen.findByTestId("suggest-11"));
    expect(screen.getByTestId("pick-quantity").props.value).toBe("60");
    await fireEvent.press(screen.getByTestId("pick-submit"));
    expect(
      await screen.findByText("HM-2026-0042: 60 KG DEPO-A-01 → URETIM-1 hazırlandı."),
    ).toBeTruthy();
    const pick = calls.find((c) => c.url.endsWith("/picks/"))!;
    expect(pick.body).toEqual({ requirement: 1, lot: 11, quantity: "60" });

    await fireEvent.press(await screen.findByTestId("mark-ready"));
    await fireEvent.press(await screen.findByTestId("mark-ready-confirm"));
    expect(await screen.findByText("UE-2026-00031: malzeme hazır.")).toBeTruthy();
  });

  it("okutulan lotu ham metniyle gönderir ve sunucu hatasını gösterir", async () => {
    const { calls } = mockServer({
      "GET /production/orders/9/": { status: 200, body: order() },
      "GET /production/orders/9/pick-suggestions/": { status: 200, body: [] },
      "POST /production/orders/9/picks/": {
        status: 400,
        body: { code: "lot_not_released", detail: "Lot HM-2026-0050 serbest bırakılmamış." },
      },
    });
    await render(wrap(<PrepOrderScreen id={9} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(await screen.findByTestId("req-1"));
    expect(await screen.findByText("Serbest bırakılmış uygun lot yok.")).toBeTruthy();
    const scan = screen.getByTestId("pick-scan");
    await fireEvent.changeText(scan, "0108690000000012\u001d10HM-2026-0050");
    await fireEvent(scan, "submitEditing");
    await fireEvent.press(screen.getByTestId("pick-submit"));
    expect(await screen.findByText("Lot HM-2026-0050 serbest bırakılmamış.")).toBeTruthy();
    const pick = calls.find((c) => c.url.endsWith("/picks/"))!;
    expect(pick.body).toMatchObject({ lot_no: "0108690000000012\u001d10HM-2026-0050" });
  });
});

describe("Şarj", () => {
  it("önerilen miktarla şarjı başlatıp şarja geçer", async () => {
    const { calls } = mockServer({
      "GET /production/orders/9/": {
        status: 200,
        body: order({ status: "MATERIAL_READY", status_display: "Malzeme hazır" }),
      },
      "POST /production/batches/": { status: 201, body: batch() },
    });
    const onOpenBatch = jest.fn();
    await render(
      wrap(
        <ProductionOrderScreen
          id={9}
          onBack={jest.fn()}
          onOpenBatch={onOpenBatch}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("start-batch"));
    expect(screen.getByTestId("batch-quantity").props.value).toBe("500");
    await fireEvent.press(screen.getByTestId("start-batch-confirm"));
    await screen.findByTestId("start-batch");
    expect(onOpenBatch).toHaveBeenCalledWith(15);
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({
      order: 9,
      planned_quantity: "500",
    });
  });

  it("terazi seçtirir, toleransı aşan tartımda not ister ve teraziyle kaydeder", async () => {
    const { calls } = mockServer({
      "GET /production/batches/15/": { status: 200, body: batch() },
      "GET /maintenance/calibration/": { status: 200, body: scales },
      "POST /production/batches/15/consume/": {
        status: 200,
        body: batch({
          lines: [line({ consumed_quantity: "52.0000", state: "over" }), batch().lines[1]],
        }),
      },
    });
    await render(wrap(<BatchScreen id={15} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(await screen.findByTestId("line-1"));
    expect(await screen.findByText("Önce teraziyi seçin.")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("scale"));
    // Süresi geçmiş terazi seçilmez.
    await fireEvent.press(await screen.findByTestId("scale-30"));
    expect(screen.getByText("Süresi geçti: kullanılamaz")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("scale-31"));
    expect(await AsyncStorage.getItem("uretim.terazi")).toBe("31");

    await fireEvent.press(screen.getByTestId("line-1"));
    await fireEvent.press(await screen.findByTestId("avail-11"));
    await fireEvent.changeText(screen.getByTestId("weigh-quantity"), "52");
    expect(screen.getAllByText("Bu tartımla tolerans aşılıyor; sapma notu zorunlu.")).toHaveLength(
      1,
    );
    await fireEvent.press(screen.getByTestId("weigh-submit"));
    expect(screen.getAllByText("Bu tartımla tolerans aşılıyor; sapma notu zorunlu.")).toHaveLength(
      2,
    );
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await fireEvent.changeText(screen.getByTestId("weigh-note"), "Tank dibi");
    await fireEvent.press(screen.getByTestId("weigh-submit"));
    expect(await screen.findByText("HM-LAS: 52 KG tartıldı.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({
      requirement: 1,
      lot: 11,
      quantity: "52",
      note: "Tank dibi",
      scale: 31,
    });
  });

  it("suyu terazisiz tartar, hatırlanan teraziyi kullanır ve şarjı bitirir", async () => {
    await AsyncStorage.setItem("uretim.terazi", "31");
    const { calls } = mockServer({
      "GET /production/batches/15/": { status: 200, body: batch() },
      "GET /maintenance/calibration/": { status: 200, body: scales },
      "POST /production/batches/15/consume/": { status: 200, body: batch() },
      "POST /production/batches/15/finish/": {
        status: 200,
        body: batch({ status: "COMPLETED", status_display: "Tamamlandı" }),
      },
    });
    await render(wrap(<BatchScreen id={15} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    expect(await screen.findByText("TERAZI-2 · Masa")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("line-2"));
    await fireEvent.press(await screen.findByTestId("avail-12"));
    await fireEvent.press(screen.getByTestId("weigh-submit"));
    expect(await screen.findByText("SU: 50 KG tartıldı.")).toBeTruthy();
    expect(calls.find((c) => c.url.endsWith("/consume/"))!.body).toMatchObject({
      lot: 12,
      scale: null,
    });

    await fireEvent.press(screen.getByTestId("finish"));
    await fireEvent.changeText(screen.getByTestId("output-quantity"), "498,5");
    await fireEvent.press(screen.getByTestId("finish-confirm"));
    expect(await screen.findByText("UE-2026-00031-01 bitirildi.")).toBeTruthy();
    expect(calls.find((c) => c.url.endsWith("/finish/"))!.body).toEqual({
      output_quantity: "498.5",
      note: "",
    });
    expect(screen.queryByTestId("finish")).toBeNull();
  });
});

describe("tolerans", () => {
  it("birikimli miktar plan + toleransı aşınca true", () => {
    const l = line({ planned_quantity: "100.0000", consumed_quantity: "50.0000" });
    expect(exceedsTolerance(l, "52")).toBe(false);
    expect(exceedsTolerance(l, "52.01")).toBe(true);
    expect(exceedsTolerance(l, "10")).toBe(false);
  });
});
