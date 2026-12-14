import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { LotDetail } from "../api/inventory";
import type { CurrentUser } from "../api/types";
import { warehouseTiles } from "../components/WarehouseTiles";
import { ReceiptsScreen } from "../screens/warehouse/lists";
import { LotScreen } from "../screens/warehouse/LotScreen";
import { LotsScreen, StockScreen } from "../screens/warehouse/StockScreens";
import { mockServer } from "../test/fetch";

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

const page = <T,>(results: T[], count = results.length) => ({
  count,
  next: null,
  previous: null,
  results,
});

const lot = (over: Partial<LotDetail> = {}): LotDetail => ({
  id: 11,
  lot_no: "HM-2026-0042",
  material: 3,
  material_code: "HM-LAS",
  material_name: "LABSA",
  material_type: "RAW",
  unit: "KG",
  status: "QUARANTINE",
  status_display: "Karantina",
  expiry_date: "2027-03-31",
  is_expired: false,
  supplier_name: "Kimya A.Ş.",
  supplier_lot_no: "T-778",
  manufactured_at: null,
  source_display: "Satın alma",
  total_quantity: "1000.0000",
  balances: [
    {
      location: 1,
      location_code: "KAR-01",
      location_name: "Karantina",
      location_type: "QUARANTINE",
      quantity: "1000.0000",
    },
  ],
  allowed_transitions: ["RELEASED", "BLOCKED", "REJECTED"],
  receipt: { model: "inventory.goodsreceipt", id: 4, number: "MK-2026-00004" },
  status_note: "",
  released_by_name: null,
  released_at: null,
  ...over,
});

const movement = (over: object = {}) => ({
  id: 50,
  movement_type: "RECEIPT",
  movement_type_display: "Mal kabul",
  location_code: "KAR-01",
  quantity: "1000.0000",
  unit: "KG",
  document_number: "MK-2026-00004",
  is_reversed: false,
  note: "",
  created_at: "2026-12-13T09:00:00+03:00",
  created_by_name: "Depo",
  ...over,
});

describe("Depo kutucukları", () => {
  it("stok sorgu ve lotlar bölüm yetkisiyle görünür", () => {
    expect(warehouseTiles(user({ "inventory.stock": "v" })).map((t) => t.page)).toEqual([
      "stock",
      "lookup",
    ]);
    expect(warehouseTiles(user({ "inventory.lots": "v" })).map((t) => t.page)).toEqual([
      "lots",
      "lookup",
    ]);
  });
});

describe("Stok sorgu ve lotlar", () => {
  it("bakiyeleri süzer, rezerveyi gösterir, lotu açar", async () => {
    const { calls } = mockServer({
      "GET /inventory/balances/": {
        status: 200,
        body: page(
          [
            {
              id: 7,
              material_code: "HM-LAS",
              material_name: "LABSA",
              lot: 11,
              lot_no: "HM-2026-0042",
              lot_status: "RELEASED",
              lot_status_display: "Serbest",
              expiry_date: null,
              location_code: "DEPO-A",
              location_name: "Depo A",
              quantity: "800.0000",
              reserved_quantity: "200.0000",
              available_quantity: "600.0000",
              unit: "KG",
            },
          ],
          60,
        ),
      },
    });
    const onOpenLot = jest.fn();
    await render(
      wrap(<StockScreen onOpenLot={onOpenLot} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("DEPO-A · 800 KG")).toBeTruthy();
    expect(screen.getByText("Rezerve 200 · kullanılabilir 600")).toBeTruthy();
    expect(screen.getByText("59 kayıt daha var; aramayı daraltın.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("stock-status-QUARANTINE"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("lot_status=QUARANTINE"));
    await fireEvent.changeText(screen.getByTestId("stock-search"), "LAS");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=LAS"));
    await fireEvent.press(screen.getByTestId("balance-7"));
    expect(onOpenLot).toHaveBeenCalledWith(11);
  });

  it("lot listesi stoğu olanlarla başlar; süzgeç kaldırılabilir", async () => {
    const { calls } = mockServer({
      "GET /inventory/lots/": {
        status: 200,
        body: page([{ ...lot(), is_expired: true }]),
      },
    });
    await render(
      wrap(<LotsScreen onOpenLot={jest.fn()} onBack={jest.fn()} onSessionLost={jest.fn()} />),
    );
    expect(await screen.findByText("SKT geçmiş")).toBeTruthy();
    expect(calls[0].url).toContain("has_stock=true");
    await fireEvent.press(screen.getByTestId("lots-with-stock"));
    await waitFor(() => expect(calls[calls.length - 1].url).not.toContain("has_stock"));
  });
});

describe("Lot ayrıntısı", () => {
  function renderLot(
    access: Record<string, string>,
    extra: Partial<Record<string, jest.Mock>> = {},
  ) {
    return render(
      wrap(
        <LotScreen
          id={11}
          user={user(access)}
          onTrace={extra.onTrace ?? jest.fn()}
          onTransfer={extra.onTransfer ?? jest.fn()}
          onOpenSample={jest.fn()}
          onRework={extra.onRework ?? jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
  }

  it("bilgileri ve hareketleri gösterir; ters kayıt gerekçe ister", async () => {
    const { calls } = mockServer({
      "GET /inventory/lots/11/": { status: 200, body: lot() },
      "GET /inventory/movements/": {
        status: 200,
        body: page([
          movement(),
          movement({
            id: 51,
            quantity: "-50.0000",
            movement_type_display: "Transfer çıkış",
            is_reversed: true,
          }),
        ]),
      },
      "POST /inventory/movements/50/reverse/": { status: 200, body: [] },
    });
    const onTransfer = jest.fn();
    await renderLot({ "inventory.stock": "vc" }, { onTransfer });
    expect(await screen.findByText("Mal kabul: MK-2026-00004")).toBeTruthy();
    expect(screen.getByText("+1.000 KG")).toBeTruthy();
    expect(screen.getByText("-50 KG")).toBeTruthy();
    expect(screen.getByText("Geri alındı")).toBeTruthy();
    // Geri alınmış harekette düğme yok; elle serbest bırakma ve bloke yetkisi yok.
    expect(screen.queryByTestId("move-reverse-51")).toBeNull();
    expect(screen.queryByTestId("lot-release")).toBeNull();
    expect(screen.queryByTestId("lot-block")).toBeNull();
    expect(calls.find((c) => c.url.includes("/movements/"))?.url).toContain("lot=11");

    await fireEvent.press(screen.getByTestId("lot-transfer"));
    expect(onTransfer).toHaveBeenCalledWith(11);

    await fireEvent.press(screen.getByTestId("move-reverse-50"));
    expect(screen.getByTestId("reverse-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("reverse-reason"), "Yanlış miktar");
    await fireEvent.press(screen.getByTestId("reverse-confirm"));
    expect(await screen.findByText("Ters kayıt yazıldı.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ reason: "Yanlış miktar" });
  });

  it("karantinadaki lotu elle serbest bırakırken hedef lokasyon ister", async () => {
    const { calls } = mockServer({
      "GET /inventory/lots/11/": { status: 200, body: lot() },
      "GET /inventory/movements/": { status: 200, body: page([]) },
      "GET /masterdata/locations/": {
        status: 200,
        body: page([
          { id: 9, code: "DEPO-B", name: "Depo B", warehouse_code: "D1", location_type: "STORAGE" },
        ]),
      },
      "POST /inventory/lots/11/release/": {
        status: 200,
        body: lot({ status: "RELEASED", status_display: "Serbest" }),
      },
    });
    await renderLot({ "inventory.manual_release": "va", "inventory.lot_block": "va" });
    expect(await screen.findByTestId("lot-block")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("lot-release"));
    await fireEvent.changeText(screen.getByTestId("lot-decision-note"), "Tedarikçi CoA yeterli");
    expect(screen.getByTestId("lot-decision-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId("lot-target"));
    await fireEvent.press(await screen.findByTestId("lot-target-picker-item-9"));
    await fireEvent.press(screen.getByTestId("lot-decision-confirm"));
    expect(await screen.findByText("Lot kararı kaydedildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      note: "Tedarikçi CoA yeterli",
      to_location: 9,
    });
  });
});

describe("Belge geçmişi", () => {
  it("mal kabulde tüm belgeler aranır ve durum gösterilir", async () => {
    const { calls } = mockServer({
      "GET /inventory/goods-receipts/": {
        status: 200,
        body: page([
          {
            id: 4,
            number: "MK-2026-00004",
            status: "POSTED",
            status_display: "Kaydedildi",
            supplier_name: "Kimya A.Ş.",
            receipt_date: "2026-12-12",
            line_count: 2,
          },
        ]),
      },
    });
    await render(
      wrap(
        <ReceiptsScreen
          user={user({ "inventory.receipts": "v" })}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    await screen.findByText("MK-2026-00004");
    expect(calls[0].url).toContain("status=DRAFT");
    await fireEvent.press(screen.getByTestId("receipts-all"));
    await waitFor(() => expect(calls[calls.length - 1].url).not.toContain("status="));
    expect(await screen.findByText(/· Kaydedildi$/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("receipts-search"), "MK-4");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=MK-4"));
  });
});
