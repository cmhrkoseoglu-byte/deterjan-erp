import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { CurrentUser } from "../api/types";
import { reportTiles } from "../components/WarehouseTiles";
import {
  defaultParams,
  formatValue,
  JobsScreen,
  ReportsScreen,
} from "../screens/reporting/ReportScreens";
import { mockServer } from "../test/fetch";

declare const globalThis: { __files: { written: unknown[]; shared: { uri: string }[] } };

beforeEach(() => {
  setCsrfToken("tok");
  globalThis.__files.shared.length = 0;
});
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;
const noop = { onBack: jest.fn(), onSessionLost: jest.fn() };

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

const stockReport = {
  code: "stock",
  title: "Stok durumu",
  description: "Lot bazında stok",
  filters: ["material", "lot_status", "date_from", "date_to"],
  default_days: 30,
  columns: [],
};

const reportPage = (count: number, results: Record<string, unknown>[]) => ({
  code: "stock",
  title: "Stok durumu",
  columns: [
    { key: "lot_no", label: "Lot no", kind: "text" },
    { key: "quantity", label: "Miktar", kind: "number" },
    { key: "value", label: "Değer", kind: "money" },
    { key: "released", label: "Serbest", kind: "boolean" },
  ],
  summary: [{ key: "total", label: "Toplam değer", kind: "money", value: "1500" }],
  filters: {},
  count,
  sync_limit: 1000,
  results,
});

describe("Rapor yardımcıları", () => {
  it("biçim ve varsayılan tarih aralığı web'deki gibi", () => {
    expect(formatValue("1250.5", "money")).toBe("1.250,50");
    expect(formatValue("12.5000", "number")).toBe("12,5");
    expect(formatValue(true, "boolean")).toBe("Evet");
    expect(formatValue("2026-12-01", "date")).toBe("01.12.2026");
    expect(defaultParams(stockReport, "2026-12-14")).toEqual({
      date_from: "2026-11-15",
      date_to: "2026-12-14",
    });
  });

  it("kutucuklar raporlama bölümü görene", () => {
    expect(reportTiles(user({}))).toEqual([]);
    expect(reportTiles(user({ "reporting.stock": "v" })).map((tile) => tile.page)).toEqual([
      "rpReports",
      "rpJobs",
    ]);
  });
});

describe("Raporlar", () => {
  it("raporu gösterir, süzer, PDF paylaşır; büyük dosya arka plana gider", async () => {
    const { calls } = mockServer({
      "GET /reporting/reports/": { status: 200, body: [stockReport] },
      "GET /reporting/reports/stock/": [
        {
          status: 200,
          body: reportPage(1, [
            { lot_no: "HM-0001", quantity: "12.5000", value: "1500", released: true },
          ]),
        },
      ],
      "GET /masterdata/materials/": {
        status: 200,
        body: {
          count: 1,
          next: null,
          previous: null,
          results: [{ id: 4, code: "HM-1", name: "LABSA", is_active: true }],
        },
      },
      "POST /reporting/reports/stock/export/": [
        { status: 200, file: { content: "%PDF", type: "application/pdf", name: "stok.pdf" } },
        { status: 202, body: { id: 3, status: "QUEUED" } },
      ],
    });
    await render(wrap(<ReportsScreen {...noop} />));
    expect(await screen.findByText("HM-0001")).toBeTruthy();
    expect(screen.getByText("Değer: 1.500,00")).toBeTruthy();
    expect(screen.getByText("Toplam değer: 1.500,00")).toBeTruthy();
    expect(calls[1].url).toMatch(/date_from=\d{4}-\d{2}-\d{2}/);

    await fireEvent.press(screen.getByTestId("rp-filters"));
    await fireEvent.press(screen.getByTestId("rp-f-lot_status-RELEASED"));
    await fireEvent.press(screen.getByTestId("rp-f-material"));
    await fireEvent.press(await screen.findByTestId("rp-picker-item-4"));
    await fireEvent.changeText(screen.getByTestId("rp-f-date_from"), "01.12.2026");
    await fireEvent.press(screen.getByTestId("rp-apply"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("material=4"));
    const url = calls[calls.length - 1].url;
    expect(url).toContain("lot_status=RELEASED");
    expect(url).toContain("date_from=2026-12-01");
    expect(url).not.toContain("__label");
    expect(await screen.findByText(/Malzeme: HM-1 - LABSA/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("rp-pdf"));
    expect(await screen.findByText(/stok.pdf hazır/)).toBeTruthy();
    const post = calls.find((call) => call.method === "POST");
    expect(post?.body).toMatchObject({ file_format: "pdf", material: "4", lot_status: "RELEASED" });
    expect(post?.body).not.toHaveProperty("material__label");
    await fireEvent.press(screen.getByTestId("rp-xlsx"));
    expect(await screen.findByText(/arka planda hazırlanıyor/)).toBeTruthy();
  });

  it("satırlar sayfa sayfa eklenir", async () => {
    const rows = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) => ({
        lot_no: `L-${from + i}`,
        quantity: "1",
        value: "1",
        released: false,
      }));
    mockServer({
      "GET /reporting/reports/": {
        status: 200,
        body: [{ ...stockReport, default_days: null, filters: [] }],
      },
      "GET /reporting/reports/stock/": [
        { status: 200, body: reportPage(60, rows(1, 50)) },
        { status: 200, body: reportPage(60, rows(51, 10)) },
      ],
    });
    await render(wrap(<ReportsScreen {...noop} />));
    expect(await screen.findByText("L-50")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rp-more"));
    expect(await screen.findByText("L-60")).toBeTruthy();
    expect(screen.queryByTestId("rp-more")).toBeNull();
  });
});

describe("İndirmeler", () => {
  it("hazır dosyayı paylaşır; yetkisi kalkana düğme çıkmaz", async () => {
    const job = {
      id: 3,
      title: "Stok durumu",
      file_format: "xlsx",
      file_format_display: "Excel",
      status: "DONE",
      status_display: "Hazır",
      file_name: "stok.xlsx",
      row_count: 1200,
      error: "",
      created_at: "2026-12-14T08:00:00Z",
      expires_at: "2026-12-21T08:00:00Z",
      can_download: true,
      download_required: [],
    };
    mockServer({
      "GET /reporting/jobs/": {
        status: 200,
        body: {
          count: 2,
          next: null,
          previous: null,
          results: [job, { ...job, id: 4, download_required: [{ key: "reporting.stock" }] }],
        },
      },
      "GET /reporting/jobs/3/download/": {
        status: 200,
        file: { content: "PK", type: "application/vnd.ms-excel", name: "stok.xlsx" },
      },
    });
    await render(wrap(<JobsScreen {...noop} />));
    await fireEvent.press(await screen.findByTestId("rp-job-download-3"));
    expect(await screen.findByText(/stok.xlsx hazır/)).toBeTruthy();
    expect(screen.queryByTestId("rp-job-download-4")).toBeNull();
    expect(screen.getAllByText(/1.200 satır/)).toHaveLength(2);
  });
});
