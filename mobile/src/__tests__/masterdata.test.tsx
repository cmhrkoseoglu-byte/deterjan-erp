import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { CurrentUser } from "../api/types";
import { masterDataTiles } from "../components/WarehouseTiles";
import {
  decimalKey,
  materialConfig,
  toFormValues,
  toPayload,
} from "../screens/masterdata/entities";
import {
  CompanyScreen,
  LabelSettingsScreen,
  MasterListScreen,
} from "../screens/masterdata/MasterDataScreens";
import { mockServer } from "../test/fetch";

beforeEach(() => setCsrfToken("tok"));
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;

const user = (access: Record<string, string>, isAdmin = false): CurrentUser => ({
  id: 3,
  username: "u",
  full_name: "U",
  email: "",
  roles: [],
  is_superuser: false,
  is_admin: isAdmin,
  access,
  account_type: "staff",
  otp_enabled: false,
  password_change_required: false,
  otp_setup_required: false,
});

const noop = { onBack: jest.fn(), onSessionLost: jest.fn() };
const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const material = (over: Record<string, unknown> = {}) => ({
  id: 20,
  code: "MM-SIVI-1L",
  name: "Sıvı deterjan 1 L",
  material_type: "FINISHED",
  material_type_display: "Mamul",
  category: null,
  category_name: null,
  base_unit: 1,
  base_unit_code: "ADET",
  density: null,
  shelf_life_days: 730,
  min_stock: "100.0000",
  gtin: "8690000000017",
  gtin_locked: true,
  requires_incoming_qc: false,
  is_hazardous: false,
  storage_notes: "",
  vat_rate: "20.00",
  is_active: true,
  former_codes: ["MM-001"],
  ...over,
});

const CARDS = { "masterdata.cards": "vc" };

describe("Ana veri yardımcıları", () => {
  it("form değerleri ve gövde web'deki gibi çevrilir", () => {
    const values = toFormValues(materialConfig.fields, material());
    expect(values.min_stock).toBe("100");
    expect(values.requires_incoming_qc).toBe(false);
    const payload = toPayload(materialConfig.fields, { ...values, density: "1,05", category: "" });
    expect(payload).toMatchObject({ density: "1.05", category: null, shelf_life_days: 730 });
    expect(decimalKey("12,000")).toBe("12");
    expect(decimalKey("abc")).toBeNull();
  });

  it("kutucuklar bölüm yetkisine göre", () => {
    expect(
      masterDataTiles(user({ "masterdata.reference": "v", "recipes.recipes": "v" })).map(
        (tile) => tile.page,
      ),
    ).toEqual(["md:units", "md:printers", "mdLabels", "rcpList"]);
  });
});

describe("Ana veri listesi", () => {
  it("listeler, süzgeçler; görüntüleyen salt okunur açar", async () => {
    const { calls } = mockServer({
      "GET /masterdata/materials/": { status: 200, body: page([material()]) },
    });
    await render(
      wrap(
        <MasterListScreen
          endpoint="materials"
          user={user({ "masterdata.cards": "v" })}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("MM-SIVI-1L - Sıvı deterjan 1 L")).toBeTruthy();
    expect(calls[0].url).toContain("is_active=true");
    expect(screen.queryByTestId("md-new")).toBeNull();
    await fireEvent.press(screen.getByTestId("md-type-RAW"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("material_type=RAW"));
    await fireEvent.press(screen.getByTestId("md-active-all"));
    await waitFor(() => expect(calls[calls.length - 1].url).not.toContain("is_active"));
    await fireEvent.press(screen.getByTestId("md-20"));
    expect(await screen.findByText("Bu kaydı yalnızca görüntüleyebilirsiniz.")).toBeTruthy();
    expect(screen.queryByTestId("md-save")).toBeNull();
  });

  it("düzenler: kilitli GTIN ve admin dışında kod gönderilmez", async () => {
    const { calls } = mockServer({
      "GET /masterdata/materials/": { status: 200, body: page([material()]) },
      "PATCH /masterdata/materials/20/": { status: 200, body: material() },
    });
    await render(wrap(<MasterListScreen endpoint="materials" user={user(CARDS)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("md-20"));
    expect(screen.getByText("Lotu olan mamulün GTIN'i değiştirilemez.")).toBeTruthy();
    expect(screen.getByText(/Eski kodlar: MM-001/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("mdf-name"), "Sıvı deterjan 1 lt");
    await fireEvent.press(screen.getByTestId("mdf-vat_rate-10.00"));
    await fireEvent.press(screen.getByTestId("md-save"));
    expect(await screen.findByText("Kaydedildi.")).toBeTruthy();
    const body = calls.find((call) => call.method === "PATCH")?.body as Record<string, unknown>;
    expect(body.name).toBe("Sıvı deterjan 1 lt");
    expect(body.vat_rate).toBe("10.00");
    expect(body).not.toHaveProperty("code");
    expect(body).not.toHaveProperty("gtin");
  });

  it("yeni kayıtta kodu sistem verir; alan hatası alanın altına yazılır", async () => {
    const { calls } = mockServer({
      "GET /masterdata/warehouses/": { status: 200, body: page([]) },
      "GET /coding/suggest/masterdata.warehouse/": {
        status: 200,
        body: { key: "masterdata.warehouse", active: true, code: "DP-0003", format: "DP-0000" },
      },
      "POST /masterdata/warehouses/": [
        {
          status: 400,
          body: {
            code: "validation_error",
            detail: "Geçersiz veri.",
            errors: { name: ["Bu ad kullanılıyor."] },
          },
        },
        { status: 201, body: { id: 3, code: "DP-0003", name: "Yedek", is_active: true } },
      ],
    });
    await render(wrap(<MasterListScreen endpoint="warehouses" user={user(CARDS)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("md-new"));
    expect(await screen.findByDisplayValue("DP-0003")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("md-save"));
    expect(screen.getByText("Bu alan zorunlu.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("mdf-name"), "Yedek");
    await fireEvent.press(screen.getByTestId("md-save"));
    expect(await screen.findByText("Bu ad kullanılıyor.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("md-save"));
    expect(await screen.findByText("Kaydedildi. Kod: DP-0003")).toBeTruthy();
    expect(calls.filter((call) => call.method === "POST")[0].body).toEqual({ name: "Yedek" });
  });

  it("dönüşümde koli GTIN'i yalnız KOLI biriminde; öneri istenir", async () => {
    const { calls } = mockServer({
      "GET /masterdata/conversions/": { status: 200, body: page([]) },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([{ id: 20, code: "MM-SIVI-1L", name: "Sıvı", is_active: true }]),
      },
      "GET /masterdata/units/": {
        status: 200,
        body: page([{ id: 9, code: "KOLI", name: "Koli", is_active: true }]),
      },
      "GET /masterdata/materials/20/case-gtin-suggestion/": {
        status: 200,
        body: { gtin: "18690000000014", reason: "" },
      },
      "POST /masterdata/conversions/": { status: 201, body: { id: 4, is_active: true } },
    });
    await render(wrap(<MasterListScreen endpoint="conversions" user={user(CARDS)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("md-new"));
    expect(screen.queryByTestId("mdf-gtin")).toBeNull();
    await fireEvent.press(screen.getByTestId("mdf-material"));
    await fireEvent.press(await screen.findByTestId("mdf-picker-item-20"));
    await fireEvent.press(screen.getByTestId("mdf-unit"));
    await fireEvent.press(await screen.findByTestId("mdf-picker-item-9"));
    await fireEvent.changeText(screen.getByTestId("mdf-factor_to_base"), "12");
    await fireEvent.press(screen.getByTestId("mdf-gtin-suggest"));
    expect(await screen.findByDisplayValue("18690000000014")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("md-save"));
    expect(await screen.findByText("Kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      material: 20,
      unit: 9,
      factor_to_base: "12",
      gtin: "18690000000014",
    });
  });

  it("pasife alma onay ister", async () => {
    const { calls } = mockServer({
      "GET /masterdata/categories/": {
        status: 200,
        body: page([{ id: 2, code: "KAT-1", name: "Sıvılar", is_active: true }]),
      },
      "POST /masterdata/categories/2/deactivate/": { status: 200, body: {} },
    });
    await render(wrap(<MasterListScreen endpoint="categories" user={user(CARDS)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("md-toggle-2"));
    expect(screen.getByText(/KAT-1 - Sıvılar pasife alınsın mı/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("md-deactivate-confirm"));
    expect(await screen.findByText("Güncellendi.")).toBeTruthy();
    expect(calls.some((call) => call.url.includes("/categories/2/deactivate/"))).toBe(true);
  });
});

describe("Firma bilgileri ve etiket ayarları", () => {
  it("firma bilgilerini denetleyip PUT ile kaydeder", async () => {
    const profile = {
      legal_name: "Örnek Kimya A.Ş.",
      address: "",
      tax_office: "",
      tax_number: "",
      trade_registry_no: "",
      mersis_no: "",
    };
    const { calls } = mockServer({
      "GET /masterdata/company/": { status: 200, body: profile },
      "PUT /masterdata/company/": { status: 200, body: profile },
    });
    await render(wrap(<CompanyScreen user={user({ "masterdata.company": "vc" })} {...noop} />));
    await fireEvent.changeText(await screen.findByTestId("co-tax"), "123");
    await fireEvent.press(screen.getByTestId("co-save"));
    expect(screen.getByText("Vergi no 10 ya da 11 haneli bir sayı olmalı.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("co-tax"), "1234567890");
    await fireEvent.press(screen.getByTestId("co-save"));
    expect(await screen.findByText("Firma bilgileri kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PUT")?.body).toMatchObject({
      tax_number: "1234567890",
    });
  });

  it("etiket ayarlarını görüntüleyen değiştiremez", async () => {
    mockServer({
      "GET /masterdata/label-settings/": {
        status: 200,
        body: {
          company_name: "INNCOS",
          gs1_company_prefix: "869000",
          sscc_extension_digit: 0,
          next_sscc_serial: 12,
          default_printer: null,
          default_printer_code: null,
          sscc_enabled: true,
        },
      },
    });
    await render(
      wrap(<LabelSettingsScreen user={user({ "masterdata.reference": "v" })} {...noop} />),
    );
    expect(await screen.findByText("SSCC palet etiketi açık.")).toBeTruthy();
    expect(
      screen.getByText("Etiket ayarlarını yalnızca sistem yöneticisi değiştirir."),
    ).toBeTruthy();
    expect(screen.queryByTestId("lbl-save")).toBeNull();
  });
});
