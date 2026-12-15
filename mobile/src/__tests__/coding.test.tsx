import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { CodeMigrationRun, CodeTypeRow, OutputDocumentRow } from "../api/coding";
import type { CurrentUser } from "../api/types";
import { CodingScreen } from "../screens/system/CodingScreens";
import { todayIso } from "../format";
import { mockServer } from "../test/fetch";

beforeEach(() => setCsrfToken("tok"));
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;

const admin = {
  id: 1,
  username: "admin",
  full_name: "Admin",
  email: "",
  roles: ["admin"],
  is_superuser: false,
  is_admin: true,
  access: {},
} as unknown as CurrentUser;

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const material = (over: Partial<CodeTypeRow> = {}): CodeTypeRow => ({
  key: "material",
  kind: "master",
  label: "Malzeme",
  configurable: true,
  locked: false,
  free: false,
  scanned: false,
  prefix: "MLZ",
  width: 7,
  type_field: "",
  type_prefixes: {},
  year_format: "",
  date_format: "",
  is_active: true,
  revision: 2,
  updated_at: "2026-11-04T09:00:00Z",
  updated_by: "Ayşe",
  format: "MLZ-0000000",
  next: "MLZ-0000013",
  longest: "MLZ-9999999",
  last_number: 12,
  types: [],
  samples: [],
  ...over,
});

const run = (over: Partial<CodeMigrationRun> = {}): CodeMigrationRun => ({
  id: 5,
  key: "material",
  label: "Malzeme",
  kind: "apply",
  mapping: [],
  note: "İlk göç",
  reverts: null,
  reverted: false,
  count: 1,
  created_at: "2026-11-05T09:00:00Z",
  created_by_name: "Ayşe",
  ...over,
});

const props = {
  user: admin,
  onBack: jest.fn(),
  onSessionLost: jest.fn(),
  onOpenStatus: jest.fn(),
};

describe("kodlama sistematiği", () => {
  it("türleri gösterir, önizlemeyle biçimi onaylatıp kaydeder", async () => {
    const { calls } = mockServer({
      "GET /coding/types/": { status: 200, body: page([material()]) },
      "POST /coding/types/material/preview/": [
        { status: 200, body: { valid: true, error: null, example: material() } },
        {
          status: 200,
          body: {
            valid: false,
            error: { code: "invalid_prefix", detail: "Önek harfle başlamalı." },
            example: null,
          },
        },
        {
          status: 200,
          body: {
            valid: true,
            error: null,
            example: material({ prefix: "HM", next: "HM-0000005", last_number: 4 }),
          },
        },
      ],
      "PUT /coding/types/material/": { status: 200, body: material({ prefix: "HM" }) },
    });
    await render(wrap(<CodingScreen {...props} />));
    expect(await screen.findByText("Malzeme")).toBeTruthy();
    expect(screen.getByText("MLZ-0000013")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cd-edit-material"));
    await fireEvent.changeText(screen.getByTestId("cd-prefix"), "1x");
    expect(await screen.findByText("Önek harfle başlamalı.")).toBeTruthy();
    expect(screen.getByTestId("cd-scheme-save")).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId("cd-prefix"), "hm");
    expect(await screen.findByText("HM-0000005")).toBeTruthy();
    expect(screen.getByTestId("cd-counter").props.value).toBe("5");
    expect(screen.getByTestId("cd-scheme-save")).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId("cd-note"), "Yeni önek");
    await fireEvent.press(screen.getByTestId("cd-scheme-save"));
    expect(
      screen.getByText(
        "Bu biçim yalnızca bundan sonra verilecek kod ve numaralarda kullanılır; verilmiş olanlar değişmez. Kaydedilsin mi?",
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cd-scheme-confirm"));
    expect(await screen.findByText("Malzeme biçimi kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
      prefix: "HM",
      width: 7,
      note: "Yeni önek",
      is_active: true,
      counters: { HM: 5 },
    });
    const previews = calls.filter((call) => call.url.endsWith("/preview/"));
    expect(previews.at(-1)?.body).toEqual({ prefix: "HM", width: 7 });
  });

  it("GS1 önekini doğrular ve onayla kaydeder", async () => {
    const settings = {
      company_prefix: "8691234",
      extension_digit: 0,
      next_sscc_serial: 41,
      next_item_reference: 100,
      sscc_enabled: true,
      gtin_suggestion_enabled: true,
      item_reference_digits: 5,
      updated_at: null,
      updated_by_name: "",
    };
    const { calls } = mockServer({
      "GET /coding/types/": { status: 200, body: page([material()]) },
      "GET /masterdata/gs1-settings/": { status: 200, body: settings },
      "PATCH /masterdata/gs1-settings/": {
        status: 200,
        body: { ...settings, company_prefix: "86912345", next_item_reference: null },
      },
    });
    await render(wrap(<CodingScreen {...props} />));
    await fireEvent.press(screen.getByTestId("cd-section-gs1"));
    expect(await screen.findByText("8691234")).toBeTruthy();
    expect(screen.getByText("100 (5 hane)")).toBeTruthy();
    expect(screen.getByText("SSCC açık")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cd-gs1-edit"));
    await fireEvent.changeText(screen.getByTestId("cd-gs1-prefix"), "123");
    expect(screen.getByText("Firma öneki 6-12 rakam olmalıdır.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("cd-gs1-prefix"), "86912345");
    expect(screen.getByTestId("cd-gs1-reference").props.value).toBe("");
    await fireEvent.changeText(screen.getByTestId("cd-gs1-note"), "Yeni üyelik");
    await fireEvent.press(screen.getByTestId("cd-gs1-save"));
    expect(screen.getByText(/Firma öneki değişiyor\./)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cd-gs1-confirm"));
    expect(await screen.findByText("GS1 ayarları kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      company_prefix: "86912345",
      next_item_reference: null,
      note: "Yeni üyelik",
    });
  });

  it("çıktının doküman nosunu kaydeder ve ilk revizyonu ekler", async () => {
    const output: OutputDocumentRow = {
      key: "coa",
      label: "Analiz sertifikası",
      group: "Kalite",
      formats: ["PDF"],
      legal: false,
      suggested_code: "FR-KK-01",
      doc_code: "",
      first_issue_date: null,
      doc_locked: false,
      is_active: false,
      revision_no: null,
      revision_date: null,
      template_version: 1,
      template_changed: false,
      revisions: [],
    };
    const savedDoc = { ...output, doc_code: "FR-KK-07", first_issue_date: "2025-01-02" };
    const withRevision: OutputDocumentRow = {
      ...savedDoc,
      doc_locked: true,
      revision_no: 3,
      revision_date: todayIso(),
      revisions: [
        {
          id: 9,
          revision_no: 3,
          revision_date: todayIso(),
          doc_code: "FR-KK-07",
          first_issue_date: "2025-01-02",
          change_note: "Bant eklendi",
          approved_by_name: "Kalite Md.",
          approved_on: todayIso(),
          template_version: 1,
          created_at: `${todayIso()}T09:00:00Z`,
          created_by_name: "Admin",
        },
      ],
    };
    const { calls } = mockServer({
      "GET /coding/types/": { status: 200, body: page([material()]) },
      "GET /coding/outputs/": { status: 200, body: page([output]) },
      "PATCH /coding/outputs/coa/": { status: 200, body: savedDoc },
      "POST /coding/outputs/coa/revisions/": { status: 201, body: withRevision },
    });
    await render(wrap(<CodingScreen {...props} />));
    await fireEvent.press(screen.getByTestId("cd-section-outputs"));
    expect(await screen.findByText("Öneri: FR-KK-01")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cd-output-edit-coa"));
    expect(screen.getByTestId("cd-print-band")).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId("cd-doc-code"), "fr-kk-07");
    await fireEvent.changeText(screen.getByTestId("cd-first-issue"), "02.01.1999");
    expect(screen.getAllByText("Tarih 01.01.2000'den önce olamaz.").length).toBeGreaterThan(0);
    await fireEvent.changeText(screen.getByTestId("cd-first-issue"), "02.01.2025");
    await fireEvent.changeText(screen.getByTestId("cd-output-note"), "Doküman listesi");
    await fireEvent.press(screen.getByTestId("cd-output-save"));
    expect(await screen.findByText("Analiz sertifikası kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      note: "Doküman listesi",
      doc_code: "FR-KK-07",
      first_issue_date: "2025-01-02",
    });

    expect(screen.getByText("İlk revizyon")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("cd-rev-number"), "3");
    await fireEvent.changeText(screen.getByTestId("cd-rev-approver"), "Kalite Md.");
    await fireEvent.changeText(screen.getByTestId("cd-rev-change"), "Bant eklendi");
    await fireEvent.press(screen.getByTestId("cd-rev-add"));
    await fireEvent.press(screen.getByTestId("cd-rev-confirm"));
    expect(await screen.findByText("Analiz sertifikası: Rev. 03 eklendi.")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/revisions/"))?.body).toEqual({
      revision_date: todayIso(),
      change_note: "Bant eklendi",
      approved_by_name: "Kalite Md.",
      approved_on: todayIso(),
      revision_no: 3,
      doc_code: "FR-KK-07",
      first_issue_date: "2025-01-02",
    });
  });

  it("kod göçünü uygular ve geri alır", async () => {
    const onOpenStatus = jest.fn();
    const { calls } = mockServer({
      "GET /coding/types/": { status: 200, body: page([material()]) },
      "GET /coding/runs/": [
        { status: 200, body: page([]) },
        { status: 200, body: page([run()]) },
      ],
      "GET /coding/recode/material/": {
        status: 200,
        body: {
          key: "material",
          label: "Malzeme",
          active: true,
          rows: [
            {
              id: 1,
              label: "Sud kostik",
              old: "SK1",
              new: "MLZ-0000013",
              action: "change",
              is_active: true,
              problem: "",
            },
            {
              id: 2,
              label: "Su",
              old: "MLZ-0000001",
              new: "MLZ-0000001",
              action: "keep",
              is_active: true,
              problem: "",
            },
          ],
          change_count: 1,
          keep_count: 1,
          problem_count: 0,
          checksum: "abc123",
        },
      },
      "GET /ops/status/": {
        status: 200,
        body: {
          checks: [],
          disks: [],
          load_15: null,
          cpu_count: null,
          queue_length: null,
          runs: [],
        },
      },
      "POST /coding/recode/material/apply/": { status: 200, body: run() },
      "GET /coding/runs/5/revert-preview/": {
        status: 200,
        body: {
          run: 5,
          key: "material",
          label: "Malzeme",
          rows: [
            {
              id: 1,
              label: "Sud kostik",
              old: "SK1",
              new: "MLZ-0000013",
              current: "MLZ-0000013",
              action: "revert",
            },
          ],
          revert_count: 1,
          already_reverted: false,
        },
      },
      "POST /coding/runs/5/revert/": {
        status: 200,
        body: run({ id: 6, kind: "revert", reverts: 5 }),
      },
    });
    await render(wrap(<CodingScreen {...props} onOpenStatus={onOpenStatus} />));
    await fireEvent.press(screen.getByTestId("cd-section-migration"));
    expect(await screen.findByText("Henüz kod göçü yapılmadı.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cd-recode-type-material"));
    expect(await screen.findByText("1 kod değişecek, 1 kod aynı kalacak.")).toBeTruthy();
    expect(screen.queryByText("Su")).toBeNull();
    await fireEvent(screen.getByTestId("cd-only-changes"), "valueChange", false);
    expect(screen.getByText("Su")).toBeTruthy();
    expect(await screen.findByText(/Henüz yedek kaydı yok\./)).toBeTruthy();
    expect(screen.getByText(/Son 24 saatte başarılı yedek yok\./)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cd-backup-link"));
    expect(onOpenStatus).toHaveBeenCalled();
    expect(screen.getByTestId("cd-recode-apply")).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId("cd-recode-note"), "Yeni biçim");
    await fireEvent.press(screen.getByTestId("cd-recode-apply"));
    await fireEvent.press(screen.getByTestId("cd-recode-confirm"));
    expect(await screen.findByText("1 kod yeni biçime taşındı.")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/apply/"))?.body).toEqual({
      checksum: "abc123",
      note: "Yeni biçim",
    });

    await fireEvent.press(await screen.findByTestId("cd-revert-5"));
    expect(await screen.findByText("Geri döner")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("cd-revert-note"), "Yanlış biçim");
    await fireEvent.press(screen.getByTestId("cd-revert-apply"));
    expect(await screen.findByText("1 kayıt eski koduna döndü.")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/revert/"))?.body).toEqual({
      note: "Yanlış biçim",
    });
  });

  it("biçim değişikliklerini ve göçleri geçmişte gösterir", async () => {
    mockServer({
      "GET /coding/types/": { status: 200, body: page([material()]) },
      "GET /coding/revisions/": {
        status: 200,
        body: page([
          {
            id: 3,
            key: "material",
            label: "Malzeme",
            revision: 2,
            prefix: "MLZ",
            type_prefixes: {},
            width: 7,
            year_format: "",
            date_format: "",
            is_active: true,
            counters: { MLZ: 13 },
            note: "Sayaç düzeltildi",
            changed_at: "2026-11-04T09:00:00Z",
            changed_by_name: "Ayşe",
          },
        ]),
      },
      "GET /coding/runs/": { status: 200, body: page([run({ reverted: true })]) },
    });
    await render(wrap(<CodingScreen {...props} />));
    await fireEvent.press(screen.getByTestId("cd-section-history"));
    expect(await screen.findByText("Malzeme (Rev. 2)")).toBeTruthy();
    expect(
      screen.getByText("Önek: MLZ · Sıra hanesi: 7 · Etkin · MLZ sayacı: sıradaki 13"),
    ).toBeTruthy();
    expect(screen.getByText("Sayaç düzeltildi")).toBeTruthy();
    expect(await screen.findByText("Malzeme (Göç #5)")).toBeTruthy();
    expect(screen.getByText("Geri alındı")).toBeTruthy();
    expect(screen.queryByTestId("cd-revert-5")).toBeNull();
    await waitFor(() => expect(screen.getByText("Göç · 1 kayıt")).toBeTruthy());
  });
});
