import { fireEvent, render, screen } from "@testing-library/react-native";
import { Vibration } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { LotDetail, ScanLot, ScanResult } from "../api/inventory";
import type { CurrentUser } from "../api/types";
import { formatDate, formatQuantity } from "../format";
import { cleanScan, ScanScreen, VIBRATE_ERROR, VIBRATE_OK } from "../screens/ScanScreen";
import { mockServer } from "../test/fetch";

let vibrate: jest.SpyInstance;
beforeEach(() => {
  vibrate = jest.spyOn(Vibration, "vibrate").mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
});

const scanLot = (over: Partial<ScanLot> = {}): ScanLot => ({
  id: 11,
  lot_no: "HM-2026-0042",
  material: 3,
  material_code: "HM-LAS",
  material_name: "LABSA",
  material_type: "RAW",
  is_hazardous: true,
  unit: "KG",
  status: "RELEASED",
  status_display: "Serbest",
  expiry_date: "2027-03-31",
  is_expired: false,
  ...over,
});

const result = (over: Partial<ScanResult>): ScanResult => ({
  kind: "lot",
  code: "",
  lots: [],
  material: null,
  location: null,
  pallet: null,
  gs1: {},
  former_code: "",
  unit: "",
  units_per_case: null,
  warnings: [],
  ...over,
});

const detail = (over: Partial<LotDetail> = {}): LotDetail => ({
  ...scanLot(),
  supplier_name: "Kimya A.Ş.",
  supplier_lot_no: "T-778",
  manufactured_at: null,
  source_display: "Satın alma",
  total_quantity: "1250.5000",
  balances: [
    {
      location: 1,
      location_code: "DEPO-A-01",
      location_name: "Hammadde rafı",
      location_type: "STORAGE",
      quantity: "1000.0000",
    },
    {
      location: 2,
      location_code: "URETIM-1",
      location_name: "Üretim alanı",
      location_type: "PRODUCTION",
      quantity: "250.5000",
    },
  ],
  ...over,
});

const user = (access: Record<string, string> = {}): CurrentUser => ({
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

async function renderScreen(
  onSessionLost = jest.fn(),
  access: Record<string, string> = {},
  onTrace = jest.fn(),
  onOpenSample = jest.fn(),
) {
  await render(
    <SafeAreaProvider>
      <ScanScreen
        user={user(access)}
        onTrace={onTrace}
        onOpenSample={onOpenSample}
        onOpenLot={jest.fn()}
        onSessionLost={onSessionLost}
      />
    </SafeAreaProvider>,
  );
  return onSessionLost;
}

describe("Okut", () => {
  it("el terminalinden gelen lotu çözer, lot kartını ve bakiyeleri gösterir", async () => {
    const { calls } = mockServer({
      "GET /inventory/scan/": {
        status: 200,
        body: result({ code: "LOT:HM-2026-0042", lots: [scanLot()] }),
      },
      "GET /inventory/lots/11/": { status: 200, body: detail() },
    });
    await renderScreen();
    const input = screen.getByTestId("scan-input");
    // Okuyucu metni yazar ve Enter gönderir.
    await fireEvent.changeText(input, "LOT:HM-2026-0042\n");
    await fireEvent(input, "submitEditing");

    expect(await screen.findByTestId("lot-card-11")).toBeTruthy();
    expect(screen.getByText("HM-2026-0042")).toBeTruthy();
    expect(screen.getByText("Serbest")).toBeTruthy();
    expect(screen.getByText("Tehlikeli madde")).toBeTruthy();
    expect(screen.getByText("Hammadde · SKT: 31.03.2027")).toBeTruthy();
    expect(screen.getByText("DEPO-A-01")).toBeTruthy();
    expect(screen.getByText("250,5 KG")).toBeTruthy();
    expect(screen.getByText("Toplam: 1.250,5 KG")).toBeTruthy();
    expect(calls[0].url).toContain("code=LOT%3AHM-2026-0042");
    expect(calls[0].url).not.toContain("%0A");
    expect(vibrate).toHaveBeenCalledWith(VIBRATE_OK);
    // Alan bir sonraki okutma için boşalır.
    expect(screen.getByTestId("scan-input").props.value).toBe("");
  });

  it("izlenebilirlik yetkisi olana lot kartında geri ve ileri izleme düğmeleri gösterir", async () => {
    const routes = {
      "GET /inventory/scan/": { status: 200, body: result({ lots: [scanLot()] }) },
      "GET /inventory/lots/11/": { status: 200, body: detail() },
    };
    mockServer(routes);
    const onTrace = jest.fn();
    await renderScreen(jest.fn(), { "traceability.trace": "v" }, onTrace);
    await fireEvent.changeText(screen.getByTestId("scan-input"), "HM-2026-0042");
    await fireEvent(screen.getByTestId("scan-input"), "submitEditing");
    await fireEvent.press(await screen.findByTestId("trace-forward"));
    expect(onTrace).toHaveBeenCalledWith("forward", {
      id: 11,
      label: "HM-2026-0042 · HM-LAS - LABSA",
    });
  });

  it("izlenebilirlik yetkisi olmayana izleme düğmesi göstermez", async () => {
    mockServer({
      "GET /inventory/scan/": { status: 200, body: result({ lots: [scanLot()] }) },
      "GET /inventory/lots/11/": { status: 200, body: detail() },
    });
    await renderScreen();
    await fireEvent.changeText(screen.getByTestId("scan-input"), "HM-2026-0042");
    await fireEvent(screen.getByTestId("scan-input"), "submitEditing");
    expect(await screen.findByTestId("lot-card-11")).toBeTruthy();
    expect(screen.queryByTestId("trace-backward")).toBeNull();
  });

  it("numune okuyabilene lot kartında kalite bölümünü gösterir, numuneyi açar", async () => {
    mockServer({
      "GET /inventory/scan/": { status: 200, body: result({ lots: [scanLot()] }) },
      "GET /inventory/lots/11/": { status: 200, body: detail() },
      "GET /quality/samples/": {
        status: 200,
        body: {
          count: 1,
          next: null,
          previous: null,
          results: [
            {
              id: 8,
              number: "NM-2026-00008",
              status: "DECIDED",
              stage: "INCOMING",
              stage_display: "Giriş kontrolü",
              specification_label: null,
              decided_at: "2026-12-13T09:00:00+03:00",
              taken_at: null,
            },
          ],
        },
      },
    });
    const onOpenSample = jest.fn();
    await renderScreen(jest.fn(), { "quality.samples": "v" }, jest.fn(), onOpenSample);
    await fireEvent.changeText(screen.getByTestId("scan-input"), "HM-2026-0042");
    await fireEvent(screen.getByTestId("scan-input"), "submitEditing");
    await fireEvent.press(await screen.findByTestId("lot-sample-8"));
    expect(onOpenSample).toHaveBeenCalledWith(8);
  });

  it("bulunamayan kodda sunucunun mesajını gösterir ve hata titreşimi verir", async () => {
    mockServer({
      "GET /inventory/scan/": {
        status: 400,
        body: { code: "scan_not_found", detail: "Okutulan kod tanınmadı: XYZ." },
      },
    });
    await renderScreen();
    await fireEvent.changeText(screen.getByTestId("scan-input"), "XYZ");
    await fireEvent.press(screen.getByTestId("scan-submit"));
    expect(await screen.findByText("Okutulan kod tanınmadı: XYZ.")).toBeTruthy();
    expect(vibrate).toHaveBeenCalledWith(VIBRATE_ERROR);
  });

  it("boş okutmayı sunucuya göndermez", async () => {
    const { calls } = mockServer({});
    await renderScreen();
    await fireEvent.changeText(screen.getByTestId("scan-input"), "  ");
    await fireEvent.press(screen.getByTestId("scan-submit"));
    expect(await screen.findByText("Okutulan kod boş.")).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it("kamerayla okunan lokasyonu bir kez sorgular", async () => {
    const { calls } = mockServer({
      "GET /inventory/scan/": {
        status: 200,
        body: result({
          kind: "location",
          code: "LOC:DEPO-A-01",
          location: { id: 1, code: "DEPO-A-01", name: "Hammadde rafı", warehouse_code: "ANA" },
        }),
      },
    });
    await renderScreen();
    await fireEvent.press(screen.getByTestId("scan-camera"));
    const camera = await screen.findByTestId("camera-view");
    // Kamera aynı kodu art arda bildirir.
    await fireEvent(camera, "barcodeScanned", { data: "LOC:DEPO-A-01", type: "qr" });
    await fireEvent(camera, "barcodeScanned", { data: "LOC:DEPO-A-01", type: "qr" });
    expect(await screen.findByTestId("scan-result-location")).toBeTruthy();
    expect(screen.getByText("Depo: ANA")).toBeTruthy();
    expect(calls.filter((c) => c.url.includes("/inventory/scan/"))).toHaveLength(1);
    expect(screen.queryByTestId("camera-view")).toBeNull();
  });

  it("aynı numaralı birden çok lotta seçileni açar", async () => {
    mockServer({
      "GET /inventory/scan/": {
        status: 200,
        body: result({
          lots: [
            scanLot(),
            scanLot({
              id: 12,
              material_code: "AMB-SISE",
              material_name: "1 L şişe",
              material_type: "PACKAGING",
              status: "QUARANTINE",
              status_display: "Karantina",
              is_hazardous: false,
            }),
          ],
        }),
      },
      "GET /inventory/lots/12/": {
        status: 200,
        body: detail({ id: 12, status: "QUARANTINE", status_display: "Karantina", balances: [] }),
      },
    });
    await renderScreen();
    await fireEvent.changeText(screen.getByTestId("scan-input"), "HM-2026-0042");
    await fireEvent.press(screen.getByTestId("scan-submit"));
    expect(await screen.findByText("Bu numarada 2 lot var; birini seçin.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("open-lot-12"));
    expect(await screen.findByTestId("lot-card-12")).toBeTruthy();
    expect(screen.getByText("Bu lotun stokta bakiyesi yok.")).toBeTruthy();
  });

  it("koli GTIN'inde koli içi miktarı ve eski kod uyarısını gösterir", async () => {
    mockServer({
      "GET /inventory/scan/": {
        status: 200,
        body: result({
          kind: "material",
          material: {
            id: 3,
            code: "MM-SIVI-1L",
            name: "Sıvı deterjan 1 L",
            material_type: "FINISHED",
            base_unit_code: "ADET",
          },
          unit: "KOLI",
          units_per_case: "12.0000",
          former_code: "ESKI-1L",
        }),
      },
    });
    await renderScreen();
    await fireEvent.changeText(screen.getByTestId("scan-input"), "18690000000012");
    await fireEvent.press(screen.getByTestId("scan-submit"));
    expect(await screen.findByText("1 koli = 12 ADET")).toBeTruthy();
    expect(screen.getByText("Eski kodla bulundu (ESKI-1L); etiket yenilenmeli.")).toBeTruthy();
  });

  it("oturum düşünce üst bileşene bildirir", async () => {
    mockServer({
      "GET /inventory/scan/": {
        status: 401,
        body: { code: "not_authenticated", detail: "Oturum açın." },
      },
    });
    const onSessionLost = await renderScreen();
    await fireEvent.changeText(screen.getByTestId("scan-input"), "LOT:X");
    await fireEvent.press(screen.getByTestId("scan-submit"));
    await screen.findByTestId("scan-input");
    expect(onSessionLost).toHaveBeenCalled();
  });
});

describe("biçimler", () => {
  it("okutma metnini temizler, GS ayırıcısını korur", () => {
    expect(cleanScan("  LOT:A-1\r\n")).toBe("LOT:A-1");
    expect(cleanScan("0108690000000012\u001d10L-7")).toBe("0108690000000012\u001d10L-7");
  });

  it("miktar ve tarihi Türkçe yazar", () => {
    expect(formatQuantity("1250.5000")).toBe("1.250,5");
    expect(formatQuantity("12.0000")).toBe("12");
    expect(formatQuantity("-3.2500")).toBe("-3,25");
    expect(formatQuantity(null)).toBe("");
    expect(formatDate("2027-03-31")).toBe("31.03.2027");
    expect(formatDate(null)).toBe("");
  });
});
