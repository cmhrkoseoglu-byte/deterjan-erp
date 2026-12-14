import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import {
  compareLines,
  type Recipe,
  type RecipeLine,
  type RecipeVersionDetail,
} from "../api/recipes";
import type { CurrentUser } from "../api/types";
import { RecipeScreen, RecipesScreen, VersionScreen } from "../screens/recipes/RecipeScreens";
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

const noop = { onBack: jest.fn(), onSessionLost: jest.fn() };
const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });
const WRITER = { "recipes.recipes": "vc" };

const recipe: Recipe = {
  id: 1,
  code: "RCP-001",
  name: "Sıvı deterjan",
  product: 30,
  product_code: "YM-SIVI",
  product_name: "Sıvı deterjan dökme",
  notes: "",
  approved_version: { id: 5, version_no: 1 },
  latest_version_no: 2,
  is_active: true,
};

const line = (over: Partial<RecipeLine> = {}): RecipeLine => ({
  id: 70,
  version: 6,
  sequence: 1,
  material: 40,
  material_code: "HM-LABSA",
  material_name: "LABSA",
  quantity: "120.0000",
  unit: 1,
  unit_code: "KG",
  tolerance_pct: "2.00",
  instruction: "",
  is_water: false,
  ...over,
});

const version = (over: Partial<RecipeVersionDetail> = {}): RecipeVersionDetail => ({
  id: 6,
  recipe: 1,
  recipe_code: "RCP-001",
  recipe_name: "Sıvı deterjan",
  product: 30,
  version_no: 2,
  status: "DRAFT",
  status_display: "Taslak",
  batch_size: "1000.0000",
  batch_unit: 1,
  batch_unit_code: "KG",
  change_note: "Parfüm azaltıldı",
  copied_from: 5,
  copied_from_no: 1,
  approved_by_name: null,
  approved_at: null,
  created_at: "2026-12-14T08:00:00Z",
  created_by_name: "Ayşe",
  lines: [line()],
  steps: [
    {
      id: 80,
      version: 6,
      sequence: 1,
      description: "Suyu ısıt",
      duration_min: 15,
      temperature_c: "40.0",
      mixer_rpm: null,
    },
  ],
  can_edit: true,
  can_approve: true,
  ...over,
});

describe("Sürüm karşılaştırma", () => {
  it("eklenen, çıkarılan, değişen satırları bulur", () => {
    const rows = compareLines(
      [line(), line({ id: 71, material: 41, material_code: "SU" })],
      [line({ quantity: "120.0" }), line({ id: 72, material: 42, material_code: "PARFUM" })],
    );
    expect(rows.map((row) => [row.material_code, row.change])).toEqual([
      ["HM-LABSA", "same"],
      ["SU", "removed"],
      ["PARFUM", "added"],
    ]);
    expect(compareLines([line()], [line({ quantity: "121" })])[0].change).toBe("changed");
  });
});

describe("Reçeteler", () => {
  it("listeler ve yeni reçete açar (ürün dökme)", async () => {
    const { calls } = mockServer({
      "GET /recipes/recipes/": { status: 200, body: page([recipe]) },
      "GET /coding/suggest/recipes.recipe/": {
        status: 200,
        body: { key: "recipes.recipe", active: false, code: null, format: "" },
      },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([{ id: 30, code: "YM-SIVI", name: "Sıvı deterjan dökme", is_active: true }]),
      },
      "POST /recipes/recipes/": { status: 201, body: { ...recipe, id: 2 } },
    });
    const onOpen = jest.fn();
    await render(wrap(<RecipesScreen user={user(WRITER)} onOpen={onOpen} {...noop} />));
    expect(await screen.findByText("Onaylı sürüm 1")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rcp-new"));
    await fireEvent.changeText(screen.getByTestId("rcp-code"), "RCP-002");
    await fireEvent.changeText(screen.getByTestId("rcp-name"), "Yeni");
    await fireEvent.press(screen.getByTestId("rcp-product"));
    await fireEvent.press(await screen.findByTestId("rcp-product-picker-item-30"));
    await fireEvent.press(screen.getByTestId("rcp-save"));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(2));
    expect(calls.find((call) => call.url.includes("/masterdata/materials/"))?.url).toContain(
      "material_type=BULK",
    );
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      code: "RCP-002",
      name: "Yeni",
      notes: "",
      product: 30,
    });
  });

  it("reçete kartı: sürümler ve yeni sürüm", async () => {
    const { calls } = mockServer({
      "GET /recipes/recipes/1/": { status: 200, body: recipe },
      "GET /recipes/recipes/1/versions/": { status: 200, body: [version()] },
      "GET /masterdata/units/": {
        status: 200,
        body: page([{ id: 1, code: "KG", name: "Kilogram", is_active: true }]),
      },
      "POST /recipes/recipes/1/versions/": { status: 201, body: version({ id: 7, version_no: 3 }) },
    });
    const onOpenVersion = jest.fn();
    await render(
      wrap(<RecipeScreen id={1} user={user(WRITER)} onOpenVersion={onOpenVersion} {...noop} />),
    );
    expect(await screen.findByText("v1 kopyası")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rcp-new-version"));
    await fireEvent.changeText(screen.getByTestId("rcv-batch"), "500,5");
    await fireEvent.press(screen.getByTestId("rcv-unit"));
    await fireEvent.press(await screen.findByTestId("rcv-unit-picker-item-1"));
    await fireEvent.press(screen.getByTestId("rcv-save"));
    await waitFor(() => expect(onOpenVersion).toHaveBeenCalledWith(7));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      batch_size: "500.5",
      batch_unit: 1,
      change_note: "",
    });
  });
});

describe("Sürüm", () => {
  const routes = () => ({
    "GET /recipes/versions/6/": { status: 200, body: version() },
    "GET /recipes/recipes/1/versions/": {
      status: 200,
      body: [version(), version({ id: 5, version_no: 1, status: "APPROVED" })],
    },
  });

  it("onaylar; satır düzenler ve kaldırır", async () => {
    const { calls } = mockServer({
      ...routes(),
      "POST /recipes/versions/6/approve/": { status: 200, body: version() },
      "PATCH /recipes/lines/70/": { status: 200, body: line() },
      "DELETE /recipes/lines/70/": { status: 204 },
    });
    await render(
      wrap(
        <VersionScreen
          id={6}
          recipeId={1}
          user={user(WRITER)}
          onOpenVersion={jest.fn()}
          {...noop}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("rcl-edit-70"));
    await fireEvent.changeText(screen.getByTestId("rcl-quantity"), "125,5");
    await fireEvent.press(screen.getByTestId("rcl-save"));
    expect(await screen.findByText("Satır kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toMatchObject({
      material: 40,
      quantity: "125.5",
      unit: 1,
      tolerance_pct: "2",
      sequence: 1,
    });
    await fireEvent.press(screen.getByTestId("rcl-remove-70"));
    await fireEvent.press(screen.getByTestId("rcv-remove-confirm"));
    expect(await screen.findByText("Kaldırıldı.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rcv-approve"));
    await fireEvent.changeText(screen.getByTestId("rcv-note"), "Laboratuvar onayı");
    await fireEvent.press(screen.getByTestId("rcv-note-confirm"));
    expect(await screen.findByText("Sürüm onaylandı.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/approve/"))?.body).toEqual({
      note: "Laboratuvar onayı",
    });
  });

  it("onaylı sürüm kilitli; kopya yeni taslağı açar", async () => {
    const onOpenVersion = jest.fn();
    mockServer({
      ...routes(),
      "GET /recipes/versions/6/": {
        status: 200,
        body: version({ status: "APPROVED", can_edit: false, can_approve: false }),
      },
      "POST /recipes/versions/6/copy/": { status: 201, body: version({ id: 9, version_no: 3 }) },
    });
    await render(
      wrap(
        <VersionScreen
          id={6}
          recipeId={1}
          user={user(WRITER)}
          onOpenVersion={onOpenVersion}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText(/değiştirilemez/)).toBeTruthy();
    expect(screen.queryByTestId("rcl-add")).toBeNull();
    expect(screen.queryByTestId("rcv-approve")).toBeNull();
    await fireEvent.press(screen.getByTestId("rcv-copy"));
    await fireEvent.press(screen.getByTestId("rcv-note-confirm"));
    await waitFor(() => expect(onOpenVersion).toHaveBeenCalledWith(9));
  });

  it("karşılaştırır ve ölçekler", async () => {
    const { calls } = mockServer({
      ...routes(),
      "GET /recipes/versions/5/": {
        status: 200,
        body: version({ id: 5, version_no: 1, lines: [line({ quantity: "100" })] }),
      },
      "GET /recipes/versions/6/scale/": {
        status: 200,
        body: [
          {
            sequence: 1,
            line: 70,
            material: 40,
            material_code: "HM-LABSA",
            material_name: "LABSA",
            quantity: "240.0000",
            unit: 1,
            unit_code: "KG",
            tolerance_pct: "2.00",
            is_water: false,
          },
        ],
      },
    });
    await render(
      wrap(
        <VersionScreen
          id={6}
          recipeId={1}
          user={user({ "recipes.recipes": "v" })}
          onOpenVersion={jest.fn()}
          {...noop}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("rcv-compare-5"));
    expect(await screen.findByText("Değişti")).toBeTruthy();
    expect(screen.getByText("100 KG → 120 KG")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("rcx-qty"), "2000");
    await fireEvent.press(screen.getByTestId("rcx-scale"));
    expect(await screen.findByText("240 KG · ±%2")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/scale/"))?.url).toContain("qty=2000&unit=1");
    expect(screen.queryByTestId("rcv-copy")).toBeNull();
  });
});
