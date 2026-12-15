import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { Incident, MaterialHazard, WasteContractor } from "../api/hse";
import type { CurrentUser } from "../api/types";
import { hseTiles } from "../components/WarehouseTiles";
import {
  HazardsScreen,
  HseSettingsScreen,
  HseSummaryScreen,
  SdsScreen,
  StatementsScreen,
  StorageScreen,
  WasteScreen,
} from "../screens/hse/HseScreens";
import {
  IncidentScreen,
  IncidentsScreen,
  ReportIncidentScreen,
} from "../screens/hse/IncidentScreens";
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
const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const incident = (over: Partial<Incident> = {}): Incident => ({
  id: 11,
  number: "ISG-2026-00011",
  status: "OPEN",
  status_display: "Açık",
  incident_type: "NEAR_MISS",
  incident_type_display: "Ramak kala",
  occurred_at: "2026-12-14T07:30:00Z",
  place: "Dolum hattı 2 önü",
  location_code: null,
  equipment_code: null,
  description: "Kaygan zemin",
  injury: false,
  injured_person: "",
  severity: "LOW",
  severity_display: "Düşük",
  root_cause: "",
  corrective_action: "",
  action_owner: "",
  action_due: null,
  closed_note: "",
  cancel_reason: "",
  created_at: "2026-12-14T07:40:00Z",
  created_by_name: "Ayşe",
  allowed_transitions: ["INVESTIGATING", "CANCELLED"],
  ...over,
});

describe("İSG kutucukları", () => {
  it("bildiren yalnız olay ve bildirim kutucuğunu görür", () => {
    expect(hseTiles(user({ "hse.incident_report": "vc" })).map((tile) => tile.page)).toEqual([
      "hsIncidents",
      "hsReport",
    ]);
    expect(
      hseTiles(user({ "hse.hazards": "v", "hse.settings": "v" })).map((tile) => tile.page),
    ).toEqual(["hsHazards", "hsStatements", "hsSettings"]);
  });
});

describe("Olaylar", () => {
  it("listeler; süzgeç, tür ve arama istekte gider; bildiren için not", async () => {
    const { calls } = mockServer({
      "GET /hse/incidents/": { status: 200, body: page([incident()]) },
    });
    const onOpen = jest.fn();
    await render(
      wrap(
        <IncidentsScreen
          user={user({ "hse.incident_report": "vc" })}
          onOpen={onOpen}
          onReport={jest.fn()}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("Dolum hattı 2 önü")).toBeTruthy();
    expect(screen.getByText("Yalnızca bildirdiğiniz olaylar listelenir.")).toBeTruthy();
    expect(calls[0].url).toContain("status=OPEN&status=INVESTIGATING");
    await fireEvent.press(screen.getByTestId("hsi-type-FIRE"));
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("incident_type=FIRE"));
    await fireEvent.press(screen.getByTestId("hsi-all"));
    await waitFor(() => expect(calls[calls.length - 1].url).not.toContain("status="));
    await fireEvent.changeText(screen.getByTestId("hsi-search"), "zemin");
    await waitFor(() => expect(calls[calls.length - 1].url).toContain("search=zemin"));
    await fireEvent.press(screen.getByTestId("hsi-11"));
    expect(onOpen).toHaveBeenCalledWith(11);
  });

  it("olay bildirir: yer ve anlatım zorunlu, yaralanan gider", async () => {
    const { calls } = mockServer({
      "POST /hse/incidents/": { status: 201, body: incident() },
    });
    const onSaved = jest.fn();
    await render(wrap(<ReportIncidentScreen onSaved={onSaved} {...noop} />));
    await fireEvent.press(screen.getByTestId("hsr-send"));
    expect(screen.getByText("Yer ve anlatım gerekli.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("hsr-type-WORK_ACCIDENT"));
    await fireEvent.changeText(screen.getByTestId("hsr-at"), "14.12.2026 10:30");
    await fireEvent.changeText(screen.getByTestId("hsr-place"), "Depo");
    await fireEvent.changeText(screen.getByTestId("hsr-description"), "Elini kesti");
    await fireEvent(screen.getByTestId("hsr-injury"), "valueChange", true);
    await fireEvent.changeText(screen.getByTestId("hsr-injured"), "Mehmet");
    await fireEvent.press(screen.getByTestId("hsr-sev-HIGH"));
    await fireEvent.press(screen.getByTestId("hsr-send"));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const body = calls[0].body as Record<string, unknown>;
    expect(body).toMatchObject({
      incident_type: "WORK_ACCIDENT",
      place: "Depo",
      location: null,
      equipment: null,
      description: "Elini kesti",
      injury: true,
      injured_person: "Mehmet",
      severity: "HIGH",
    });
    expect(String(body.occurred_at)).toMatch(/^2026-12-14T/);
  });

  it("yönetici incelemeye alır; kapatma ve iptal geçişe göre", async () => {
    const { calls } = mockServer({
      "GET /hse/incidents/11/": [
        { status: 200, body: incident() },
        {
          status: 200,
          body: incident({
            status: "INVESTIGATING",
            status_display: "İnceleniyor",
            root_cause: "Yağ",
            allowed_transitions: ["CLOSED", "CANCELLED"],
          }),
        },
      ],
      "POST /hse/incidents/11/investigate/": { status: 200, body: incident() },
      "POST /hse/incidents/11/close/": { status: 200, body: incident() },
    });
    await render(wrap(<IncidentScreen id={11} user={user({ "hse.incidents": "vc" })} {...noop} />));
    expect(screen.queryByTestId("hsd-close")).toBeNull();
    await fireEvent.changeText(await screen.findByTestId("hsd-root"), "Yağ");
    await fireEvent.changeText(screen.getByTestId("hsd-due"), "31.12.2026");
    await fireEvent.press(screen.getByTestId("hsd-investigate"));
    expect(await screen.findByText("Olay incelemeye alındı.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/investigate/"))?.body).toEqual({
      severity: "LOW",
      root_cause: "Yağ",
      corrective_action: "",
      action_owner: "",
      action_due: "2026-12-31",
    });
    await fireEvent.press(await screen.findByTestId("hsd-close"));
    await fireEvent.changeText(screen.getByTestId("hsd-corrective"), "Paspas");
    await fireEvent.changeText(screen.getByTestId("hsd-closed-note"), "Tamam");
    await fireEvent.press(screen.getByTestId("hsd-close-confirm"));
    expect(await screen.findByText("Olay kapatıldı.")).toBeTruthy();
    expect(calls.find((call) => call.url.includes("/close/"))?.body).toMatchObject({
      root_cause: "Yağ",
      corrective_action: "Paspas",
      closed_note: "Tamam",
    });
  });

  it("bildiren yalnız görüntüler", async () => {
    mockServer({
      "GET /hse/incidents/11/": { status: 200, body: incident() },
    });
    await render(
      wrap(<IncidentScreen id={11} user={user({ "hse.incident_report": "vc" })} {...noop} />),
    );
    expect(await screen.findByText("İnceleme bilgisi henüz girilmedi.")).toBeTruthy();
    expect(screen.queryByTestId("hsd-investigate")).toBeNull();
    expect(screen.queryByTestId("hsd-root")).toBeNull();
  });
});

describe("GBF, tehlike, ifade", () => {
  it("eksik raporu ve arşivi gösterir, yeni GBF kaydeder", async () => {
    const { calls } = mockServer({
      "GET /hse/sds/": { status: 200, body: page([]) },
      "GET /hse/sds-gaps/": {
        status: 200,
        body: [
          {
            material_id: 20,
            material_code: "HM-LABSA",
            material_name: "LABSA",
            material_type_display: "Hammadde",
            is_hazardous: true,
            status: "MISSING",
            status_display: "GBF yok",
            revision_no: "",
            revision_date: null,
            valid_until: null,
          },
        ],
      },
      "GET /masterdata/materials/": {
        status: 200,
        body: page([{ id: 20, code: "HM-LABSA", name: "LABSA" }]),
      },
      "POST /hse/sds/": { status: 201, body: {} },
    });
    await render(wrap(<SdsScreen user={user({ "hse.sds": "vc" })} {...noop} />));
    expect(await screen.findByText("GBF yok")).toBeTruthy();
    expect(calls[0].url).toContain("current=true");
    await fireEvent.press(screen.getByTestId("sds-new"));
    await fireEvent.press(screen.getByTestId("sds-material"));
    await fireEvent.press(await screen.findByTestId("sds-picker-item-20"));
    await fireEvent.changeText(screen.getByTestId("sds-revision"), "3");
    await fireEvent.changeText(screen.getByTestId("sds-revision-date"), "01.12.2026");
    await fireEvent.press(screen.getByTestId("sds-save"));
    expect(await screen.findByText("GBF kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      material: 20,
      supplier: null,
      revision_no: "3",
      revision_date: "2026-12-01",
      valid_until: null,
      language: "tr",
      note: "",
    });
  });

  it("tehlike bilgisini PUT ile kaydeder", async () => {
    const hazard: MaterialHazard = {
      id: 1,
      material: 20,
      material_code: "HM-LABSA",
      material_name: "LABSA",
      is_hazardous: true,
      pictograms: ["GHS05"],
      pictogram_labels: ["Aşındırıcı"],
      signal_word: "DANGER",
      signal_word_display: "Tehlike",
      statements: [],
      statement_rows: [],
      note: "",
    };
    const { calls } = mockServer({
      "GET /hse/material-hazards/": { status: 200, body: page([hazard]) },
      "GET /hse/materials/20/hazard/": { status: 200, body: hazard },
      "GET /hse/hazard-statements/": {
        status: 200,
        body: page([
          {
            id: 4,
            code: "H314",
            kind: "H",
            kind_display: "H",
            text: "Ciddi yanık",
            is_active: true,
          },
        ]),
      },
      "PUT /hse/materials/20/hazard/": { status: 200, body: hazard },
    });
    await render(wrap(<HazardsScreen user={user({ "hse.hazards": "vc" })} {...noop} />));
    await fireEvent.press(await screen.findByTestId("hz-open-20"));
    await fireEvent.press(await screen.findByTestId("hzf-pic-GHS07"));
    await fireEvent.changeText(screen.getByTestId("hzf-statement-search"), "h31");
    await fireEvent.press(await screen.findByTestId("hzf-st-4"));
    await fireEvent.press(screen.getByTestId("hzf-save"));
    expect(await screen.findByText("Tehlike bilgisi kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
      pictograms: ["GHS05", "GHS07"],
      signal_word: "DANGER",
      statements: [4],
      note: "",
    });
  });

  it("ifade ekler ve pasife alır", async () => {
    const row = {
      id: 4,
      code: "H314",
      kind: "H" as const,
      kind_display: "Tehlike ifadesi",
      text: "Ciddi yanık",
      is_active: true,
    };
    const { calls } = mockServer({
      "GET /hse/hazard-statements/": { status: 200, body: page([row]) },
      "POST /hse/hazard-statements/": { status: 201, body: row },
      "POST /hse/hazard-statements/4/deactivate/": { status: 200, body: row },
    });
    await render(wrap(<StatementsScreen user={user({ "hse.hazards": "vc" })} {...noop} />));
    await fireEvent.press(await screen.findByTestId("hst-toggle-4"));
    expect(await screen.findByText("Güncellendi.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("hst-new"));
    await fireEvent.press(screen.getByTestId("hsts-kind-P"));
    await fireEvent.changeText(screen.getByTestId("hsts-code"), "P280");
    await fireEvent.changeText(screen.getByTestId("hsts-text"), "Eldiven kullanın");
    await fireEvent.press(screen.getByTestId("hsts-save"));
    expect(await screen.findByText("İfade kaydedildi.")).toBeTruthy();
    expect(
      calls.find((call) => call.method === "POST" && call.url.endsWith("/hazard-statements/"))
        ?.body,
    ).toEqual({ code: "P280", kind: "P", text: "Eldiven kullanın" });
  });
});

describe("Depolama, atık, özet, ayar", () => {
  it("doluluk aşımını gösterir, görüntüleyende limit düzenleme yok", async () => {
    mockServer({
      "GET /hse/storage-utilisation/": {
        status: 200,
        body: [
          {
            limit_id: 1,
            location_code: "DEPO",
            location_name: "Depo",
            hazard_class_display: "Yanıcı",
            limit_kg: "1000.0000",
            quantity_kg: "1200.0000",
            pct: "120.00",
            exceeded: true,
          },
        ],
      },
      "GET /hse/storage-limits/": {
        status: 200,
        body: page([
          {
            id: 1,
            location: 3,
            location_code: "DEPO",
            location_name: "Depo",
            hazard_class: "GHS02",
            hazard_class_display: "Yanıcı",
            max_kg: "1000.0000",
            note: "",
            is_active: true,
          },
        ]),
      },
    });
    await render(wrap(<StorageScreen user={user({ "hse.storage": "v" })} {...noop} />));
    expect(await screen.findByText("Limit aşıldı")).toBeTruthy();
    expect(screen.getByText("1.200 / 1.000 kg · %120")).toBeTruthy();
    expect(await screen.findByTestId("stl-1")).toBeTruthy();
    expect(screen.queryByTestId("stl-edit-1")).toBeNull();
    expect(screen.queryByTestId("stl-new")).toBeNull();
  });

  it("atık teslimi kaydeder ve iptal eder", async () => {
    const contractor: WasteContractor = {
      id: 2,
      name: "Lisanslı Geri Dönüşüm",
      license_no: "L-55",
      license_valid_until: "2027-06-30",
      license_expired: false,
      phone: "",
      note: "",
      is_active: true,
    };
    const record = {
      id: 9,
      number: "AT-2026-00009",
      status: "RECORDED" as const,
      status_display: "Kaydedildi",
      waste_code: "15 01 10*",
      description: "Kirli ambalaj",
      is_hazardous: true,
      quantity_kg: "120.0000",
      contractor: 2,
      contractor_name: contractor.name,
      contractor_license_no: "L-55",
      delivered_on: "2026-12-14",
      document_no: "",
      note: "",
      cancel_reason: "",
      created_by_name: "Ali",
    };
    const { calls } = mockServer({
      "GET /hse/waste-records/": { status: 200, body: page([record]) },
      "GET /hse/waste-contractors/": { status: 200, body: page([contractor]) },
      "POST /hse/waste-records/": { status: 201, body: record },
      "POST /hse/waste-records/9/cancel/": { status: 200, body: record },
    });
    await render(wrap(<WasteScreen user={user({ "hse.waste": "vc" })} {...noop} />));
    await fireEvent.press(await screen.findByTestId("wst-new"));
    await fireEvent.changeText(screen.getByTestId("wst-code"), "15 01 10*");
    await fireEvent.changeText(screen.getByTestId("wst-description"), "Kirli ambalaj");
    await fireEvent.press(screen.getByTestId("wst-is-hazardous"));
    await fireEvent.changeText(screen.getByTestId("wst-kg"), "120,5");
    await fireEvent.press(await screen.findByTestId("wst-contractor-2"));
    await fireEvent.changeText(screen.getByTestId("wst-date"), "14.12.2026");
    await fireEvent.press(screen.getByTestId("wst-save"));
    expect(await screen.findByText("Atık kaydedildi: AT-2026-00009")).toBeTruthy();
    expect(
      calls.find((call) => call.method === "POST" && call.url.endsWith("/waste-records/"))?.body,
    ).toEqual({
      waste_code: "15 01 10*",
      description: "Kirli ambalaj",
      is_hazardous: true,
      quantity_kg: "120.5",
      contractor: 2,
      delivered_on: "2026-12-14",
      document_no: "",
      note: "",
    });
    await fireEvent.press(screen.getByTestId("wst-cancel-9"));
    await fireEvent.changeText(screen.getByTestId("wst-reason"), "Yanlış giriş");
    await fireEvent.press(screen.getByTestId("wst-cancel-confirm"));
    expect(await screen.findByText("Atık kaydı iptal edildi.")).toBeTruthy();
  });

  it("özet tarih aralığıyla istenir", async () => {
    const { calls } = mockServer({
      "GET /hse/summary/": {
        status: 200,
        body: {
          incidents: {
            total: 3,
            injury_count: 1,
            open_count: 2,
            by_type: [{ code: "NEAR_MISS", label: "Ramak kala", count: 2 }],
            by_severity: [{ code: "LOW", label: "Düşük", count: 3 }],
          },
          waste: [],
        },
      },
    });
    await render(wrap(<HseSummaryScreen {...noop} />));
    expect(await screen.findByText("Toplam olay 3 · yaralanmalı 1 · açık 2")).toBeTruthy();
    expect(screen.getByText("Bu aralıkta atık teslimi yok.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("hsum-from"), "01.11.2026");
    await fireEvent.changeText(screen.getByTestId("hsum-to"), "30.11.2026");
    await fireEvent.press(screen.getByTestId("hsum-apply"));
    await waitFor(() =>
      expect(calls[calls.length - 1].url).toContain("date_from=2026-11-01&date_to=2026-11-30"),
    );
  });

  it("ayar pozitif tam sayı ister", async () => {
    const { calls } = mockServer({
      "GET /hse/settings/": { status: 200, body: { sds_max_age_months: 60 } },
      "PATCH /hse/settings/": { status: 200, body: { sds_max_age_months: 36 } },
    });
    await render(wrap(<HseSettingsScreen user={user({ "hse.settings": "vc" })} {...noop} />));
    await fireEvent.changeText(await screen.findByTestId("hset-months"), "0");
    await fireEvent.press(screen.getByTestId("hset-save"));
    expect(screen.getByText("Pozitif tam sayı girin.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("hset-months"), "36");
    await fireEvent.press(screen.getByTestId("hset-save"));
    expect(await screen.findByText("Ayarlar kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      sds_max_age_months: 36,
    });
  });
});
