import { fireEvent, render, screen } from "@testing-library/react-native";
import { Vibration } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { FillingOrderDetail, FillingRunDetail } from "../api/filling";
import type { CurrentUser } from "../api/types";
import { fillingTiles } from "../components/WarehouseTiles";
import { FillOrderScreen } from "../screens/filling/FillOrderScreen";
import { FillPrepOrderScreen } from "../screens/filling/FillPrepOrderScreen";
import { FillRunScreen, parseUnits } from "../screens/filling/FillRunScreen";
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

const run = (over: Partial<FillingRunDetail> = {}): FillingRunDetail => ({
  id: 8,
  sequence: 1,
  order: 4,
  order_number: "DO-2026-00012",
  order_status: "IN_PROGRESS",
  finished_product_code: "MM-SIVI-1L",
  finished_product_name: "Sıvı deterjan 1 L",
  status: "IN_PROGRESS",
  status_display: "Devam ediyor",
  output_lot: 90,
  output_lot_no: "MM-2026-0031",
  output_lot_status_display: "Karantina",
  operator_name: "U",
  started_at: "2026-12-10T10:00:00+03:00",
  finished_at: null,
  good_units: null,
  theoretical_bulk: null,
  actual_bulk: null,
  bulk_variance_pct: null,
  finish_note: "",
  cancel_reason: "",
  bulk_product: 7,
  bulk_product_code: "BLK-SIVI",
  bulk_unit: "KG",
  fill_quantity: "1.0000",
  fill_unit_code: "LT",
  planned_units: 1200,
  line_location_code: "LOKASYON-0001",
  consumptions: [],
  scraps: [],
  scanned_lots: [],
  packaging: [
    {
      id: 1,
      sequence: 1,
      material: 50,
      material_code: "AMB-SISE-1L",
      material_name: "Şişe 1 L",
      unit: "ADET",
      quantity_per_unit: "1.000000",
    },
  ],
  bulk_lots: [
    {
      material: 7,
      material_code: "BLK-SIVI",
      unit: "KG",
      lot: 70,
      lot_no: "BLK-2026-0010",
      expiry_date: null,
      location: 9,
      location_code: "TANK-1",
      quantity: "800.0000",
    },
  ],
  line_stock: [
    {
      material: 50,
      material_code: "AMB-SISE-1L",
      unit: "ADET",
      lot: 55,
      lot_no: "AMB-2026-0100",
      expiry_date: null,
      location: 1,
      location_code: "LOKASYON-0001",
      quantity: "1224.0000",
    },
  ],
  allowed_transitions: ["COMPLETED", "CANCELLED"],
  ...over,
});

describe("Dolum kutucukları", () => {
  it("yetkiye göre görünür", () => {
    expect(fillingTiles(user({})).map((x) => x.page)).toEqual([]);
    expect(
      fillingTiles(user({ "filling.prep": "vc", "filling.runs": "vc" })).map((x) => x.page),
    ).toEqual(["fillPrep", "filling"]);
  });
});

describe("Ambalaj hazırlama", () => {
  it("önerilen lottan kalan kadar hazırlar ve ambalajı hazır işaretler", async () => {
    const { calls } = mockServer({
      "GET /filling/orders/4/": [
        { status: 200, body: order() },
        {
          status: 200,
          body: order({
            status: "MATERIAL_PREP",
            status_display: "Ambalaj hazırlanıyor",
            allowed_transitions: ["MATERIAL_READY", "CANCELLED"],
          }),
        },
      ],
      "GET /filling/orders/4/pick-suggestions/": {
        status: 200,
        body: [
          {
            id: 1,
            lot: 55,
            lot_no: "AMB-2026-0100",
            expiry_date: null,
            location: 3,
            location_code: "LOKASYON-0003",
            quantity: "5000.0000",
            unit: "ADET",
          },
        ],
      },
      "POST /filling/orders/4/picks/": {
        status: 201,
        body: {
          id: 3,
          requirement: 21,
          material_code: "AMB-SISE-1L",
          unit: "ADET",
          lot: 55,
          lot_no: "AMB-2026-0100",
          quantity: "1224.0000",
          from_location_code: "LOKASYON-0003",
          to_location_code: "LOKASYON-0001",
          picked_by_name: "U",
          picked_at: "2026-12-10T10:00:00+03:00",
          returned_at: null,
        },
      },
      "POST /filling/orders/4/mark-ready/": {
        status: 200,
        body: order({ status: "MATERIAL_READY", status_display: "Ambalaj hazır" }),
      },
    });
    await render(wrap(<FillPrepOrderScreen id={4} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(await screen.findByTestId("req-21"));
    await fireEvent.press(await screen.findByTestId("suggest-55"));
    expect(screen.getByTestId("pick-quantity").props.value).toBe("1224");
    await fireEvent.press(screen.getByTestId("pick-submit"));
    expect(
      await screen.findByText(
        "AMB-2026-0100: 1.224 ADET LOKASYON-0003 → LOKASYON-0001 hazırlandı.",
      ),
    ).toBeTruthy();
    expect(calls.find((c) => c.url.endsWith("/picks/"))!.body).toEqual({
      requirement: 21,
      lot: 55,
      quantity: "1224",
    });
    await fireEvent.press(await screen.findByTestId("mark-ready"));
    await fireEvent.press(await screen.findByTestId("mark-ready-confirm"));
    expect(await screen.findByText("DO-2026-00012: ambalaj hazır.")).toBeTruthy();
  });
});

describe("Dolum emri", () => {
  it("partiyi başlatıp partiye geçer", async () => {
    mockServer({
      "GET /filling/orders/4/": {
        status: 200,
        body: order({ status: "MATERIAL_READY", status_display: "Ambalaj hazır" }),
      },
      "POST /filling/runs/": { status: 201, body: run() },
    });
    const onOpenRun = jest.fn();
    await render(
      wrap(
        <FillOrderScreen
          id={4}
          onBack={jest.fn()}
          onOpenRun={onOpenRun}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(screen.queryByTestId("finish-filling")).toBeNull();
    await fireEvent.press(await screen.findByTestId("start-run"));
    await fireEvent.press(await screen.findByTestId("start-run-confirm"));
    await screen.findByTestId("start-run");
    expect(onOpenRun).toHaveBeenCalledWith(8);
  });

  it("açık parti yoksa ve biten parti varsa dolumu bitirir", async () => {
    const completed = {
      ...run(),
      status: "COMPLETED" as const,
      status_display: "Tamamlandı",
      good_units: 1190,
    };
    const { calls } = mockServer({
      "GET /filling/orders/4/": {
        status: 200,
        body: order({
          status: "IN_PROGRESS",
          status_display: "Dolumda",
          runs: [completed],
          allowed_transitions: ["QC_PENDING"],
        }),
      },
      "POST /filling/orders/4/finish/": {
        status: 200,
        body: order({ status: "QC_PENDING", status_display: "Analiz bekliyor" }),
      },
    });
    await render(
      wrap(
        <FillOrderScreen
          id={4}
          onBack={jest.fn()}
          onOpenRun={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Sağlam: 1190 adet")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("finish-filling"));
    await fireEvent.press(await screen.findByTestId("finish-filling-confirm"));
    expect(await screen.findByText("DO-2026-00012: dolum bitti, analiz bekliyor.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ note: "" });
  });
});

const bulkRow = {
  id: 1,
  kind: "BULK" as const,
  kind_display: "Bulk",
  material: 7,
  material_code: "BLK-SIVI",
  unit: "KG",
  lot: 70,
  lot_no: "BLK-2026-0010",
  location_code: "TANK-1",
  quantity: "1250.5000",
  consumed_at: "2026-12-10T10:05:00+03:00",
};

describe("Dolum partisi", () => {
  it("bulk tüketir, ambalaj okutur ve sunucu hatasını gösterir", async () => {
    const { calls } = mockServer({
      "GET /filling/runs/8/": { status: 200, body: run() },
      "POST /filling/runs/8/consume-bulk/": {
        status: 200,
        body: run({
          consumptions: [bulkRow],
        }),
      },
      "POST /filling/runs/8/scan/": [
        {
          status: 400,
          body: { code: "lot_material_mismatch", detail: "Lot bu reçetenin ambalajı değil." },
        },
        {
          status: 200,
          body: run({
            consumptions: [bulkRow],
            scanned_lots: [
              {
                id: 2,
                material: 50,
                material_code: "AMB-SISE-1L",
                material_name: "Şişe 1 L",
                lot: 55,
                lot_no: "AMB-2026-0100",
                scanned_at: "2026-12-10T10:06:00+03:00",
              },
            ],
          }),
        },
      ],
    });
    await render(wrap(<FillRunScreen id={8} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(await screen.findByTestId("consume-bulk"));
    await fireEvent.press(await screen.findByTestId("bulk-lot-70"));
    await fireEvent.changeText(screen.getByTestId("bulk-quantity"), "1.250,5");
    await fireEvent.press(screen.getByTestId("bulk-submit"));
    expect(await screen.findByText("BLK-2026-0010: 1.250,5 KG bulk tüketildi.")).toBeTruthy();
    expect(calls.find((c) => c.url.endsWith("/consume-bulk/"))!.body).toEqual({
      lot: 70,
      quantity: "1250.5",
    });

    const scan = screen.getByTestId("pack-scan");
    await fireEvent.changeText(scan, "AMB-2026-0999");
    await fireEvent(scan, "submitEditing");
    expect(await screen.findByText("Lot bu reçetenin ambalajı değil.")).toBeTruthy();
    expect(Vibration.vibrate).toHaveBeenLastCalledWith([0, 250, 120, 250]);
    expect(calls.filter((c) => c.url.endsWith("/scan/"))[0].body).toEqual({
      lot_no: "AMB-2026-0999",
    });

    await fireEvent.press(screen.getByTestId("stock-55"));
    expect(await screen.findByText("Okutuldu: AMB-2026-0100")).toBeTruthy();
    expect(calls.filter((c) => c.url.endsWith("/scan/"))[1].body).toEqual({ lot: 55 });
    // Kaydı olan parti iptal edilemez.
    expect(screen.queryByTestId("cancel-run")).toBeNull();
  });

  it("'Diğer' firede not ister, mamul firesini adetle kaydeder", async () => {
    const { calls } = mockServer({
      "GET /filling/runs/8/": { status: 200, body: run() },
      "POST /filling/runs/8/scrap/": {
        status: 200,
        body: run({
          scraps: [
            {
              id: 1,
              kind: "FINISHED",
              kind_display: "Mamul",
              material_code: "MM-SIVI-1L",
              unit: "ADET",
              lot_no: null,
              quantity: "3.0000",
              reason_code: "OTHER",
              reason_display: "Diğer",
              note: "Düşen koli",
              recorded_at: "2026-12-10T10:10:00+03:00",
            },
          ],
        }),
      },
    });
    await render(wrap(<FillRunScreen id={8} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(await screen.findByTestId("add-scrap"));
    await fireEvent.press(await screen.findByTestId("scrap-reason-OTHER"));
    await fireEvent.changeText(screen.getByTestId("scrap-quantity"), "3");
    await fireEvent.press(screen.getByTestId("scrap-submit"));
    expect(await screen.findByText("“Diğer” nedeninde not girilmelidir.")).toBeTruthy();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await fireEvent.changeText(screen.getByTestId("scrap-note"), "Düşen koli");
    await fireEvent.press(screen.getByTestId("scrap-submit"));
    expect(await screen.findByText("Mamul firesi: 3 adet.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({
      kind: "FINISHED",
      reason_code: "OTHER",
      quantity: "3",
      note: "Düşen koli",
    });
  });

  it("ambalaj firesinde lot ister ve okutulan lotla kaydeder", async () => {
    const scannedRun = run({
      scanned_lots: [
        {
          id: 2,
          material: 50,
          material_code: "AMB-SISE-1L",
          material_name: "Şişe 1 L",
          lot: 55,
          lot_no: "AMB-2026-0100",
          scanned_at: "2026-12-10T10:06:00+03:00",
        },
      ],
    });
    const { calls } = mockServer({
      "GET /filling/runs/8/": { status: 200, body: scannedRun },
      "POST /filling/runs/8/scrap/": { status: 200, body: scannedRun },
    });
    await render(wrap(<FillRunScreen id={8} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(await screen.findByTestId("add-scrap"));
    await fireEvent.press(await screen.findByTestId("scrap-kind-PACKAGING"));
    await fireEvent.press(screen.getByTestId("scrap-reason-DAMAGED_PACKAGING"));
    await fireEvent.changeText(screen.getByTestId("scrap-quantity"), "4");
    await fireEvent.press(screen.getByTestId("scrap-submit"));
    expect(await screen.findByText("Lot okutun ya da önerilenlerden seçin.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("scrap-lot-55"));
    await fireEvent.press(screen.getByTestId("scrap-submit"));
    expect(await screen.findByText("Ambalaj firesi: 4 ADET.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({
      kind: "PACKAGING",
      reason_code: "DAMAGED_PACKAGING",
      quantity: "4",
      lot: 55,
      note: "",
    });
  });

  it("sağlam adetle partiyi bitirir", async () => {
    const { calls } = mockServer({
      "GET /filling/runs/8/": { status: 200, body: run() },
      "POST /filling/runs/8/finish/": {
        status: 200,
        body: run({ status: "COMPLETED", status_display: "Tamamlandı", good_units: 1190 }),
      },
    });
    await render(wrap(<FillRunScreen id={8} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    expect(await screen.findByTestId("cancel-run")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("finish-run"));
    expect(screen.getByTestId("good-units").props.value).toBe("1200");
    await fireEvent.changeText(screen.getByTestId("good-units"), "11,5");
    await fireEvent.press(screen.getByTestId("finish-run-confirm"));
    expect(await screen.findByText("Sağlam adet sıfırdan büyük tam sayı olmalıdır.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("good-units"), "1190");
    await fireEvent.press(screen.getByTestId("finish-run-confirm"));
    expect(await screen.findByText("Parti 1 bitirildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ good_units: 1190, note: "" });
    expect(screen.queryByTestId("finish-run")).toBeNull();
  });

  it("kayıtsız partiyi gerekçeyle iptal eder", async () => {
    const { calls } = mockServer({
      "GET /filling/runs/8/": { status: 200, body: run() },
      "POST /filling/runs/8/cancel/": {
        status: 200,
        body: run({ status: "CANCELLED", status_display: "İptal" }),
      },
    });
    await render(wrap(<FillRunScreen id={8} onBack={jest.fn()} onSessionLost={jest.fn()} />));
    await fireEvent.press(await screen.findByTestId("cancel-run"));
    await fireEvent.changeText(await screen.findByTestId("cancel-reason"), "Hat arızası");
    await fireEvent.press(screen.getByTestId("cancel-confirm"));
    expect(await screen.findByText("Parti 1 iptal edildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ reason: "Hat arızası" });
  });
});

describe("parseUnits", () => {
  it("yalnız pozitif tam sayı", () => {
    expect(parseUnits("1190")).toBe(1190);
    expect(parseUnits("0")).toBeNull();
    expect(parseUnits("2,5")).toBeNull();
    expect(parseUnits("abc")).toBeNull();
  });
});
