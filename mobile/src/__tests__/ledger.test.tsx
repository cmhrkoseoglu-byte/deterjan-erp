import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { LedgerEntry, Statement } from "../api/ledger";
import type { CurrentUser } from "../api/types";
import { ledgerTiles } from "../components/WarehouseTiles";
import { balanceText, PartnerScreen, PartnersScreen } from "../screens/ledger/LedgerScreens";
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
const partner = {
  id: 1,
  code: "M-001",
  name: "Örnek Market",
  payment_term_days: 30,
  vat_exempt: false,
  is_active: true,
};
const balance = {
  currency: "TRY" as const,
  last_date: "2026-12-10",
  debit: "1500.00",
  credit: "500.00",
  balance: "1000.00",
  overdue: "300.00",
  aging: { not_due: "700.00", d1_30: "300.00", d31_60: "0", d61_90: "0", d90_plus: "0" },
};

const entry = (over: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id: 50,
  number: "CH-2026-00050",
  entry_date: "2026-12-05",
  kind: "SALE",
  kind_display: "Satış (sevkiyat)",
  currency: "TRY",
  debit: "1500.00",
  credit: "0.00",
  method: "",
  method_display: "",
  reference: "",
  description: "",
  shipment: 8,
  shipment_number: "SV-2026-00008",
  goods_receipt: null,
  goods_receipt_number: null,
  customer_return: null,
  customer_return_number: null,
  reversal_of: null,
  reversal_of_number: null,
  created_by_name: "Sistem",
  ...over,
});

const statement = (over: Partial<Statement> = {}): Statement => ({
  partner,
  currencies: [
    {
      currency: "TRY",
      opening: "0.00",
      total_debit: "1500.00",
      total_credit: "500.00",
      closing: "1000.00",
      rows: [
        { entry: entry(), balance: "1500.00", due_date: "2027-01-04", is_reversed: false },
        {
          entry: entry({
            id: 51,
            number: "CH-2026-00051",
            kind: "COLLECTION",
            kind_display: "Tahsilat",
            debit: "0.00",
            credit: "500.00",
            method: "TRANSFER",
            method_display: "Havale / EFT",
            shipment: null,
            shipment_number: null,
          }),
          balance: "1000.00",
          due_date: null,
          is_reversed: false,
        },
      ],
    },
  ],
  returns: [
    {
      id: 5,
      number: "IA-2026-00005",
      return_date: "2026-12-12",
      status: "RECEIVED",
      shipment_number: null,
      has_credit: false,
    },
  ],
  ...over,
});

const ACCOUNTANT = { "ledger.customers": "vc", "ledger.suppliers": "vc", "sensitive.prices": "v" };

const partnerRoutes = () => ({
  "GET /ledger/customers/1/": { status: 200, body: { partner, balances: [balance], missing: 1 } },
  "GET /ledger/customers/1/statement/": { status: 200, body: statement() },
  "GET /ledger/customers/missing-prices/": {
    status: 200,
    body: [
      {
        kind: "shipment",
        line_id: 90,
        document_id: 8,
        document_number: "SV-2026-00009",
        document_date: "2026-12-11",
        material_code: "MM-SIVI-1L",
        material_name: "Sıvı deterjan 1 L",
        quantity: "24.0000",
        unit_code: "ADET",
      },
    ],
  },
});

describe("Cari kutucukları ve bakiye metni", () => {
  it("yetkiye göre görünür; bakiye yönü B/A", () => {
    expect(ledgerTiles(user({ "ledger.suppliers": "v" })).map((tile) => tile.page)).toEqual([
      "ledgerSuppliers",
    ]);
    expect(balanceText("1000.00", "TRY")).toBe("1.000,00 TRY (B)");
    expect(balanceText("-250", "EUR")).toBe("250,00 EUR (A)");
    expect(balanceText("0", "TRY")).toBe("0,00 TRY");
  });
});

describe("Cari listesi", () => {
  it("toplamları gösterir, süzgeç ve arama istekte gider", async () => {
    const { calls } = mockServer({
      "GET /ledger/customers/": {
        status: 200,
        body: {
          count: 1,
          next: null,
          previous: null,
          results: [{ partner, balances: [balance], missing: 2 }],
          totals: [{ currency: "TRY", open: "1000.00", advance: "0.00", overdue: "300.00" }],
        },
      },
    });
    const onOpen = jest.fn();
    await render(
      wrap(<PartnersScreen side="customers" user={user(ACCOUNTANT)} onOpen={onOpen} {...noop} />),
    );
    expect(await screen.findByText("Toplam alacağımız: 1.000,00 TRY")).toBeTruthy();
    expect(screen.getByText("2 belgenin tutarı eksik")).toBeTruthy();
    expect(calls[0].url).toContain("with_balance=true");
    await fireEvent.press(screen.getByTestId("led-overdue"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("overdue=true"));
    await fireEvent.changeText(screen.getByTestId("led-search"), "Örnek");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search="));
    await fireEvent.press(screen.getByTestId("led-1"));
    expect(onOpen).toHaveBeenCalledWith(1);
  });

  it("tedarikçide devir notu; fiyat yetkisi yoksa tutar yok", async () => {
    mockServer({
      "GET /ledger/suppliers/": {
        status: 200,
        body: {
          count: 1,
          next: null,
          previous: null,
          results: [
            { partner, balances: [{ currency: "TRY", last_date: "2026-12-10" }], missing: 0 },
          ],
        },
      },
    });
    await render(
      wrap(
        <PartnersScreen
          side="suppliers"
          user={user({ "ledger.suppliers": "v" })}
          onOpen={jest.fn()}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText(/20 Kasım 2026 itibarıyla/)).toBeTruthy();
    expect(screen.getByText("Tutarları görme yetkiniz yok (Fiyatları görür).")).toBeTruthy();
    expect(screen.queryByText(/TRY \(B\)/)).toBeNull();
  });
});

describe("Cari ekstresi", () => {
  it("bakiye, yaşlandırma, ekstre ve eksik fiyatı gösterir; otomatik kayıt iptal edilemez", async () => {
    await mockServer(partnerRoutes());
    await render(wrap(<PartnerScreen side="customers" id={1} user={user(ACCOUNTANT)} {...noop} />));
    expect(await screen.findByText("CH-2026-00050")).toBeTruthy();
    expect(screen.getAllByText("1.000,00 TRY (B)").length).toBeGreaterThan(0);
    expect(screen.getByText("1-30 gün")).toBeTruthy();
    expect(await screen.findByText("SV-2026-00009 · 11.12.2026")).toBeTruthy();
    expect(screen.queryByTestId("led-reverse-50")).toBeNull();
    expect(screen.getByTestId("led-reverse-51")).toBeTruthy();
    expect(screen.getByText("İade dekontu girilmedi")).toBeTruthy();
  });

  it("tarih aralığı ekstre isteğine gider", async () => {
    const { calls } = mockServer(partnerRoutes());
    await render(wrap(<PartnerScreen side="customers" id={1} user={user(ACCOUNTANT)} {...noop} />));
    await screen.findByText("CH-2026-00050");
    await fireEvent.changeText(screen.getByTestId("led-from"), "01.12.2026");
    await fireEvent.press(screen.getByTestId("led-apply"));
    await waitFor(() =>
      expect(calls[calls.length - 1].url).toContain("statement/?date_from=2026-12-01"),
    );
  });

  it("tahsilat girer", async () => {
    const { calls } = mockServer({
      ...partnerRoutes(),
      "POST /ledger/customers/1/entries/": {
        status: 201,
        body: entry({ id: 60, number: "CH-2026-00060", kind: "COLLECTION" }),
      },
    });
    await render(wrap(<PartnerScreen side="customers" id={1} user={user(ACCOUNTANT)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("led-new-payment"));
    await fireEvent.changeText(screen.getByTestId("led-amount"), "750,50");
    await fireEvent.press(screen.getByTestId("led-method-CHECK"));
    await fireEvent.changeText(screen.getByTestId("led-reference"), "ÇEK-12");
    await fireEvent.press(screen.getByTestId("led-save"));
    expect(await screen.findByText("Kaydedildi: CH-2026-00060")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      kind: "COLLECTION",
      entry_date: expect.any(String),
      currency: "TRY",
      amount: "750.50",
      direction: null,
      method: "CHECK",
      reference: "ÇEK-12",
      description: "",
      exchange_rate: null,
      customer_return: null,
    });
  });

  it("iade dekontunda önerilen tutarı doldurur", async () => {
    const { calls } = mockServer({
      ...partnerRoutes(),
      "GET /ledger/customers/1/return-suggestion/": {
        status: 200,
        body: { customer_return: 5, suggestion: [{ currency: "TRY", amount: "240.00" }] },
      },
      "POST /ledger/customers/1/entries/": {
        status: 201,
        body: entry({ id: 61, number: "CH-2026-00061", kind: "RETURN_CREDIT" }),
      },
    });
    await render(wrap(<PartnerScreen side="customers" id={1} user={user(ACCOUNTANT)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("led-new-entry"));
    await fireEvent.press(screen.getByTestId("led-kind-RETURN_CREDIT"));
    await fireEvent.press(screen.getByTestId("led-ret-5"));
    expect(await screen.findByText("Önerilen tutar: 240,00 TRY")).toBeTruthy();
    expect(screen.getByTestId("led-amount").props.value).toBe("240,00");
    await fireEvent.press(screen.getByTestId("led-save"));
    await waitFor(() =>
      expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
        kind: "RETURN_CREDIT",
        amount: "240.00",
        customer_return: 5,
        method: "",
      }),
    );
  });

  it("elle kaydı ters kayıtla iptal eder", async () => {
    const { calls } = mockServer({
      ...partnerRoutes(),
      "POST /ledger/customers/1/reverse/": {
        status: 201,
        body: entry({ id: 62, kind: "REVERSAL" }),
      },
    });
    await render(wrap(<PartnerScreen side="customers" id={1} user={user(ACCOUNTANT)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("led-reverse-51"));
    await fireEvent.changeText(screen.getByTestId("led-reason"), "Yanlış tutar");
    await fireEvent.press(screen.getByTestId("led-reverse-confirm"));
    expect(await screen.findByText("Kayıt iptal edildi (ters kayıt yazıldı).")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      entry: 51,
      reason: "Yanlış tutar",
    });
  });

  it("fiyatı eksik sevkiyat satırına fiyat girer", async () => {
    const { calls } = mockServer({
      ...partnerRoutes(),
      "POST /ledger/customers/shipment-line-prices/": { status: 200, body: [entry()] },
    });
    await render(wrap(<PartnerScreen side="customers" id={1} user={user(ACCOUNTANT)} {...noop} />));
    await fireEvent.press(await screen.findByTestId("led-price-90"));
    await fireEvent.changeText(screen.getByTestId("led-unit-price"), "42,5");
    await fireEvent.press(screen.getByTestId("led-price-currency-EUR"));
    await fireEvent.press(screen.getByTestId("led-price-save"));
    expect(await screen.findByText("Fiyat girildi; satır cariye yazıldı.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      line: 90,
      unit_price: "42.5",
      currency: "EUR",
      note: "",
    });
  });

  it("yalnız görme yetkisinde kayıt düğmeleri yok", async () => {
    mockServer(partnerRoutes());
    await render(
      wrap(
        <PartnerScreen
          side="customers"
          id={1}
          user={user({ "ledger.customers": "v", "sensitive.prices": "v" })}
          {...noop}
        />,
      ),
    );
    await screen.findByText("CH-2026-00050");
    expect(screen.queryByTestId("led-new-payment")).toBeNull();
    expect(screen.queryByTestId("led-reverse-51")).toBeNull();
    expect(screen.queryByTestId("led-price-90")).toBeNull();
  });
});
