import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { LotDetail } from "../api/inventory";
import type { Sample, SampleDetail, SampleLine, SpecLine } from "../api/quality";
import type { CurrentUser } from "../api/types";
import { qualityTiles } from "../components/WarehouseTiles";
import { LotQuality } from "../screens/quality/LotQuality";
import { limitText, numericOutOfSpec, parseSigned } from "../screens/quality/limits";
import { SampleScreen } from "../screens/quality/SampleScreen";
import { SamplesScreen } from "../screens/quality/SamplesScreen";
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
