import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import { activeRateIds, type CostRate, type LotCostDetail } from "../api/costing";
import type { CurrentUser } from "../api/types";
import { costingTiles } from "../components/WarehouseTiles";
import {
  CostReportsScreen,
  LotCostScreen,
  LotCostsScreen,
  RatesScreen,
  StandardCostsScreen,
} from "../screens/costing/CostingScreens";
import { mockServer } from "../test/fetch";

declare const globalThis: { __files: { written: unknown[]; shared: { uri: string }[] } };

beforeEach(() => {
  setCsrfToken("tok");
  globalThis.__files.written.length = 0;
  globalThis.__files.shared.length = 0;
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

const noop = { onBack: jest.fn(), onSessionLost: jest.fn() };
const page = <T,>(results: T[], next: string | null = null) => ({
  count: results.length,
  next,
  previous: null,
  results,
});

const cost = (over: Partial<LotCostDetail> = {}): LotCostDetail => ({
  id: 9,
  lot: 50,
  lot_no: "BL-2026-0001",
  material: 30,
  material_code: "YM-SIVI",
  material_name: "Sıvı deterjan dökme",
  material_type: "BULK",
  unit: "kg",
  version: 2,
  is_current: true,
  method: "PRODUCTION",
  quantity: "1000.0000",
  total_cost: "25000.50",
  unit_cost: "25.0005",
  finished_scrap_cost: "0",
  is_estimated: false,
  has_missing: false,
  cost_date: "2026-12-10",
  calculated_at: "2026-12-10T09:00:00Z",
  calculated_by_name: "Ayşe",
  note: "",
  lines: [
    {
      line_no: 1,
      category: "MATERIAL",
      description: "LABSA",
      source_lot: 40,
      source_lot_no: "HM-0001",
      quantity: "120.0000",
      unit: "kg",
      unit_cost: "50.0000",
      amount: "6000.00",
      is_estimated: false,
      is_missing: false,
    },
  ],
  ...over,
});

describe("Maliyet yardımcıları", () => {
  it("bugün geçerli oranı her aşama ve türde seçer", () => {
    const rate = (id: number, valid_from: string, kind = "ENERGY"): CostRate => ({
      id,
      stage: "PRODUCTION",
      kind: kind as CostRate["kind"],
      rate_per_kg: "1",
      valid_from,
      note: "",
    });
    const ids = activeRateIds(
      [
        rate(1, "2026-01-01"),
        rate(2, "2026-06-01"),
        rate(3, "2027-01-01"),
        rate(4, "2026-02-01", "LABOR"),
      ],
      "2026-12-14",
    );
    expect([...ids].sort()).toEqual([2, 4]);
  });

  it("kutucuklar bölüm yetkisine göre", () => {
    expect(costingTiles(user({ "costing.rates": "v" })).map((tile) => tile.page)).toEqual([
      "cstRates",
      "cstStandard",
    ]);
  });
});

describe("Lot maliyetleri", () => {
  it("listeler, süzer, sonraki sayfayı ekler", async () => {
    const { calls } = mockServer({
      "GET /costing/lot-costs/": [
        { status: 200, body: page([cost()], "next") },
        { status: 200, body: page([cost({ id: 10, lot_no: "BL-2026-0002" })]) },
        { status: 200, body: page([]) },
      ],
    });
    const onOpen = jest.fn();
    await render(wrap(<LotCostsScreen onOpen={onOpen} {...noop} />));
    expect(await screen.findByText("Toplam 25.000,50 TL · Birim 25,0005 TL / kg")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("more"));
    expect(await screen.findByText("BL-2026-0002")).toBeTruthy();
    expect(screen.getByText("BL-2026-0001")).toBeTruthy();
    expect(calls[1].url).toContain("page=2");
    await fireEvent.press(screen.getByTestId("cst-lot-9"));
    expect(onOpen).toHaveBeenCalledWith(50);
    await fireEvent.press(screen.getByTestId("cst-method-FILLING"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("method=FILLING"));
    expect(await screen.findByText("Kayıt yok.")).toBeTruthy();
  });

  it("ayrıntı: kalemler, girdi lotu, notlu yeniden hesap", async () => {
    const history = {
      lot: 50,
      lot_no: "BL-2026-0001",
      material_code: "YM-SIVI",
      material_name: "Sıvı",
      is_costable: true,
      versions: [cost(), cost({ id: 8, version: 1, is_current: false })],
    };
    const { calls } = mockServer({
      "GET /costing/lots/50/": { status: 200, body: history },
      "POST /costing/lots/50/recalculate/": { status: 200, body: history },
    });
    const onOpenLot = jest.fn();
    await render(
      wrap(
        <LotCostScreen
          lotId={50}
          user={user({ "costing.lot_costs": "vc" })}
          onOpenLot={onOpenLot}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("Tutar 6.000,00 TL")).toBeTruthy();
    expect(screen.getByText("Önceki sürümler")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cst-source-1"));
    expect(onOpenLot).toHaveBeenCalledWith(40);
    await fireEvent.press(screen.getByTestId("cst-recalc"));
    await fireEvent.press(screen.getByTestId("cst-recalc-confirm"));
    expect(screen.getByText("Sürüm notu gerekli.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("cst-recalc-note"), "Fiyat düzeltmesi");
    await fireEvent(screen.getByTestId("cst-recalc-cascade"), "valueChange", true);
    await fireEvent.press(screen.getByTestId("cst-recalc-confirm"));
    expect(await screen.findByText("Maliyet yeniden hesaplandı.")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      note: "Fiyat düzeltmesi",
      cascade: true,
    });
  });

  it("görüntüleyen yeniden hesaplayamaz", async () => {
    mockServer({
      "GET /costing/lots/50/": {
        status: 200,
        body: {
          lot: 50,
          lot_no: "L",
          material_code: "M",
          material_name: "N",
          is_costable: true,
          versions: [],
        },
      },
    });
    await render(
      wrap(
        <LotCostScreen
          lotId={50}
          user={user({ "costing.lot_costs": "v" })}
          onOpenLot={jest.fn()}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("Bu lotun maliyeti henüz hesaplanmadı.")).toBeTruthy();
    expect(screen.queryByTestId("cst-recalc")).toBeNull();
  });
});

describe("Maliyet raporları", () => {
  it("stok değeri, rapor değişimi ve Excel paylaşımı", async () => {
    const { calls } = mockServer({
      "GET /costing/reports/stock-value/": {
        status: 200,
        body: {
          total_value: "1500.5",
          by_type: [{ material_type: "RAW", value: "1500.5" }],
          rows: [
            {
              material_id: 1,
              material_code: "HM-1",
              material_name: "LABSA",
              material_type: "RAW",
              unit: "kg",
              quantity: "30.0000",
              value: "1500.50",
              average_unit_cost: "50.0167",
              uncosted_quantity: "5.0000",
            },
          ],
        },
      },
      "GET /costing/reports/stock-value/xlsx/": {
        status: 200,
        file: {
          content: "PK",
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          name: "stok-degeri.xlsx",
        },
      },
      "GET /costing/reports/scrap-cost/": {
        status: 200,
        body: [
          {
            lot_cost_id: 4,
            lot_id: 77,
            lot_no: "DL-1",
            product_code: "MM-1",
            cost_date: "2026-12-01",
            good_units: "100",
            material_scrap_cost: "10",
            finished_scrap_cost: "2",
            total_scrap_cost: "12",
            scrap_pct: "1.5",
          },
        ],
      },
    });
    const onOpenLot = jest.fn();
    await render(wrap(<CostReportsScreen onOpenLot={onOpenLot} {...noop} />));
    expect(await screen.findByText("1.500,50 TL")).toBeTruthy();
    expect(screen.getByText("Maliyetsiz 5 kg")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cst-type-RAW"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("material_type=RAW"));
    await fireEvent.press(screen.getByTestId("cst-excel"));
    expect(await screen.findByText(/stok-degeri.xlsx hazır/)).toBeTruthy();
    expect(globalThis.__files.shared[0].uri).toBe("file:///cache/stok-degeri.xlsx");
    expect(calls[calls.length - 1].url).toContain("/xlsx/?material_type=RAW");

    await fireEvent.press(screen.getByTestId("cst-report-scrap-cost"));
    await fireEvent.changeText(screen.getByTestId("cst-from"), "31.02.2026");
    await fireEvent.press(screen.getByTestId("cst-apply"));
    expect(screen.getByText("Başlangıç: tarihi GG.AA.YYYY biçiminde girin.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("cst-from"), "01.12.2026");
    await fireEvent.press(screen.getByTestId("cst-apply"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("date_from=2026-12-01"));
    expect(calls[calls.length - 1].url).not.toContain("material_type");
    expect(await screen.findByText("Toplam fire 12,00 TL")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cst-report-lot-77"));
    expect(onOpenLot).toHaveBeenCalledWith(77);
  });

  it("Excel hatası Türkçe gösterilir", async () => {
    mockServer({
      "GET /costing/reports/stock-value/": {
        status: 200,
        body: { total_value: "0", by_type: [], rows: [] },
      },
      "GET /costing/reports/stock-value/xlsx/": {
        status: 403,
        body: { code: "permission_denied", detail: "Bu işlem için yetkiniz yok." },
      },
    });
    await render(wrap(<CostReportsScreen onOpenLot={jest.fn()} {...noop} />));
    await fireEvent.press(await screen.findByTestId("cst-excel"));
    expect(await screen.findByText("Bu işlem için yetkiniz yok.")).toBeTruthy();
    expect(globalThis.__files.shared).toHaveLength(0);
  });
});

describe("Gider oranları ve standart maliyet", () => {
  it("oran ekler", async () => {
    const { calls } = mockServer({
      "GET /costing/rates/": {
        status: 200,
        body: page([
          {
            id: 1,
            stage: "PRODUCTION",
            kind: "ENERGY",
            rate_per_kg: "0.5000",
            valid_from: "2026-01-01",
            note: "",
          },
        ]),
      },
      "POST /costing/rates/": {
        status: 201,
        body: {
          id: 2,
          stage: "FILLING",
          kind: "LABOR",
          rate_per_kg: "1.25",
          valid_from: "2026-12-14",
          note: "",
        },
      },
    });
    await render(wrap(<RatesScreen user={user({ "costing.rates": "vc" })} {...noop} />));
    expect(await screen.findByText("Bugün geçerli")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cst-rate-add"));
    await fireEvent.press(screen.getByTestId("cst-rate-stage-FILLING"));
    await fireEvent.press(screen.getByTestId("cst-rate-kind-LABOR"));
    await fireEvent.changeText(screen.getByTestId("cst-rate-value"), "1,25");
    await fireEvent.changeText(screen.getByTestId("cst-rate-from"), "14.12.2026");
    await fireEvent.press(screen.getByTestId("cst-rate-save"));
    expect(await screen.findByText("Oran kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      stage: "FILLING",
      kind: "LABOR",
      rate_per_kg: "1.25",
      valid_from: "2026-12-14",
      note: "",
    });
  });

  it("standart maliyeti düzenler ve pasife alır; görüntüleyen değiştiremez", async () => {
    const row = {
      id: 5,
      material: 7,
      material_code: "AM-1",
      material_name: "Şişe",
      unit: "adet",
      unit_cost: "2.5000",
      note: "",
      is_active: true,
    };
    const { calls } = mockServer({
      "GET /costing/standard-costs/": { status: 200, body: page([row]) },
      "PATCH /costing/standard-costs/5/": { status: 200, body: row },
    });
    const view = await render(
      wrap(<StandardCostsScreen user={user({ "costing.rates": "vc" })} {...noop} />),
    );
    await fireEvent.press(await screen.findByTestId("cst-std-edit-5"));
    expect(screen.getByDisplayValue("2,5")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("cst-std-cost"), "2,75");
    await fireEvent.press(screen.getByTestId("cst-std-save"));
    expect(await screen.findByText("Standart maliyet kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      unit_cost: "2.75",
      note: "",
    });
    await fireEvent.press(screen.getByTestId("cst-std-toggle-5"));
    expect(await screen.findByText("Güncellendi.")).toBeTruthy();
    expect(calls.filter((call) => call.method === "PATCH")[1].body).toEqual({ is_active: false });
    await view.unmount();

    await render(wrap(<StandardCostsScreen user={user({ "costing.rates": "v" })} {...noop} />));
    expect(await screen.findByText("2,5 TL / adet")).toBeTruthy();
    expect(screen.queryByTestId("cst-std-add")).toBeNull();
    expect(screen.queryByTestId("cst-std-edit-5")).toBeNull();
  });
});
