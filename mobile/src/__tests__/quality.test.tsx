import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { LotDetail } from "../api/inventory";
import type {
  Sample,
  SampleDetail,
  SampleLine,
  SpecificationDetail,
  SpecLine,
  TestDefinition,
} from "../api/quality";
import type { CurrentUser } from "../api/types";
import { qualityTiles } from "../components/WarehouseTiles";
import { LotQuality } from "../screens/quality/LotQuality";
import { limitText, numericOutOfSpec, parseSigned } from "../screens/quality/limits";
import { SampleScreen } from "../screens/quality/SampleScreen";
import { SamplesScreen } from "../screens/quality/SamplesScreen";
import { SpecScreen } from "../screens/quality/SpecScreen";
import { SpecsScreen } from "../screens/quality/SpecsScreen";
import { TestsScreen } from "../screens/quality/TestsScreen";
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

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const specLine = (over: Partial<SpecLine> = {}): SpecLine => ({
  id: 1,
  specification: 5,
  sequence: 1,
  test: 1,
  test_code: "PH",
  test_name: "pH",
  result_type: "NUMERIC",
  unit: "",
  decimal_places: 2,
  min_value: "6.0000",
  max_value: "8.0000",
  target_value: null,
  text_expected: null,
  is_mandatory: true,
  ...over,
});

const sample = (over: Partial<Sample> = {}): Sample => ({
  id: 8,
  number: "NM-2026-00008",
  status: "PENDING",
  status_display: "Bekliyor",
  lot: 11,
  lot_no: "HM-2026-0042",
  lot_status: "QUARANTINE",
  material: 3,
  material_code: "HM-LAS",
  material_name: "LABSA",
  material_type: "RAW",
  stage: "INCOMING",
  stage_display: "Giriş kontrolü",
  origin_display: "Mal kabul",
  specification: 5,
  specification_label: "HM-LAS · Giriş kontrolü · v2",
  taken_by_name: null,
  taken_at: null,
  note: "",
  decided_at: null,
  created_at: "2026-12-13T08:00:00+03:00",
  waiting_minutes: 135,
  ...over,
});

const detail = (lines: SampleLine[], over: Partial<SampleDetail> = {}): SampleDetail => ({
  ...sample(),
  lines,
  decisions: [],
  missing_tests: [],
  out_of_spec_tests: [],
  default_release_location: 4,
  allowed_transitions: ["IN_TEST", "CANCELLED"],
  cancel_reason: "",
  coa_available: false,
  ...over,
});

const result = (over: object = {}) => ({
  id: 70,
  spec_line: 1,
  test_code: "PH",
  numeric_value: "7.2000",
  text_value: "",
  passed: null,
  is_within_spec: true,
  measured_by_name: "Lab",
  measured_at: "2026-12-13T09:00:00+03:00",
  instrument: "pH metre",
  note: "",
  ...over,
});

describe("Kalite yardımcıları", () => {
  it("sınır metni, eksi sayı ve sınır dışı önizleme", () => {
    expect(limitText(specLine())).toBe("6,00 – 8,00");
    expect(limitText(specLine({ max_value: null, unit: "%" }))).toBe("≥ 6,00 %");
    expect(limitText(specLine({ result_type: "PASS_FAIL" }))).toBe("Uygun");
    expect(parseSigned("-1,5")).toBe("-1.5");
    expect(parseSigned("7.25")).toBe("7.25");
    expect(parseSigned("abc")).toBeNull();
    expect(numericOutOfSpec(specLine(), "8,5")).toBe(true);
    expect(numericOutOfSpec(specLine(), "7")).toBe(false);
    expect(numericOutOfSpec(specLine(), "")).toBeNull();
  });

  it("Kalite kutucuğu numune okuyabilene görünür", () => {
    expect(qualityTiles(user({}))).toEqual([]);
    expect(qualityTiles(user({ "quality.samples": "v" })).map((t) => t.page)).toEqual(["samples"]);
  });
});

describe("Numuneler", () => {
  it("laboratuvar kuyrukta başlar; tüm numunelerde süzgeçler istekte gider", async () => {
    const { calls } = mockServer({
      "GET /quality/samples/queue/": { status: 200, body: page([sample()]) },
      "GET /quality/samples/": { status: 200, body: page([sample()]) },
    });
    const onOpen = jest.fn();
    await render(
      wrap(
        <SamplesScreen
          user={user({ "quality.samples": "vc" })}
          onOpen={onOpen}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("NM-2026-00008")).toBeTruthy();
    expect(screen.getByText("Bekleme: 2 sa 15 dk")).toBeTruthy();
    expect(calls[0].url).toContain("/quality/samples/queue/");

    await fireEvent.press(screen.getByTestId("qc-stage-FINAL"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("stage=FINAL"));

    await fireEvent.press(screen.getByTestId("qc-all"));
    await fireEvent.press(screen.getByTestId("qc-status-DECIDED"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("status=DECIDED"));
    expect(calls[calls.length - 1].url).not.toContain("/queue/");
    await fireEvent.changeText(screen.getByTestId("qc-search"), "LAS");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=LAS"));

    await fireEvent.press(screen.getByTestId("sample-8"));
    expect(onOpen).toHaveBeenCalledWith(8);
  });

  it("yalnız gören kuyruğu görmez, tüm numunelerle başlar", async () => {
    const { calls } = mockServer({
      "GET /quality/samples/": { status: 200, body: page([]) },
    });
    await render(
      wrap(
        <SamplesScreen
          user={user({ "quality.samples": "v" })}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Numune bulunamadı.")).toBeTruthy();
    expect(screen.queryByTestId("qc-queue")).toBeNull();
    expect(calls.every((c) => !c.url.includes("/queue/"))).toBe(true);
  });
});

describe("Numune ayrıntısı", () => {
  function renderSample(access: Record<string, string>) {
    return render(
      wrap(
        <SampleScreen id={8} user={user(access)} onBack={jest.fn()} onSessionLost={jest.fn()} />,
      ),
    );
  }

  it("sonuç girer: sınır dışı önizleme, eksi değer ve kaydedilen sonuç", async () => {
    const saved = detail(
      [
        {
          line: specLine(),
          current: result({ numeric_value: "-1.5000", is_within_spec: false }),
          history: [],
        },
      ],
      { status: "IN_TEST", out_of_spec_tests: ["PH"] },
    );
    const { calls } = mockServer({
      "GET /quality/samples/8/": {
        status: 200,
        body: detail([{ line: specLine(), current: null, history: [] }], {
          missing_tests: ["PH"],
        }),
      },
      "POST /quality/samples/8/results/": { status: 200, body: saved },
    });
    await renderSample({ "quality.samples": "vc" });
    expect(await screen.findByText("Eksik zorunlu test: PH")).toBeTruthy();
    expect(screen.getByText("Zorunlu · Sınır: 6,00 – 8,00")).toBeTruthy();
    // Karar Onaylar ister: yalnız Değiştirir olana düğme yok.
    expect(screen.queryByTestId("qc-decide")).toBeNull();

    await fireEvent.changeText(screen.getByTestId("qc-value-PH"), "abc");
    expect(screen.getByText("Geçerli bir sayı girin.")).toBeTruthy();
    expect(screen.getByTestId("qc-save-PH").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("qc-value-PH"), "-1,5");
    expect(screen.getByText("Spesifikasyon dışı")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("qc-instrument-PH"), "pH metre");
    await fireEvent.press(screen.getByTestId("qc-save-PH"));
    expect(await screen.findByText("PH sonucu kaydedildi.")).toBeTruthy();
    expect(screen.getByTestId("qc-result-PH").props.children).toBe("-1,50");
    expect(screen.getByText("Spesifikasyon dışı: PH")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      spec_line: 1,
      numeric_value: "-1.5",
      text_value: "",
      passed: null,
      instrument: "pH metre",
      note: "",
    });
  });

  it("düzeltme gerekçe ister; geçmiş açılır", async () => {
    const line = {
      line: specLine(),
      current: result(),
      history: [result({ id: 60, numeric_value: "9.1000", is_within_spec: false })],
    };
    const { calls } = mockServer({
      "GET /quality/samples/8/": {
        status: 200,
        body: detail([line], { status: "IN_TEST" }),
      },
      "POST /quality/samples/8/results/": {
        status: 200,
        body: detail([{ ...line, current: result({ id: 71, numeric_value: "7.4000" }) }]),
      },
    });
    await renderSample({ "quality.samples": "vc" });
    expect(await screen.findByText("7,20")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("qc-history-PH"));
    expect(screen.getByText(/^9,10 · Lab/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("qc-correct-PH"));
    await fireEvent.changeText(screen.getByTestId("qc-value-PH"), "7,4");
    expect(screen.getByTestId("qc-save-PH").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("qc-note-PH"), "Kalibrasyon");
    await fireEvent.press(screen.getByTestId("qc-save-PH"));
    expect(await screen.findByText("7,40")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
      numeric_value: "7.4",
      note: "Kalibrasyon",
    });
  });

  it("spesifikasyon dışıyla şartlı kabul kararı verir; serbest bırak seçilemez", async () => {
    const lines = [{ line: specLine(), current: result({ is_within_spec: false }), history: [] }];
    const { calls } = mockServer({
      "GET /quality/samples/8/": {
        status: 200,
        body: detail(lines, { status: "IN_TEST", out_of_spec_tests: ["PH"] }),
      },
      "GET /masterdata/locations/": {
        status: 200,
        body: page([
          {
            id: 9,
            code: "DEPO-B",
            name: "Depo B",
            warehouse_code: "D1",
            location_type: "STORAGE",
          },
        ]),
      },
      "POST /quality/samples/8/decide/": {
        status: 200,
        body: detail(lines, {
          status: "AWAITING_APPROVAL",
          allowed_transitions: [],
          decisions: [
            {
              id: 4,
              sample: 8,
              sample_number: "NM-2026-00008",
              lot_no: "HM-2026-0042",
              material_code: "HM-LAS",
              material_name: "LABSA",
              decision: "CONDITIONAL_RELEASE",
              decision_display: "Şartlı kabul",
              reason: "pH sınırda",
              decided_by_name: "Lab",
              decided_at: "2026-12-13T10:00:00+03:00",
              release_location: 9,
              release_location_code: "DEPO-B",
              approval_status: "PENDING",
              approval_status_display: "Onay bekliyor",
              approved_by_name: null,
              approved_at: null,
              approval_note: "",
            },
          ],
        }),
      },
    });
    await renderSample({ "quality.samples": "vca" });
    await fireEvent.press(await screen.findByTestId("qc-decide"));
    expect(screen.getByTestId("qc-decision-CONDITIONAL_RELEASE").props.accessibilityState).toEqual({
      selected: true,
    });
    // Hammaddede yeniden işleme yok; serbest bırak spesifikasyon dışıyken seçilmez.
    expect(screen.queryByTestId("qc-decision-REWORK")).toBeNull();
    await fireEvent.press(screen.getByTestId("qc-decision-RELEASE"));
    expect(screen.getByTestId("qc-decision-RELEASE").props.accessibilityState).toEqual({
      selected: false,
    });
    expect(screen.getByTestId("qc-decide-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId("qc-location"));
    await fireEvent.press(await screen.findByTestId("qc-location-picker-item-9"));
    await fireEvent.changeText(screen.getByTestId("qc-reason"), "pH sınırda");
    await fireEvent.press(screen.getByTestId("qc-decide-confirm"));
    expect(await screen.findByText("Karar kaydedildi.")).toBeTruthy();
    expect(screen.getByText("Şartlı kabul yönetim onayında.")).toBeTruthy();
    expect(screen.queryByTestId("qc-decide")).toBeNull();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      decision: "CONDITIONAL_RELEASE",
      reason: "pH sınırda",
      release_location: 9,
    });
    expect(calls.find((c) => c.url.includes("/locations/"))?.url).toContain(
      "location_type__in=STORAGE%2CPRODUCTION%2CSHIPPING%2CTANK",
    );
  });

  it("zorunlu test eksikken karar verilemez", async () => {
    mockServer({
      "GET /quality/samples/8/": {
        status: 200,
        body: detail([{ line: specLine(), current: null, history: [] }], {
          missing_tests: ["PH"],
        }),
      },
    });
    await renderSample({ "quality.samples": "vca" });
    await fireEvent.press(await screen.findByTestId("qc-decide"));
    expect(
      screen.getByText("Zorunlu testlerin sonucu girilmeden karar verilemez. Eksik: PH"),
    ).toBeTruthy();
    expect(screen.getByTestId("qc-decide-confirm").props.accessibilityState.disabled).toBe(true);
  });

  it("spesifikasyonsuz numuneye onaylı sürümü atar", async () => {
    const { calls } = mockServer({
      "GET /quality/samples/8/": {
        status: 200,
        body: detail([], { specification: null, specification_label: null }),
      },
      "GET /quality/specifications/": { status: 200, body: page([{ id: 5, version_no: 2 }]) },
      "POST /quality/samples/8/assign-specification/": {
        status: 200,
        body: detail([{ line: specLine(), current: null, history: [] }]),
      },
    });
    await renderSample({ "quality.samples": "vc" });
    await fireEvent.press(await screen.findByTestId("qc-assign-spec"));
    expect(await screen.findByTestId("qc-line-PH")).toBeTruthy();
    expect(calls.find((c) => c.url.includes("/specifications/"))?.url).toContain(
      "material=3&sample_stage=INCOMING&status=APPROVED",
    );
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ specification: 5 });
  });

  it("numuneyi gerekçeyle iptal eder", async () => {
    const { calls } = mockServer({
      "GET /quality/samples/8/": { status: 200, body: detail([]) },
      "POST /quality/samples/8/cancel/": {
        status: 200,
        body: detail([], {
          status: "CANCELLED",
          cancel_reason: "Yanlış lot",
          allowed_transitions: [],
        }),
      },
    });
    await renderSample({ "quality.samples": "vc" });
    await fireEvent.press(await screen.findByTestId("qc-cancel"));
    await fireEvent.changeText(screen.getByTestId("qc-cancel-reason"), "Yanlış lot");
    await fireEvent.press(screen.getByTestId("qc-cancel-confirm"));
    expect(await screen.findByText("Numune iptal edildi.")).toBeTruthy();
    expect(screen.getByText("İptal nedeni: Yanlış lot")).toBeTruthy();
    expect(screen.queryByTestId("qc-cancel")).toBeNull();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ reason: "Yanlış lot" });
  });
});

describe("Lot kartının kalite bölümü", () => {
  const lot: LotDetail = {
    id: 11,
    lot_no: "HM-2026-0042",
    material: 3,
    material_code: "HM-LAS",
    material_name: "LABSA",
    material_type: "RAW",
    unit: "KG",
    status: "QUARANTINE",
    status_display: "Karantina",
    expiry_date: null,
    is_expired: false,
    supplier_name: null,
    supplier_lot_no: "",
    manufactured_at: null,
    source_display: "Satın alma",
    total_quantity: null,
    balances: [],
  };

  it("numune yoksa açar ve numuneye gider", async () => {
    const { calls } = mockServer({
      "GET /quality/samples/": { status: 200, body: page([]) },
      "POST /quality/samples/": { status: 201, body: detail([], { id: 12 }) },
    });
    const onOpenSample = jest.fn();
    await render(
      wrap(
        <LotQuality
          lot={lot}
          user={user({ "quality.samples": "vc" })}
          onOpenSample={onOpenSample}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Bu lot için numune yok.")).toBeTruthy();
    expect(calls[0].url).toContain("lot=11");
    await fireEvent.press(screen.getByTestId("lot-open-sample"));
    expect(screen.getByTestId("open-stage-INCOMING").props.accessibilityState).toEqual({
      selected: true,
    });
    await fireEvent.changeText(screen.getByTestId("open-note"), "Renk farklı");
    await fireEvent.press(screen.getByTestId("open-confirm"));
    await waitFor(() => expect(onOpenSample).toHaveBeenCalledWith(12));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      lot: 11,
      stage: "INCOMING",
      note: "Renk farklı",
    });
  });

  it("açık numune varken yeni numune açılmaz; yalnız lotu gören numuneyi açamaz", async () => {
    mockServer({ "GET /quality/samples/": { status: 200, body: page([sample()]) } });
    const onOpenSample = jest.fn();
    await render(
      wrap(
        <LotQuality
          lot={lot}
          user={user({ "inventory.lots": "v" })}
          onOpenSample={onOpenSample}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("NM-2026-00008")).toBeTruthy();
    expect(screen.queryByTestId("lot-open-sample")).toBeNull();
    await fireEvent.press(screen.getByTestId("lot-sample-8"));
    expect(onOpenSample).not.toHaveBeenCalled();
  });
});

const spec = (over: Partial<SpecificationDetail> = {}): SpecificationDetail => ({
  id: 5,
  material: 3,
  material_code: "HM-LAS",
  material_name: "LABSA",
  sample_stage: "INCOMING",
  sample_stage_display: "Giriş kontrolü",
  version_no: 2,
  status: "DRAFT",
  status_display: "Taslak",
  change_note: "",
  copied_from_no: 1,
  approved_by_name: null,
  approved_at: null,
  created_at: "2026-12-13T08:00:00+03:00",
  line_count: 1,
  lines: [specLine()],
  is_editable: true,
  ...over,
});

const testDef = (over: Partial<TestDefinition> = {}): TestDefinition => ({
  id: 2,
  code: "VISK",
  name: "Viskozite",
  result_type: "NUMERIC",
  result_type_display: "Sayısal",
  unit: "cP",
  method: "",
  decimal_places: 0,
  is_active: true,
  ...over,
});

describe("Spesifikasyonlar", () => {
  it("onaylılarla başlar, süzer; yeni spesifikasyon açıp ona gider", async () => {
    const { calls } = mockServer({
      "GET /quality/specifications/": { status: 200, body: page([spec({ status: "APPROVED" })]) },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([{ id: 3, code: "HM-LAS", name: "LABSA" }]),
      },
      "POST /quality/specifications/": { status: 201, body: spec({ id: 9 }) },
    });
    const onOpen = jest.fn();
    await render(
      wrap(
        <SpecsScreen
          user={user({ "quality.specs": "vc" })}
          onOpen={onOpen}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Giriş kontrolü · v2 · 1 test")).toBeTruthy();
    expect(calls[0].url).toContain("status=APPROVED");
    await fireEvent.press(screen.getByTestId("spec-stage-FINAL"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("sample_stage=FINAL"));

    await fireEvent.press(screen.getByTestId("spec-new"));
    expect(screen.getByTestId("spec-new-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId("spec-material"));
    await fireEvent.press(await screen.findByTestId("spec-material-picker-item-3"));
    await fireEvent.press(screen.getByTestId("spec-new-stage-FINAL"));
    await fireEvent.press(screen.getByTestId("spec-new-confirm"));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(9));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      material: 3,
      sample_stage: "FINAL",
      change_note: "",
    });
  });

  it("yalnız gören yeni spesifikasyon açamaz", async () => {
    mockServer({ "GET /quality/specifications/": { status: 200, body: page([]) } });
    await render(
      wrap(
        <SpecsScreen
          user={user({ "quality.specs": "v" })}
          onOpen={jest.fn()}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("Spesifikasyon bulunamadı.")).toBeTruthy();
    expect(screen.queryByTestId("spec-new")).toBeNull();
  });

  function renderSpec(access: Record<string, string>, onOpen = jest.fn()) {
    return render(
      wrap(
        <SpecScreen
          id={5}
          user={user(access)}
          onOpen={onOpen}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
  }

  it("taslağa test ekler, sınırı düzenler ve satırı kaldırır", async () => {
    const { calls } = mockServer({
      "GET /quality/specifications/5/": { status: 200, body: spec() },
      "GET /quality/tests/": { status: 200, body: page([testDef()]) },
      "POST /quality/specifications/5/lines/": { status: 201, body: specLine({ id: 2 }) },
      "PATCH /quality/specification-lines/1/": { status: 200, body: specLine() },
      "DELETE /quality/specification-lines/1/": { status: 204, body: null },
    });
    await renderSpec({ "quality.specs": "vc" });
    expect(await screen.findByText("Zorunlu · Sınır: 6,00 – 8,00")).toBeTruthy();
    // Onay Onaylar ister.
    expect(screen.queryByTestId("spec-approve")).toBeNull();

    await fireEvent.press(screen.getByTestId("spec-add-line"));
    expect(screen.getByTestId("spec-line-save").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId("spec-line-test"));
    await fireEvent.press(await screen.findByTestId("spec-test-picker-item-2"));
    await fireEvent.changeText(screen.getByTestId("spec-line-min"), "1.500,5");
    await fireEvent.changeText(screen.getByTestId("spec-line-max"), "x");
    expect(screen.getByText("Geçerli bir sayı girin.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("spec-line-max"), "3000");
    await fireEvent.press(screen.getByTestId("spec-line-optional"));
    await fireEvent.press(screen.getByTestId("spec-line-save"));
    expect(await screen.findByText("Satır kaydedildi.")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("spec-edit-1"));
    expect(screen.getByTestId("spec-line-min").props.value).toBe("6");
    await fireEvent.changeText(screen.getByTestId("spec-line-min"), "6,5");
    await fireEvent.press(screen.getByTestId("spec-line-save"));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));

    await fireEvent.press(await screen.findByTestId("spec-remove-1"));
    await fireEvent.press(screen.getByTestId("spec-remove-confirm"));
    expect(await screen.findByText("Satır kaldırıldı.")).toBeTruthy();

    const writes = calls.filter((c) => c.method !== "GET");
    expect(writes.map((c) => c.method)).toEqual(["POST", "PATCH", "DELETE"]);
    expect(writes[0].body).toEqual({
      test: 2,
      min_value: "1500.5",
      max_value: "3000",
      target_value: null,
      text_expected: "",
      is_mandatory: false,
    });
    expect(writes[1].body).toMatchObject({ test: 1, min_value: "6.5", max_value: "8" });
    expect(calls.find((c) => c.url.includes("/quality/tests/"))?.url).toContain("is_active=true");
  });

  it("onaylayan taslağı onaylar; onaylıdan yeni sürüm açılır", async () => {
    const { calls } = mockServer({
      "GET /quality/specifications/5/": { status: 200, body: spec() },
      "POST /quality/specifications/5/approve/": {
        status: 200,
        body: spec({
          status: "APPROVED",
          status_display: "Onaylı",
          is_editable: false,
          approved_by_name: "Lab Şefi",
          approved_at: "2026-12-13T11:00:00+03:00",
        }),
      },
      "POST /quality/specifications/5/copy/": { status: 201, body: spec({ id: 6, version_no: 3 }) },
    });
    const onOpen = jest.fn();
    await renderSpec({ "quality.specs": "vca" }, onOpen);
    await fireEvent.press(await screen.findByTestId("spec-approve"));
    await fireEvent.press(screen.getByTestId("spec-approve-confirm"));
    expect(await screen.findByText("Spesifikasyon onaylandı.")).toBeTruthy();
    expect(
      screen.getByText("Onaylı ve eski sürümler değiştirilemez; değişiklik için yeni sürüm açın."),
    ).toBeTruthy();
    expect(screen.queryByTestId("spec-add-line")).toBeNull();
    expect(screen.queryByTestId("spec-approve")).toBeNull();
    await fireEvent.press(screen.getByTestId("spec-copy"));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(6));
    expect(calls.filter((c) => c.method === "POST").map((c) => c.url)).toEqual([
      expect.stringMatching(/approve\/$/),
      expect.stringMatching(/copy\/$/),
    ]);
  });
});

describe("Test tanımları", () => {
  function renderTests(access: Record<string, string>, admin = false) {
    return render(
      wrap(
        <TestsScreen
          user={{ ...user(access), is_admin: admin }}
          onBack={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
  }

  it("kod biçimi açıkken yeni testin kodunu sistem verir, kod gönderilmez", async () => {
    const { calls } = mockServer({
      "GET /quality/tests/": { status: 200, body: page([testDef()]) },
      "GET /coding/suggest/quality.testdefinition/": {
        status: 200,
        body: { key: "quality.testdefinition", active: true, code: "TST-0007", format: "" },
      },
      "POST /quality/tests/": { status: 201, body: testDef({ id: 7, code: "TST-0007" }) },
    });
    await renderTests({ "quality.specs": "vc" });
    expect(await screen.findByText("VISK - Viskozite")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("test-new"));
    expect(await screen.findByText("Kodu sistem verir: TST-0007")).toBeTruthy();
    expect(screen.getByTestId("test-code").props.editable).toBe(false);
    await fireEvent.changeText(screen.getByTestId("test-name"), "Yoğunluk");
    await fireEvent.changeText(screen.getByTestId("test-unit"), "g/ml");
    await fireEvent.changeText(screen.getByTestId("test-places"), "3");
    await fireEvent.press(screen.getByTestId("test-save"));
    expect(await screen.findByText("Kaydedildi. Kod: TST-0007")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      name: "Yoğunluk",
      result_type: "NUMERIC",
      unit: "g/ml",
      method: "",
      decimal_places: 3,
    });
  });

  it("düzenlemede kod admin dışına kilitli; pasife alma onay ister", async () => {
    const { calls } = mockServer({
      "GET /quality/tests/": { status: 200, body: page([testDef()]) },
      "PATCH /quality/tests/2/": { status: 200, body: testDef({ name: "Viskozite (25 °C)" }) },
      "POST /quality/tests/2/deactivate/": { status: 200, body: testDef({ is_active: false }) },
    });
    await renderTests({ "quality.specs": "vc" });
    await fireEvent.press(await screen.findByTestId("test-2"));
    expect(screen.getByTestId("test-code").props.editable).toBe(false);
    expect(screen.getByText("Kodu yalnız admin değiştirir.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("test-name"), "Viskozite (25 °C)");
    await fireEvent.press(screen.getByTestId("test-save"));
    expect(await screen.findByText("Kaydedildi.")).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).not.toHaveProperty("code");

    await fireEvent.press(screen.getByTestId("test-2"));
    await fireEvent.press(screen.getByTestId("test-toggle"));
    expect(
      screen.getByText("VISK - Viskozite pasife alınsın mı? Yeni spesifikasyonlarda seçilmez."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("test-deactivate-confirm"));
    expect(await screen.findByText("Pasife alındı.")).toBeTruthy();
  });

  it("yalnız gören test ekleyemez ve alanları değiştiremez", async () => {
    const { calls } = mockServer({
      "GET /quality/tests/": { status: 200, body: page([testDef()]) },
    });
    await renderTests({ "quality.specs": "v" });
    expect(screen.queryByTestId("test-new")).toBeNull();
    await fireEvent.press(await screen.findByTestId("test-2"));
    expect(screen.getByTestId("test-name").props.editable).toBe(false);
    expect(screen.queryByTestId("test-save")).toBeNull();
    await fireEvent.press(screen.getByTestId("test-passive"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("is_active=false"));
    expect(calls.some((c) => c.url.includes("/coding/"))).toBe(false);
  });
});
