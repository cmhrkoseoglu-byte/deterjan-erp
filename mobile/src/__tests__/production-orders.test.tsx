import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { OrderDetail, RequirementRow } from "../api/production";
import type { CurrentUser } from "../api/types";
import { productionTiles } from "../components/WarehouseTiles";
import { OrderFormScreen } from "../screens/production/OrderFormScreen";
import { OrdersScreen } from "../screens/production/OrdersScreen";
import { PlanOrderScreen } from "../screens/production/PlanOrderScreen";
import { ProductionOrderScreen } from "../screens/production/ProductionOrderScreen";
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

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const draft = (over: Partial<OrderDetail> = {}) =>
  order({
    status: "DRAFT",
    status_display: "Taslak",
    requirements: [],
    allowed_transitions: ["APPROVED", "CANCELLED"],
    product: 30,
    recipe_version: 12,
    recipe_id: 5,
    recipe_code: "RC-SIVI",
    version_no: 3,
    unit: 1,
    production_location: null,
    notes: "",
    ...over,
  });

describe("Üretim emirleri", () => {
  it("kutucuk Üretim emirleri: Görür ile görünür", () => {
    expect(productionTiles(user({ "production.orders": "v" })).map((x) => x.page)).toEqual([
      "pOrders",
    ]);
    expect(productionTiles(user({}))).toEqual([]);
  });

  it("listeyi durum ve aramayla süzer; yeni emir Değiştirir ister", async () => {
    const { calls } = mockServer({
      "GET /production/orders/": { status: 200, body: page([order()]) },
    });
    const onOpen = jest.fn();
    const view = await render(
      wrap(
        <OrdersScreen
          user={user({ "production.orders": "v" })}
          onOpen={onOpen}
          onNew={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("UE-2026-00031")).toBeTruthy();
    expect(screen.queryByTestId("po-new")).toBeNull();
    await fireEvent.press(screen.getByTestId("po-status-DRAFT"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("status=DRAFT"));
    await fireEvent.changeText(screen.getByTestId("po-search"), "SIVI");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=SIVI"));
    await fireEvent.press(screen.getByTestId("po-9"));
    expect(onOpen).toHaveBeenCalledWith(9);
    view.unmount();
  });
});

describe("Üretim emri ayrıntısı", () => {
  async function renderPlan(access: Record<string, string>, body: OrderDetail, routes = {}) {
    const server = mockServer({
      "GET /production/orders/9/": [
        { status: 200, body },
        { status: 200, body: order({ status: "APPROVED", status_display: "Onaylandı" }) },
      ],
      ...routes,
    });
    const props = { onEdit: jest.fn(), onPrep: jest.fn(), onBatches: jest.fn() };
    await render(
      wrap(
        <PlanOrderScreen
          id={9}
          user={user(access)}
          {...props}
          onOpenBatch={jest.fn()}
          onOpenLot={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    return { ...server, ...props };
  }

  it("taslağı onaylar; düzenleme ve onay yetkiye bağlı", async () => {
    const { calls, onEdit } = await renderPlan({ "production.orders": "vca" }, draft(), {
      "POST /production/orders/9/approve/": { status: 200, body: order() },
    });
    expect(await screen.findByText("RC-SIVI v3")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("po-edit"));
    expect(onEdit).toHaveBeenCalledWith(9);
    await fireEvent.press(screen.getByTestId("po-approve"));
    await fireEvent.press(screen.getByTestId("po-approve-confirm"));
    expect(await screen.findByText("Emir onaylandı.")).toBeTruthy();
    expect(calls.some((c) => c.method === "POST" && c.url.endsWith("/approve/"))).toBe(true);
  });

  it("onaylı emri iptal etmek Onaylar ister; gerekçe zorunlu", async () => {
    await renderPlan({ "production.orders": "vc", "production.prep": "v" }, order({ product: 30 }));
    expect(await screen.findByText("UE-2026-00031")).toBeTruthy();
    expect(screen.queryByTestId("po-cancel")).toBeNull();
    expect(screen.queryByTestId("po-approve")).toBeNull();
    expect(screen.getByTestId("po-prep")).toBeTruthy();
    expect(screen.getAllByText("İhtiyaç 100 KG · ±%2")).toHaveLength(3);
    expect(screen.getByText("Yeniden işlenen lot: BLK-2026-0005")).toBeTruthy();
  });

  it("iptal gerekçeyle gönderilir", async () => {
    const { calls } = await renderPlan({ "production.orders": "vca" }, order(), {
      "POST /production/orders/9/cancel/": { status: 200, body: order({ status: "CANCELLED" }) },
    });
    await fireEvent.press(await screen.findByTestId("po-cancel"));
    expect(screen.getByTestId("po-cancel-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("po-cancel-reason"), "Plan değişti");
    await fireEvent.press(screen.getByTestId("po-cancel-confirm"));
    expect(await screen.findByText("İptal edildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ reason: "Plan değişti" });
  });
});

describe("Üretim emri formu", () => {
  it("yeni emri reçete, miktar, birim, tarih ve tankla kaydeder", async () => {
    const { calls } = mockServer({
      "GET /recipes/recipes/": {
        status: 200,
        body: page([
          {
            id: 5,
            code: "RC-SIVI",
            name: "Sıvı",
            product: 30,
            product_code: "BLK-SIVI",
            product_name: "Sıvı bulk",
            approved_version: { id: 12, version_no: 3 },
          },
          {
            id: 6,
            code: "RC-TASLAK",
            name: "Taslak",
            product: 31,
            product_code: "BLK-X",
            product_name: "X",
            approved_version: null,
          },
        ]),
      },
      "GET /masterdata/units/": {
        status: 200,
        body: page([{ id: 1, code: "KG", name: "Kilogram" }]),
      },
      "GET /masterdata/equipment/": {
        status: 200,
        body: page([
          {
            id: 4,
            code: "TANK-1",
            name: "Karıştırma 1",
            capacity: "5000",
            capacity_unit_code: "KG",
          },
        ]),
      },
      "POST /production/orders/": { status: 201, body: draft() },
    });
    const onSaved = jest.fn();
    await render(
      wrap(<OrderFormScreen onSaved={onSaved} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    await fireEvent.press(screen.getByTestId("po-recipe"));
    expect(await screen.findByTestId("po-recipe-picker-item-5")).toBeTruthy();
    // Onaylı sürümü olmayan reçete seçilemez.
    expect(screen.queryByTestId("po-recipe-picker-item-6")).toBeNull();
    await fireEvent.press(screen.getByTestId("po-recipe-picker-item-5"));
    await fireEvent.changeText(screen.getByTestId("po-quantity"), "1.500,5");
    await fireEvent.press(screen.getByTestId("po-unit"));
    await fireEvent.press(await screen.findByTestId("po-unit-picker-item-1"));
    await fireEvent.changeText(screen.getByTestId("po-date"), "20.12.2026");
    await fireEvent.press(screen.getByTestId("po-tank"));
    await fireEvent.press(await screen.findByTestId("po-tank-picker-item-4"));
    await fireEvent.press(screen.getByTestId("po-priority-3"));
    await fireEvent.press(screen.getByTestId("po-save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(9));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      recipe_version: 12,
      planned_quantity: "1500.5",
      unit: 1,
      planned_date: "2026-12-20",
      equipment: 4,
      production_location: null,
      priority: 3,
      notes: "",
    });
  });

  it("yeniden işleme emri düzeltme listesini gönderir; eksik satırı reddeder", async () => {
    const { calls } = mockServer({
      "GET /inventory/lots/70/": {
        status: 200,
        body: {
          id: 70,
          lot_no: "BLK-2026-0005",
          material: 30,
          material_code: "BLK-SIVI",
          material_name: "Sıvı bulk",
          material_type: "BULK",
          unit: "KG",
          status: "BLOCKED",
          status_display: "Bloke",
          expiry_date: null,
          is_expired: false,
          supplier_name: null,
          supplier_lot_no: "",
          manufactured_at: null,
          source_display: "Üretim",
          total_quantity: "800.0000",
          balances: [],
        },
      },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([{ id: 40, code: "TUZ", name: "Tuz" }]),
      },
      "GET /masterdata/units/": {
        status: 200,
        body: page([{ id: 1, code: "KG", name: "Kilogram" }]),
      },
      "GET /masterdata/equipment/": {
        status: 200,
        body: page([
          { id: 4, code: "TANK-1", name: "T1", capacity: null, capacity_unit_code: null },
        ]),
      },
      "POST /production/orders/": { status: 201, body: draft({ rework_lot: 70 }) },
    });
    await render(
      wrap(
        <OrderFormScreen
          reworkLot={70}
          onSaved={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText(/BLK-2026-0005 \(BLK-SIVI - Sıvı bulk, 800 KG\)/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("po-quantity"), "820");
    await fireEvent.press(screen.getByTestId("po-unit"));
    await fireEvent.press(await screen.findByTestId("po-unit-picker-item-1"));
    await fireEvent.press(screen.getByTestId("po-tank"));
    await fireEvent.press(await screen.findByTestId("po-tank-picker-item-4"));
    await fireEvent.press(screen.getByTestId("po-add-line"));
    await fireEvent.press(screen.getByTestId("po-save"));
    expect(
      await screen.findByText("Düzeltme satırlarında malzeme, miktar ve birim zorunlu."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("po-add-material-0"));
    await fireEvent.press(await screen.findByTestId("po-material-picker-item-40"));
    await fireEvent.changeText(screen.getByTestId("po-add-quantity-0"), "20");
    await fireEvent.press(screen.getByTestId("po-add-unit-0"));
    await fireEvent.press(await screen.findByTestId("po-unit-picker-item-1"));
    await fireEvent.changeText(screen.getByTestId("po-add-instruction-0"), "Yavaş ekle");
    await fireEvent.press(screen.getByTestId("po-save"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const body = calls.find((c) => c.method === "POST")?.body as Record<string, unknown>;
    expect(body.recipe_version).toBeNull();
    expect(body.rework_lot).toBe(70);
    expect(body.additions).toEqual([
      {
        material: 40,
        quantity: "20",
        unit: 1,
        tolerance_pct: "2",
        is_water: false,
        instruction: "Yavaş ekle",
      },
    ]);
  });
});

describe("Şarj başlatma tank denetimi", () => {
  it("temizlik gereken tankta şarj başlatılamaz", async () => {
    const { calls } = mockServer({
      "GET /production/orders/9/": {
        status: 200,
        body: order({ status: "MATERIAL_READY", product: 30 }),
      },
      "GET /maintenance/cleaning-check/": {
        status: 200,
        body: {
          required: true,
          previous_product_code: "BLK-ESKI",
          is_down: false,
          downtime_reason: null,
        },
      },
    });
    await render(
      wrap(
        <ProductionOrderScreen
          id={9}
          onBack={jest.fn()}
          onOpenBatch={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("start-batch"));
    expect(await screen.findByText(/son üretilen ürün BLK-ESKI/)).toBeTruthy();
    expect(screen.getByTestId("start-batch-confirm").props.accessibilityState.disabled).toBe(true);
    expect(calls[calls.length - 1].url).toContain("equipment=4");
  });
});
