import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { FillingOrderDetail, PackagingSpecDetail } from "../api/filling";
import type { CurrentUser } from "../api/types";
import { fillingTiles } from "../components/WarehouseTiles";
import { FillOrderFormScreen } from "../screens/filling/FillOrderFormScreen";
import { FillOrdersScreen } from "../screens/filling/FillOrdersScreen";
import { FillPlanScreen } from "../screens/filling/FillPlanScreen";
import { PackSpecScreen, PackSpecsScreen } from "../screens/filling/PackSpecScreens";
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

const order = (over: Partial<FillingOrderDetail> = {}): FillingOrderDetail => ({
  id: 4,
  number: "DO-2026-00012",
  status: "APPROVED",
  status_display: "Onaylandı",
  finished_product_code: "MM-SIVI-1L",
  finished_product_name: "Sıvı deterjan 1 L",
  unit: "ADET",
  bulk_product_code: "BLK-SIVI",
  fill_quantity: "1.0000",
  fill_unit_code: "LT",
  planned_units: 1200,
  filling_line_code: "HAT-1",
  filling_line_name: "Dolum hattı 1",
  line_location_code: "LOKASYON-0001",
  output_location_code: "LOKASYON-0003",
  planned_date: "2026-12-11",
  units_per_case: 12,
  requirements: [
    {
      id: 21,
      sequence: 1,
      material: 50,
      material_code: "AMB-SISE-1L",
      material_name: "Şişe 1 L",
      unit: "ADET",
      quantity_per_unit: "1.000000",
      scrap_allowance_pct: "2.00",
      required_quantity: "1224.0000",
      net_quantity: "1200.0000",
      picked_quantity: "0.0000",
      to_pick: "1224.0000",
      is_ready: false,
    },
  ],
  picks: [],
  runs: [],
  allowed_transitions: ["MATERIAL_PREP", "CANCELLED"],
  ...over,
});

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const spec = (over: Partial<PackagingSpecDetail> = {}): PackagingSpecDetail => ({
  id: 7,
  finished_product: 60,
  finished_product_code: "MM-SIVI-1L",
  finished_product_name: "Sıvı deterjan 1 L",
  bulk_product: 30,
  bulk_product_code: "BLK-SIVI",
  bulk_product_name: "Sıvı bulk",
  version_no: 2,
  status: "DRAFT",
  status_display: "Taslak",
  fill_quantity: "1.0000",
  fill_unit: 2,
  fill_unit_code: "LT",
  fill_tolerance_pct: "1.00",
  units_per_case: 12,
  cases_per_pallet: null,
  change_note: "",
  approved_by_name: null,
  approved_at: null,
  is_editable: true,
  lines: [
    {
      id: 81,
      material: 50,
      material_code: "AMB-SISE-1L",
      material_name: "Şişe 1 L",
      quantity_per_unit: "1.000000",
      scrap_allowance_pct: "2.00",
    },
    {
      id: 82,
      material: 51,
      material_code: "AMB-KAPAK",
      material_name: "Kapak",
      quantity_per_unit: "1.000000",
      scrap_allowance_pct: "1.00",
    },
  ],
  ...over,
});

describe("Dolum kutucukları", () => {
  it("dolum emirleri ve ambalaj reçeteleri Görür ile görünür", () => {
    expect(
      fillingTiles(user({ "filling.orders": "v", "filling.specs": "v" })).map((x) => x.page),
    ).toEqual(["fOrders", "packSpecs"]);
  });
});

describe("Dolum emirleri", () => {
  it("listeyi süzer, emri açar, yeni emir Değiştirir ister", async () => {
    const { calls } = mockServer({
      "GET /filling/orders/": { status: 200, body: page([order()]) },
    });
    const onOpen = jest.fn();
    const onNew = jest.fn();
    await render(
      wrap(
        <FillOrdersScreen
          user={user({ "filling.orders": "vc" })}
          onOpen={onOpen}
          onNew={onNew}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("DO-2026-00012")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fo-status-IN_PROGRESS"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("status=IN_PROGRESS"));
    await fireEvent.press(screen.getByTestId("fo-new"));
    expect(onNew).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("fo-4"));
    expect(onOpen).toHaveBeenCalledWith(4);
  });

  it("taslağı onaylar", async () => {
    const { calls } = mockServer({
      "GET /filling/orders/4/": [
        {
          status: 200,
          body: order({ status: "DRAFT", status_display: "Taslak", requirements: [] }),
        },
        { status: 200, body: order() },
      ],
      "POST /filling/orders/4/approve/": { status: 200, body: order() },
    });
    await render(
      wrap(
        <FillPlanScreen
          id={4}
          user={user({ "filling.orders": "vca" })}
          onEdit={jest.fn()}
          onPrep={jest.fn()}
          onLine={jest.fn()}
          onOpenRun={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("fo-approve"));
    await fireEvent.press(screen.getByTestId("fo-approve-confirm"));
    expect(await screen.findByText("Emir onaylandı.")).toBeTruthy();
    expect(calls.some((c) => c.method === "POST" && c.url.endsWith("/approve/"))).toBe(true);
    expect(await screen.findByText("Adet başı 1 · fire payı %2")).toBeTruthy();
  });

  it("dolumu geri alma gerekçe ister ve geri alır", async () => {
    const { calls } = mockServer({
      "GET /filling/orders/4/": {
        status: 200,
        body: order({ status: "QC_PENDING", can_revert: true, allowed_transitions: [] }),
      },
      "POST /filling/orders/4/revert/": {
        status: 200,
        body: order({ status: "CANCELLED", can_revert: false }),
      },
    });
    await render(
      wrap(
        <FillPlanScreen
          id={4}
          user={user({ "filling.orders": "vca" })}
          onEdit={jest.fn()}
          onPrep={jest.fn()}
          onLine={jest.fn()}
          onOpenRun={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(screen.queryByTestId("fo-cancel")).toBeNull();
    await fireEvent.press(await screen.findByTestId("fo-revert"));
    expect(screen.getByTestId("fo-reason-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("fo-reason"), "Dolum yapılmadı");
    await fireEvent.press(screen.getByTestId("fo-reason-confirm"));
    expect(await screen.findByText("Dolum geri alındı, emir iptal edildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ reason: "Dolum yapılmadı" });
  });

  it("yeni emri mamul, adet, hat ve depoyla kaydeder", async () => {
    const { calls } = mockServer({
      "GET /masterdata/materials/": {
        status: 200,
        body: page([{ id: 60, code: "MM-SIVI-1L", name: "Sıvı 1 L" }]),
      },
      "GET /masterdata/equipment/": {
        status: 200,
        body: page([{ id: 8, code: "HAT-1", name: "Hat 1" }]),
      },
      "GET /masterdata/locations/": {
        status: 200,
        body: page([
          {
            id: 3,
            code: "LOKASYON-0003",
            name: "Mamul",
            warehouse_code: "D",
            location_type: "STORAGE",
          },
        ]),
      },
      "POST /filling/orders/": { status: 201, body: order({ status: "DRAFT" }) },
    });
    const onSaved = jest.fn();
    await render(
      wrap(<FillOrderFormScreen onSaved={onSaved} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    await fireEvent.press(screen.getByTestId("fo-product"));
    await fireEvent.press(await screen.findByTestId("fo-product-picker-item-60"));
    await fireEvent.changeText(screen.getByTestId("fo-units"), "1.200");
    await fireEvent.changeText(screen.getByTestId("fo-date"), "21.12.2026");
    await fireEvent.press(screen.getByTestId("fo-line-field"));
    await fireEvent.press(await screen.findByTestId("fo-line-picker-item-8"));
    await fireEvent.press(screen.getByTestId("fo-location"));
    await fireEvent.press(await screen.findByTestId("fo-location-picker-item-3"));
    await fireEvent.press(screen.getByTestId("fo-save"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(4));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      finished_product: 60,
      planned_units: 1200,
      filling_line: 8,
      output_location: 3,
      planned_date: "2026-12-21",
      notes: "",
    });
    expect(calls.find((c) => c.url.includes("/materials/"))?.url).toContain(
      "material_type=FINISHED",
    );
  });
});

describe("Ambalaj reçeteleri", () => {
  it("listeler ve reçeteyi açar", async () => {
    mockServer({ "GET /filling/packaging-specs/": { status: 200, body: page([spec()]) } });
    const onOpen = jest.fn();
    await render(
      wrap(
        <PackSpecsScreen
          user={user({ "filling.specs": "v" })}
          onOpen={onOpen}
          onNew={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("MM-SIVI-1L v2")).toBeTruthy();
    expect(screen.queryByTestId("ps-new")).toBeNull();
    await fireEvent.press(screen.getByTestId("ps-7"));
    expect(onOpen).toHaveBeenCalledWith(7);
  });

  it("taslakta değişen satırı günceller, kaldırılanı siler, yeniyi ekler", async () => {
    const { calls } = mockServer({
      "GET /filling/packaging-specs/7/": { status: 200, body: spec() },
      "PATCH /filling/packaging-specs/7/": { status: 200, body: spec() },
      "PATCH /filling/packaging-spec-lines/81/": { status: 200, body: {} },
      "DELETE /filling/packaging-spec-lines/82/": { status: 204, body: null },
      "POST /filling/packaging-specs/7/lines/": { status: 201, body: {} },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([{ id: 52, code: "AMB-ETIKET", name: "Etiket" }]),
      },
    });
    await render(
      wrap(
        <PackSpecScreen
          id={7}
          user={user({ "filling.specs": "vc" })}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.changeText(await screen.findByTestId("ps-line-allowance-0"), "3");
    await fireEvent.press(screen.getByTestId("ps-line-remove-1"));
    await fireEvent.press(screen.getByTestId("ps-add-line"));
    await fireEvent.press(screen.getByTestId("ps-line-material-1"));
    await fireEvent.press(await screen.findByTestId("ps-material-picker-item-52"));
    await fireEvent.press(screen.getByTestId("ps-save"));
    expect(await screen.findByText("Kaydedildi.")).toBeTruthy();
    // Onay yetkisi yok: onay düğmesi görünmez.
    expect(screen.queryByTestId("ps-approve")).toBeNull();
    const writes = calls
      .filter((c) => c.method !== "GET")
      .map((c) => `${c.method} ${c.url.replace(/^.*\/api\/v1/, "")}`);
    expect(writes).toEqual([
      "PATCH /filling/packaging-specs/7/",
      "DELETE /filling/packaging-spec-lines/82/",
      "PATCH /filling/packaging-spec-lines/81/",
      "POST /filling/packaging-specs/7/lines/",
    ]);
    expect(calls.find((c) => c.url.endsWith("/lines/"))?.body).toEqual({
      material: 52,
      quantity_per_unit: "1",
      scrap_allowance_pct: "0",
    });
    expect(calls.find((c) => c.url.includes("/materials/"))?.url).toContain(
      "material_type=PACKAGING",
    );
  });

  it("onaylı sürüm salt okunur; yeni sürüm açılır", async () => {
    const { calls } = mockServer({
      "GET /filling/packaging-specs/7/": {
        status: 200,
        body: spec({ status: "APPROVED", status_display: "Onaylı", is_editable: false }),
      },
      "POST /filling/packaging-specs/7/copy/": {
        status: 201,
        body: spec({ id: 9, version_no: 3 }),
      },
    });
    const onOpen = jest.fn();
    await render(
      wrap(
        <PackSpecScreen
          id={7}
          user={user({ "filling.specs": "vca" })}
          onOpen={onOpen}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(
      await screen.findByText("Onaylı ya da eski sürüm değiştirilemez; yeni sürüm açın."),
    ).toBeTruthy();
    expect(screen.queryByTestId("ps-save")).toBeNull();
    expect(screen.queryByTestId("ps-approve")).toBeNull();
    await fireEvent.press(screen.getByTestId("ps-copy"));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(9));
    expect(calls.some((c) => c.url.endsWith("/copy/"))).toBe(true);
  });
});
