import { fireEvent, render, screen } from "@testing-library/react-native";
import { Vibration } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { LotDetail, ScanResult } from "../api/inventory";
import type { CurrentUser } from "../api/types";
import type { GoodsReceiptDetail, StockCountDetail } from "../api/warehouse";
import { warehouseTiles } from "../components/WarehouseTiles";
import { parseDate, parseQuantity } from "../format";
import { CountScreen, differenceText } from "../screens/warehouse/CountScreen";
import { ReceiptScreen } from "../screens/warehouse/ReceiptScreen";
import { TransferScreen } from "../screens/warehouse/TransferScreen";
import { mockServer } from "../test/fetch";

beforeEach(() => {
  jest.spyOn(Vibration, "vibrate").mockImplementation(() => undefined);
  setCsrfToken("tok");
});
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const depo = (access: Record<string, string>): CurrentUser => ({
  id: 3,
  username: "depo1",
  full_name: "Depo Bir",
  email: "",
  roles: ["depo"],
  is_superuser: false,
  is_admin: false,
  access,
  account_type: "staff",
  otp_enabled: false,
  password_change_required: false,
  otp_setup_required: false,
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;

const scanResult = (over: Partial<ScanResult>): ScanResult => ({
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

const lotDetail = (over: Partial<LotDetail> = {}): LotDetail => ({
  id: 11,
  lot_no: "HM-2026-0042",
  material: 3,
  material_code: "HM-LAS",
  material_name: "LABSA",
  material_type: "RAW",
  unit: "KG",
  status: "RELEASED",
  status_display: "Serbest",
  expiry_date: null,
  is_expired: false,
  supplier_name: null,
  supplier_lot_no: "",
  manufactured_at: null,
  source_display: "Satın alma",
  total_quantity: "1250.5000",
  balances: [
    {
      location: 1,
      location_code: "DEPO-A-01",
      location_name: "Raf",
      location_type: "STORAGE",
      quantity: "1000.0000",
    },
    {
      location: 2,
      location_code: "URETIM-1",
      location_name: "Üretim",
      location_type: "PRODUCTION",
      quantity: "250.5000",
    },
  ],
  ...over,
});

describe("Depo kutucukları", () => {
  it("yalnız yetkili işlemleri gösterir", () => {
    expect(warehouseTiles(depo({})).map((x) => x.page)).toEqual([]);
    expect(
      warehouseTiles(depo({ "inventory.receipts": "v", "inventory.adjustments": "v" })).map(
        (x) => x.page,
      ),
    ).toEqual(["receipts", "counts", "lookup"]);
    // Stok sorgu Görür ile açılır; transfer Değiştirir ister.
    expect(warehouseTiles(depo({ "inventory.stock": "v" })).map((x) => x.page)).toEqual([
      "stock",
      "lookup",
    ]);
    expect(warehouseTiles(depo({ "inventory.stock": "vc" })).map((x) => x.page)).toEqual([
      "transfer",
      "stock",
      "lookup",
    ]);
  });
});

describe("Mal kabul", () => {
  const receipt = (over: Partial<GoodsReceiptDetail> = {}): GoodsReceiptDetail => ({
    id: 5,
    number: "MK-2026-00012",
    status: "DRAFT",
    status_display: "Taslak",
    cancel_reason: "",
    posted_at: null,
    created_at: "2026-12-10T09:00:00+03:00",
    created_by_name: "Depo Bir",
    note: "",
    supplier: 4,
    supplier_code: "TED-1",
    supplier_name: "Kimya A.Ş.",
    receipt_date: "2026-12-10",
    delivery_note_no: "IRS-77",
    quarantine_location: 9,
    quarantine_location_code: "KARANTINA",
    storage_location: null,
    storage_location_code: null,
    lines: [
      {
        id: 51,
        line_no: 1,
        material: 3,
        material_code: "HM-LAS",
        material_name: "LABSA",
        requires_incoming_qc: true,
        quantity: "12.5000",
        unit: 1,
        unit_code: "KG",
        supplier_lot_no: "T-778",
        manufactured_at: null,
        expiry_date: "2027-03-31",
      },
    ],
    ...over,
  });

  it("yeni kabulü seçimlerle doldurur, kaydeder ve lotları açar", async () => {
    const { calls } = mockServer({
      "GET /masterdata/suppliers/": {
        status: 200,
        body: page([{ id: 4, code: "TED-1", name: "Kimya A.Ş." }]),
      },
      "GET /masterdata/locations/": {
        status: 200,
        body: page([
          {
            id: 9,
            code: "KARANTINA",
            name: "Karantina alanı",
            warehouse_code: "ANA",
            location_type: "QUARANTINE",
          },
        ]),
      },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([
          {
            id: 3,
            code: "HM-LAS",
            name: "LABSA",
            material_type: "RAW",
            base_unit: 1,
            base_unit_code: "KG",
            requires_incoming_qc: true,
          },
        ]),
      },
      "POST /inventory/goods-receipts/": { status: 201, body: receipt() },
      "POST /inventory/goods-receipts/5/post/": {
        status: 200,
        body: receipt({
          status: "POSTED",
          status_display: "Kaydedildi",
          lines: [
            {
              ...receipt().lines[0],
              created_lot: 77,
              created_lot_no: "HM-2026-0099",
              created_lot_status: "QUARANTINE",
            },
          ],
        }),
      },
    });
    await render(wrap(<ReceiptScreen id={null} onBack={jest.fn()} onSessionLost={jest.fn()} />));

    await fireEvent.press(screen.getByTestId("receipt-supplier"));
    await fireEvent.press(await screen.findByTestId("pick-supplier-item-4"));
    await fireEvent.changeText(screen.getByTestId("receipt-delivery-note"), "IRS-77");
    await fireEvent.press(screen.getByTestId("receipt-quarantine"));
    await fireEvent.press(await screen.findByTestId("pick-location-item-9"));

    await fireEvent.press(screen.getByTestId("receipt-add-line"));
    await fireEvent.press(await screen.findByTestId("line-material"));
    await fireEvent.press(await screen.findByTestId("pick-material-item-3"));
    await fireEvent.changeText(screen.getByTestId("line-quantity"), "12,5");
    await fireEvent.changeText(screen.getByTestId("line-supplier-lot"), "T-778");
    await fireEvent.changeText(screen.getByTestId("line-expiry"), "31.03.2027");
    await fireEvent.press(screen.getByTestId("line-apply"));
    expect(await screen.findByText("12,5 KG · T-778")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("receipt-post"));
    await fireEvent.press(await screen.findByTestId("receipt-post-confirm"));
    expect(await screen.findByText("MK-2026-00012 kaydedildi; 1 lot açıldı.")).toBeTruthy();
    expect(screen.getByText("Lot HM-2026-0099 · Karantina")).toBeTruthy();

    const saved = calls.find((c) => c.method === "POST" && c.url.endsWith("/goods-receipts/"))!;
    expect(saved.body).toMatchObject({
      supplier: 4,
      delivery_note_no: "IRS-77",
      quarantine_location: 9,
      storage_location: null,
      lines: [
        {
          material: 3,
          unit: 1,
          quantity: "12.5",
          supplier_lot_no: "T-778",
          expiry_date: "2027-03-31",
          manufactured_at: null,
        },
      ],
    });
    expect(saved.body).not.toHaveProperty("lines.0.unit_price");
    expect(saved.headers["X-CSRFToken"]).toBe("tok");
    // Kaydedilen kabul düzenlenemez.
    expect(screen.queryByTestId("receipt-post")).toBeNull();
  });

  it("taslağı açar, PATCH ile kaydeder ve sunucu hatasını gösterir", async () => {
    const { calls } = mockServer({
      "GET /inventory/goods-receipts/5/": { status: 200, body: receipt() },
      "PATCH /inventory/goods-receipts/5/": { status: 200, body: receipt() },
      "POST /inventory/goods-receipts/5/post/": {
        status: 400,
        body: {
          code: "receipt_location_required",
          detail: "Satır 1 (HM-LAS) için karantina lokasyonu seçilmelidir.",
        },
      },
    });
    await render(wrap(<ReceiptScreen id={5} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    expect(await screen.findByText("12,5 KG · T-778")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("receipt-post"));
    await fireEvent.press(await screen.findByTestId("receipt-post-confirm"));
    expect(
      await screen.findByText("Satır 1 (HM-LAS) için karantina lokasyonu seçilmelidir."),
    ).toBeTruthy();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.body).toMatchObject({ lines: [{ id: 51, quantity: "12.5" }] });
  });

  it("tedarikçisiz kabulü göndermez", async () => {
    const { calls } = mockServer({});
    await render(wrap(<ReceiptScreen id={null} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(screen.getByTestId("receipt-save"));
    expect(await screen.findByText("Tedarikçi gerekli.")).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it("okutulan mamulü mal kabul satırına almaz", async () => {
    mockServer({
      "GET /inventory/scan/": {
        status: 200,
        body: scanResult({
          kind: "material",
          material: {
            id: 8,
            code: "MM-1L",
            name: "Sıvı 1 L",
            material_type: "FINISHED",
            base_unit_code: "ADET",
          },
        }),
      },
    });
    await render(wrap(<ReceiptScreen id={null} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(screen.getByTestId("receipt-add-line"));
    const scan = await screen.findByTestId("line-scan");
    await fireEvent.changeText(scan, "8690000000012");
    await fireEvent(scan, "submitEditing");
    expect(
      await screen.findByText(
        "Okutulan kod mal kabule girebilen bir malzeme değil (hammadde ya da ambalaj).",
      ),
    ).toBeTruthy();
  });

  it("okutulan hammaddeyi temel birimiyle satıra koyar", async () => {
    mockServer({
      "GET /inventory/scan/": {
        status: 200,
        body: scanResult({
          kind: "material",
          material: {
            id: 3,
            code: "HM-LAS",
            name: "LABSA",
            material_type: "RAW",
            base_unit_code: "KG",
          },
        }),
      },
      "GET /masterdata/units/": {
        status: 200,
        body: page([
          { id: 1, code: "KG", name: "Kilogram" },
          { id: 2, code: "KG2", name: "Başka" },
        ]),
      },
    });
    await render(wrap(<ReceiptScreen id={null} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(screen.getByTestId("receipt-add-line"));
    const scan = await screen.findByTestId("line-scan");
    await fireEvent.changeText(scan, "MAT:HM-LAS");
    await fireEvent(scan, "submitEditing");
    expect(await screen.findByText("HM-LAS · LABSA")).toBeTruthy();
    expect(await screen.findByText("KG")).toBeTruthy();
  });
});

describe("Transfer", () => {
  it("lotu okutup seçilen kaynaktan okutulan hedefe taşır", async () => {
    const { calls } = mockServer({
      "GET /inventory/scan/": [
        {
          status: 200,
          body: scanResult({ lots: [{ ...lotDetail(), balances: undefined } as never] }),
        },
        {
          status: 200,
          body: scanResult({
            kind: "location",
            location: { id: 7, code: "DEPO-B-02", name: "Raf B", warehouse_code: "ANA" },
          }),
        },
      ],
      "GET /inventory/lots/11/": { status: 200, body: lotDetail() },
      "POST /inventory/transfers/": { status: 201, body: [] },
    });
    await render(wrap(<TransferScreen onBack={jest.fn()} onSessionLost={jest.fn()} />));
    const lotBox = screen.getByTestId("transfer-lot");
    await fireEvent.changeText(lotBox, "LOT:HM-2026-0042");
    await fireEvent(lotBox, "submitEditing");
    expect(await screen.findByTestId("transfer-lot-card")).toBeTruthy();
    // İki bakiye: kaynak seçilir, miktar tüm bakiye olur.
    await fireEvent.press(screen.getByTestId("transfer-from-2"));
    expect(screen.getByTestId("transfer-quantity").props.value).toBe("250,5");
    const target = screen.getByTestId("transfer-target");
    await fireEvent.changeText(target, "LOC:DEPO-B-02");
    await fireEvent(target, "submitEditing");
    expect(await screen.findByText("DEPO-B-02")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("transfer-quantity"), "100");
    await fireEvent.press(screen.getByTestId("transfer-submit"));
    expect(
      await screen.findByText("HM-2026-0042: 100 KG URETIM-1 → DEPO-B-02 taşındı."),
    ).toBeTruthy();
    const post = calls.find((c) => c.url.endsWith("/inventory/transfers/"))!;
    expect(post.body).toEqual({
      lot: 11,
      from_location: 2,
      to_location: 7,
      quantity: "100",
      note: "",
    });
  });

  it("lot kutusuna lokasyon okutulursa uyarır", async () => {
    mockServer({
      "GET /inventory/scan/": {
        status: 200,
        body: scanResult({
          kind: "location",
          location: { id: 7, code: "DEPO-B-02", name: "Raf B", warehouse_code: "ANA" },
        }),
      },
    });
    await render(wrap(<TransferScreen onBack={jest.fn()} onSessionLost={jest.fn()} />));
    const lotBox = screen.getByTestId("transfer-lot");
    await fireEvent.changeText(lotBox, "LOC:DEPO-B-02");
    await fireEvent(lotBox, "submitEditing");
    expect(await screen.findByText("Okutulan kod bir lot değil.")).toBeTruthy();
    expect(Vibration.vibrate).toHaveBeenCalledWith([0, 250, 120, 250]);
  });
});

describe("Sayım", () => {
  const count = (over: Partial<StockCountDetail> = {}): StockCountDetail => ({
    id: 21,
    number: "SD-2026-00003",
    status: "DRAFT",
    status_display: "Taslak",
    cancel_reason: "",
    posted_at: null,
    created_at: "2026-12-10T09:00:00+03:00",
    created_by_name: "Depo Bir",
    note: "",
    adjustment_date: "2026-12-10",
    lines: [
      {
        id: 61,
        lot: 11,
        lot_no: "HM-2026-0042",
        material_code: "HM-LAS",
        material_name: "LABSA",
        unit: "KG",
        location: 1,
        location_code: "DEPO-A-01",
        system_quantity: "1000.0000",
        counted_quantity: "998.0000",
        difference: "-2.0000",
        reason: "Sayım farkı",
      },
    ],
    ...over,
  });

  it("lokasyon ve lot okutup sayılan miktarı ekler, sayımı kaydeder", async () => {
    const { calls } = mockServer({
      "GET /inventory/scan/": [
        {
          status: 200,
          body: scanResult({
            kind: "location",
            location: { id: 1, code: "DEPO-A-01", name: "Raf", warehouse_code: "ANA" },
          }),
        },
        { status: 200, body: scanResult({ lots: [lotDetail() as never] }) },
      ],
      "GET /inventory/lots/11/": { status: 200, body: lotDetail() },
      "POST /inventory/adjustments/": { status: 201, body: count() },
      "POST /inventory/adjustments/21/post/": {
        status: 200,
        body: count({ status: "POSTED", status_display: "Kaydedildi" }),
      },
    });
    const user = depo({ "inventory.adjustments": "vca" });
    await render(
      wrap(<CountScreen id={null} user={user} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    await fireEvent.press(screen.getByTestId("count-add-line"));
    const loc = await screen.findByTestId("count-location");
    await fireEvent.changeText(loc, "LOC:DEPO-A-01");
    await fireEvent(loc, "submitEditing");
    expect(await screen.findByText("Lokasyon: DEPO-A-01")).toBeTruthy();
    const lot = screen.getByTestId("count-lot");
    await fireEvent.changeText(lot, "LOT:HM-2026-0042");
    await fireEvent(lot, "submitEditing");
    expect(await screen.findByText("Sistemde: 1.000 KG")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("count-counted"), "998");
    await fireEvent.press(screen.getByTestId("count-apply"));
    await fireEvent.press(screen.getByLabelText("Vazgeç"));
    expect(await screen.findByText("Fark: -2")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("count-post"));
    await fireEvent.press(await screen.findByTestId("count-post-confirm"));
    expect(
      await screen.findByText("SD-2026-00003 kaydedildi; farklar stoka yazıldı."),
    ).toBeTruthy();
    const saved = calls.find((c) => c.method === "POST" && c.url.endsWith("/adjustments/"))!;
    expect(saved.body).toMatchObject({
      adjustment_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      lines: [{ lot: 11, location: 1, counted_quantity: "998", reason: "Sayım farkı" }],
    });
  });

  it("Onaylar yetkisi yoksa yalnız taslak kaydedilir", async () => {
    mockServer({ "GET /inventory/adjustments/21/": { status: 200, body: count() } });
    const user = depo({ "inventory.adjustments": "vc" });
    await render(
      wrap(<CountScreen id={21} user={user} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("HM-2026-0042 · DEPO-A-01")).toBeTruthy();
    expect(screen.queryByTestId("count-post")).toBeNull();
    expect(
      screen.getByText("Sayımı stoka yazma yetkiniz yok; taslağı kaydedin, yetkili kişi kaydeder."),
    ).toBeTruthy();
  });

  it("lokasyon okutulmadan lot okutulursa uyarır", async () => {
    const { calls } = mockServer({});
    await render(
      wrap(
        <CountScreen
          id={null}
          user={depo({ "inventory.adjustments": "vc" })}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await fireEvent.press(screen.getByTestId("count-add-line"));
    const lot = await screen.findByTestId("count-lot");
    await fireEvent.changeText(lot, "LOT:X");
    await fireEvent(lot, "submitEditing");
    expect(await screen.findByText("Önce lokasyonu okutun.")).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});

describe("biçim yardımcıları", () => {
  it("miktar ve tarihi çözer, farkı yazar", () => {
    expect(parseQuantity("1.250,5")).toBe("1250.5");
    expect(parseQuantity("12.5")).toBe("12.5");
    expect(parseQuantity("007")).toBe("7");
    expect(parseQuantity("abc")).toBeNull();
    expect(parseQuantity("")).toBeNull();
    expect(parseDate("31.03.2027")).toBe("2027-03-31");
    expect(parseDate("1/2/2027")).toBe("2027-02-01");
    expect(parseDate("31.02.2027")).toBeNull();
    expect(parseDate("2027-03-31")).toBeNull();
    expect(differenceText("1000.0000", "998")).toBe("-2");
    expect(differenceText("250.5000", "251,25")).toBe("+0,75");
    expect(differenceText("5.0000", "5")).toBe("0");
  });
});
