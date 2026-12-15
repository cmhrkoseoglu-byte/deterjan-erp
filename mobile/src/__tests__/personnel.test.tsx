import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { AttendanceGrid } from "../api/attendance";
import { setCsrfToken } from "../api/client";
import type { Employee } from "../api/personnel";
import type { PayrollMonth, PayrollRow } from "../api/payroll";
import type { CurrentUser } from "../api/types";
import { costingTiles, personnelTiles } from "../components/WarehouseTiles";
import { AttendanceScreen, HolidaysScreen } from "../screens/personnel/AttendanceScreens";
import { EmployeeScreen, EmployeesScreen } from "../screens/personnel/EmployeeScreens";
import {
  calendarStatus,
  parseHours,
  parseMoney,
  parseWorkedHours,
} from "../screens/personnel/format";
import { ParametersScreen } from "../screens/personnel/ParametersScreen";
import { PayrollEmployeeScreen, PayrollScreen } from "../screens/personnel/PayrollScreens";
import { PersonnelCostScreen } from "../screens/personnel/PersonnelCostScreen";
import { WagesScreen } from "../screens/personnel/WagesScreen";
import { mockServer } from "../test/fetch";

declare const globalThis: {
  __files: { written: unknown[]; shared: { uri: string }[]; pick: unknown };
};

beforeEach(() => {
  setCsrfToken("tok");
  globalThis.__files.written.length = 0;
  globalThis.__files.shared.length = 0;
  globalThis.__files.pick = null;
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

const noop = { onBack: jest.fn(), onSessionLost: jest.fn() };
const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results });

const employee = (over: Partial<Employee> = {}): Employee => ({
  id: 7,
  employee_no: "P-001",
  full_name: "Ali Veli",
  department: "Üretim",
  title: "Operatör",
  hire_date: "2025-03-01",
  termination_date: null,
  phone: "0555",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  national_id: "12345678901",
  birth_date: null,
  birth_place: "",
  education_level: "HIGH_SCHOOL",
  education_level_display: "Lise",
  school: "",
  field_of_study: "",
  graduation_year: null,
  payroll_external: false,
  bes_enrolled: true,
  user: null,
  user_info: null,
  is_active: true,
  ...over,
});

describe("yardımcılar", () => {
  it("saat ve tutar metinlerini web'deki gibi çözer", () => {
    expect(parseHours("2,5")).toBe("2.5");
    expect(parseHours("")).toBe("0");
    expect(parseHours("25")).toBeNull();
    expect(parseWorkedHours("4,5")).toEqual({ kind: "value", value: "4.5", number: 4.5 });
    expect(parseWorkedHours("0").kind).toBe("invalid");
    expect(parseMoney("30.000,50")).toBe("30000.50");
    expect(parseMoney("30000,5")).toBe("30000.5");
    expect(parseMoney("0")).toBeNull();
    expect(parseMoney("0", true)).toBe("0");
    const column = {
      date: "2026-11-01",
      weekday: 6,
      rest: true,
      holiday_name: "",
      half_day: false,
      expected_hours: null,
    };
    expect(calendarStatus(column)).toBe("WEEKLY_REST");
    expect(calendarStatus({ ...column, rest: false, holiday_name: "Arife", half_day: true })).toBe(
      "WORKED",
    );
  });

  it("kutucuklar yetkiye göre görünür", () => {
    expect(personnelTiles(user({})).length).toBe(0);
    const tiles = personnelTiles(
      user({
        "personnel.cards": "v",
        "personnel.attendance": "v",
        "personnel.wages": "v",
        "personnel.payroll": "v",
      }),
    ).map((tile) => tile.page);
    expect(tiles).toEqual(["peEmployees", "peAttendance", "peHolidays", "peWages", "pePayroll"]);
    expect(costingTiles(user({ "costing.personnel_cost": "v" })).map((tile) => tile.page)).toEqual([
      "cstPersonnel",
    ]);
  });
});

describe("personel kartları", () => {
  it("listeyi süzer ve yeni kart açar", async () => {
    const onOpen = jest.fn();
    const { calls } = mockServer({
      "GET /personnel/departments/": { status: 200, body: ["Üretim", "Depo"] },
      "GET /personnel/employees/": { status: 200, body: page([employee()]) },
      "GET /personnel/linkable-users/": { status: 200, body: [] },
      "POST /personnel/employees/": {
        status: 201,
        body: employee({ id: 8, full_name: "Ayşe Kaya" }),
      },
    });
    const view = await render(
      wrap(<EmployeesScreen user={user({ "personnel.cards": "vc" })} onOpen={onOpen} {...noop} />),
    );
    expect(await screen.findByText("Ali Veli")).toBeTruthy();
    expect(screen.getByText("1 kişi")).toBeTruthy();
    expect(screen.getByText("Çalışıyor")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("pe-status-left"));
    await waitFor(() => expect(calls.at(-1)?.url).toContain("is_active=false"));
    await fireEvent.press(screen.getByTestId("pe-dept-Depo"));
    await waitFor(() => expect(calls.at(-1)?.url).toContain("department=Depo"));

    await fireEvent.press(screen.getByTestId("pe-new"));
    await fireEvent.press(screen.getByTestId("pef-save"));
    expect(screen.getAllByText("Bu alan zorunlu.").length).toBe(2);
    await fireEvent.changeText(screen.getByTestId("pef-full_name"), "Ayşe Kaya");
    await fireEvent.press(screen.getByTestId("pef-dept-Üretim"));
    await fireEvent.changeText(screen.getByTestId("pef-national_id"), "123");
    await fireEvent.press(screen.getByTestId("pef-save"));
    expect(screen.getByText("11 haneli bir sayı olmalı.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("pef-national_id"), "");
    await fireEvent.changeText(screen.getByTestId("pef-hire_date"), "01.12.2026");
    await fireEvent.press(screen.getByTestId("pef-save"));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(8));
    const body = calls.find((call) => call.method === "POST")?.body as Record<string, unknown>;
    expect(body).toMatchObject({
      full_name: "Ayşe Kaya",
      department: "Üretim",
      hire_date: "2026-12-01",
      user: null,
    });
    await view.unmount();
  });

  it("işten ayrılışta puantaj günlerini kaldırmayı ister", async () => {
    const { calls } = mockServer({
      "GET /personnel/employees/7/": [
        {
          status: 200,
          body: employee({
            user_info: { id: 2, username: "ali", full_name: "Ali", is_active: true },
          }),
        },
        { status: 200, body: employee({ is_active: false, termination_date: "2026-12-05" }) },
      ],
      "GET /personnel/employees/7/history/": { status: 200, body: [] },
      "GET /personnel/documents/": { status: 200, body: [] },
      "POST /personnel/employees/7/terminate/": [
        {
          status: 400,
          body: { code: "attendance_after_exit", detail: "Çıkıştan sonra 3 puantaj günü var." },
        },
        { status: 200, body: employee({ is_active: false }) },
      ],
    });
    const view = await render(
      wrap(<EmployeeScreen id={7} user={user({ "personnel.cards": "vc" })} {...noop} />),
    );
    expect(await screen.findByText("Görev")).toBeTruthy();
    expect(screen.getByText("Geçmiş kaydı yok.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("pe-terminate"));
    await fireEvent.changeText(screen.getByTestId("pe-terminate-date"), "05.12.2026");
    await fireEvent.press(screen.getByTestId("pe-terminate-save"));
    expect(await screen.findByText("Çıkıştan sonra 3 puantaj günü var.")).toBeTruthy();
    expect(screen.getByText("Kaydet ve günleri kaldır")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("pe-terminate-save"));
    expect(
      await screen.findByText(
        "Ali Veli için işten ayrılış kaydedildi; çıkıştan sonraki puantaj günleri kaldırıldı.",
      ),
    ).toBeTruthy();
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts[0].body).toEqual({
      termination_date: "2026-12-05",
      note: "",
      remove_attendance: false,
    });
    expect(posts[1].body).toMatchObject({ remove_attendance: true });
    await view.unmount();
  });

  it("belge yükler, açar ve gerekçeyle kaldırır", async () => {
    const doc = {
      id: 31,
      employee: 7,
      kind: "PAYROLL",
      kind_display: "Bordro",
      original_name: "bordro.pdf",
      size: 2048,
      mime_type: "application/pdf",
      period: "2026-09",
      valid_from: null,
      valid_until: null,
      note: "",
      uploaded_by_name: "Ayşe",
      created_at: "2026-10-01T09:00:00Z",
      download_url: "/api/v1/personnel/documents/31/download/",
    };
    const { calls } = mockServer({
      "GET /personnel/employees/7/": { status: 200, body: employee() },
      "GET /personnel/employees/7/history/": { status: 200, body: [] },
      "GET /personnel/documents/": [
        { status: 200, body: [] },
        { status: 200, body: [doc] },
      ],
      "POST /personnel/documents/": { status: 201, body: doc },
      "GET /personnel/documents/31/download/": {
        status: 200,
        file: { content: "%PDF", type: "application/pdf", name: "bordro.pdf" },
      },
      "POST /personnel/documents/31/remove/": { status: 200, body: doc },
    });
    globalThis.__files.pick = {
      uri: "file:///b.pdf",
      name: "b.pdf",
      type: "application/pdf",
      size: 1000,
    };
    const view = await render(
      wrap(<EmployeeScreen id={7} user={user({ "personnel.cards": "vc" })} {...noop} />),
    );
    expect(await screen.findByText("Henüz belge eklenmedi.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("pe-doc-add"));
    await fireEvent.press(screen.getByTestId("pe-upload-kind-PAYROLL"));
    await fireEvent.press(screen.getByTestId("pe-upload-file"));
    expect(await screen.findByText("b.pdf")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("pe-upload-period"), "2026-9");
    await fireEvent.press(screen.getByTestId("pe-upload-save"));
    expect(screen.getByText("Ayı YYYY-AA biçiminde yazın (ör. 2026-09).")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("pe-upload-period"), "2026-09");
    await fireEvent.press(screen.getByTestId("pe-upload-save"));
    expect(await screen.findByText("Belge eklendi.")).toBeTruthy();
    const form = calls.find(
      (call) => call.url.endsWith("/personnel/documents/") && call.method === "POST",
    )?.body;
    expect(form).toBeInstanceOf(FormData);
    expect(screen.getByText("Eylül 2026")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("pe-doc-open-31"));
    await waitFor(() => expect(globalThis.__files.shared.length).toBe(1));

    await fireEvent.press(screen.getByTestId("pe-doc-remove-31"));
    await fireEvent.press(screen.getByTestId("pe-remove-confirm"));
    expect(screen.getByText("Bu alan zorunlu.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("pe-remove-reason"), "Yanlış kişi");
    await fireEvent.press(screen.getByTestId("pe-remove-confirm"));
    expect(await screen.findByText("Belge kaldırıldı.")).toBeTruthy();
    await view.unmount();
  });
});

const grid = (over: Partial<AttendanceGrid> = {}): AttendanceGrid => ({
  year: 2026,
  month: 11,
  period_label: "Kasım 2026",
  status: "OPEN",
  finished: true,
  month_record: null,
  payroll: null,
  daily_hours: "9.00",
  days: [
    {
      date: "2026-11-02",
      weekday: 0,
      rest: false,
      holiday_name: "",
      half_day: false,
      expected_hours: "9.00",
    },
    {
      date: "2026-11-08",
      weekday: 6,
      rest: true,
      holiday_name: "",
      half_day: false,
      expected_hours: null,
    },
  ],
  rows: [
    {
      employee: {
        id: 7,
        employee_no: "P-001",
        full_name: "Ali Veli",
        department: "Üretim",
        is_active: true,
      },
      cells: [
        {
          date: "2026-11-02",
          status: "WORKED",
          code: "Ç",
          overtime_hours: "0.00",
          holiday_half_worked: false,
          worked_hours: null,
          short_day: false,
          note: "",
          explicit: false,
          editable: true,
        },
        {
          date: "2026-11-08",
          status: "WEEKLY_REST",
          code: "HT",
          overtime_hours: "0.00",
          holiday_half_worked: false,
          worked_hours: null,
          short_day: false,
          note: "",
          explicit: false,
          editable: true,
        },
      ],
      totals: {
        days: {
          WORKED: 1,
          WEEKLY_REST: 1,
          PUBLIC_HOLIDAY: 0,
          ANNUAL_LEAVE: 0,
          PAID_LEAVE: 0,
          UNPAID_LEAVE: 0,
          SICK_LEAVE: 0,
          ABSENT: 0,
        },
        short_days: 0,
        full_days: 1,
        missing_days: 0,
        overtime: { WORKED: "0", WEEKLY_REST: "0", PUBLIC_HOLIDAY: "0" },
        overtime_total: "0.00",
      },
    },
  ],
  ...over,
});

describe("puantaj", () => {
  it("günü yarım gün olarak kaydeder ve ayı onaylar", async () => {
    const { calls } = mockServer({
      "GET /personnel/attendance/2026/11/": { status: 200, body: grid() },
      "GET /personnel/departments/": { status: 200, body: [] },
      "POST /personnel/attendance/days/": { status: 200, body: {} },
      "POST /personnel/attendance/2026/11/approve/": {
        status: 200,
        body: { id: 1, number: "PT-2026-00011", status: "APPROVED" },
      },
    });
    const view = await render(
      wrap(
        <AttendanceScreen
          user={user({ "personnel.attendance": "vca" })}
          initialMonth="2026-11"
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("Ç 1")).toBeTruthy();
    expect(screen.getByText("Günlük çalışma saati: 9")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("at-cell-7-2026-11-02"));
    await fireEvent.changeText(screen.getByTestId("at-day-hours"), "4,5");
    expect(
      screen.getByText("Gün YG olarak kaydedilecek; bordroda yarım günlük ücret kesilir."),
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("at-day-overtime"), "2");
    await fireEvent.press(screen.getByTestId("at-day-save"));
    expect(
      screen.getByText("Çalışılan saat günün çalışma saatinin altındayken fazla mesai girilmez."),
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("at-day-overtime"), "");
    await fireEvent.press(screen.getByTestId("at-day-save"));
    expect(await screen.findByText("Gün kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/days/"))?.body).toEqual({
      employee: 7,
      date: "2026-11-02",
      status: "WORKED",
      worked_hours: "4.5",
      short_day: true,
      overtime_hours: "0",
      holiday_half_worked: false,
      note: "",
    });

    await fireEvent.press(screen.getByTestId("at-approve"));
    expect(screen.getByText(/Ay günlük 9 saatle onaylanacak\./)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("at-approve-confirm"));
    expect(await screen.findByText("Kasım 2026 puantajı onaylandı.")).toBeTruthy();
    await view.unmount();
  });

  it("aralık girişinde zorunlu alanları ister", async () => {
    const { calls } = mockServer({
      "GET /personnel/attendance/2026/11/": { status: 200, body: grid() },
      "GET /personnel/departments/": { status: 200, body: ["Üretim"] },
      "POST /personnel/attendance/ranges/": { status: 200, body: { updated: 3 } },
    });
    const view = await render(
      wrap(
        <AttendanceScreen
          user={user({ "personnel.attendance": "vc" })}
          initialMonth="2026-11"
          {...noop}
        />,
      ),
    );
    await screen.findByText("Ç 1");
    await fireEvent.press(screen.getByTestId("at-range"));
    await fireEvent.press(screen.getByTestId("at-range-apply"));
    expect(screen.getByText("Personel, Başlangıç, Bitiş, Durum: Bu alan zorunlu.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("at-scope-department"));
    await fireEvent.press(screen.getByTestId("at-range-dept-Üretim"));
    await fireEvent.changeText(screen.getByTestId("at-range-start"), "10.11.2026");
    await fireEvent.changeText(screen.getByTestId("at-range-end"), "09.11.2026");
    await fireEvent.press(screen.getByTestId("at-range-status-ANNUAL_LEAVE"));
    await fireEvent.press(screen.getByTestId("at-range-apply"));
    expect(screen.getByText("Bitiş başlangıçtan önce olamaz.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("at-range-end"), "12.11.2026");
    await fireEvent.press(screen.getByTestId("at-range-apply"));
    expect(await screen.findByText("3 gün güncellendi.")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/ranges/"))?.body).toEqual({
      employee: null,
      department: "Üretim",
      start: "2026-11-10",
      end: "2026-11-12",
      status: "ANNUAL_LEAVE",
      note: "",
    });
    await view.unmount();
  });

  it("tatil ekler ve puantaj ayarlarını doğrular", async () => {
    const { calls } = mockServer({
      "GET /personnel/attendance/holidays/": { status: 200, body: [] },
      "GET /personnel/attendance/settings/": {
        status: 200,
        body: { rest_weekdays: [6], daily_hours: "9.00", updated_at: null },
      },
      "POST /personnel/attendance/holidays/fixed/": { status: 200, body: [] },
      "POST /personnel/attendance/holidays/": {
        status: 201,
        body: { id: 4, date: "2026-03-19", name: "Arife", half_day: true },
      },
      "PATCH /personnel/attendance/settings/": {
        status: 200,
        body: { rest_weekdays: [5, 6], daily_hours: "7.50", updated_at: null },
      },
    });
    const year = new Date().getFullYear();
    const view = await render(
      wrap(
        <HolidaysScreen
          user={user({ "personnel.attendance": "vc", "personnel.settings": "vc" })}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("Bu yıl için tatil girilmemiş.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("hol-fixed"));
    expect(
      await screen.findByText("Eklenecek sabit tatil yok; hepsi zaten takvimde."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("hol-add"));
    await fireEvent.changeText(screen.getByTestId("hol-date"), `19.03.${year}`);
    await fireEvent.changeText(screen.getByTestId("hol-name"), "Arife");
    await fireEvent(screen.getByTestId("hol-half"), "valueChange", true);
    await fireEvent.press(screen.getByTestId("hol-save"));
    expect(await screen.findByText("Tatil kaydedildi.")).toBeTruthy();
    expect(
      calls.find((call) => call.url.endsWith("/holidays/") && call.method === "POST")?.body,
    ).toEqual({
      date: `${year}-03-19`,
      name: "Arife",
      half_day: true,
    });

    await fireEvent.changeText(screen.getByTestId("hol-daily-hours"), "");
    await fireEvent.press(screen.getByTestId("hol-settings-save"));
    expect(screen.getByText("Günlük çalışma saati boş bırakılamaz.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("hol-daily-hours"), "7,5");
    await fireEvent.press(screen.getByTestId("hol-rest-5"));
    await fireEvent.press(screen.getByTestId("hol-settings-save"));
    expect(await screen.findByText("Puantaj ayarları kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      rest_weekdays: [5, 6],
      daily_hours: "7.5",
    });
    await view.unmount();
  });
});

describe("ücretler", () => {
  it("ücret ekler ve geçmişten gerekçeyle kaldırır", async () => {
    const wage = {
      id: 12,
      employee: 7,
      employee_name: "Ali Veli",
      gross_monthly: "40000.00",
      valid_from: "2026-01-01",
      note: "",
      is_active: true,
      removal_reason: "",
      created_at: "2026-01-02T09:00:00Z",
      created_by_name: "Ayşe",
    };
    const row = {
      employee: {
        id: 7,
        employee_no: "P-001",
        full_name: "Ali Veli",
        department: "Üretim",
        hire_date: "2025-03-01",
        termination_date: null,
        is_active: true,
      },
      current_wage: "40000.00",
      current_valid_from: "2026-01-01",
      history: [wage],
    };
    const { calls } = mockServer({
      "GET /personnel/wages/summary/": { status: 200, body: [row] },
      "POST /personnel/wages/": { status: 201, body: wage },
      "POST /personnel/wages/12/remove/": { status: 200, body: wage },
    });
    const view = await render(
      wrap(<WagesScreen user={user({ "personnel.wages": "vc" })} {...noop} />),
    );
    expect(await screen.findByText("Güncel brüt (TL): 40.000,00")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("wt-add-7"));
    expect(screen.getByText("Güncel ücret 40.000,00 TL (01.01.2026 itibarıyla).")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("wt-amount"), "45.000");
    expect(screen.getByText("45.000,00 TL olarak kaydedilir.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("wt-save"));
    expect(await screen.findByText("Ücret kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/wages/"))?.body).toMatchObject({
      employee: 7,
      gross_monthly: "45000",
    });

    await fireEvent.press(screen.getByTestId("wt-history-7"));
    await fireEvent.press(screen.getByTestId("wt-remove-12"));
    await fireEvent.changeText(screen.getByTestId("wt-remove-reason"), "Yanlış tutar");
    await fireEvent.press(screen.getByTestId("wt-remove-confirm"));
    expect(await screen.findByText("Ücret kaydı kaldırıldı.")).toBeTruthy();
    await view.unmount();
  });
});

const values = {
  minimum_wage: "33030.00",
  daily_floor: "1101.00",
  daily_ceiling: "9909.00",
  ceiling_multiplier: "9",
  employee_sgk_rate: "14",
  employee_unemployment_rate: "1",
  employer_sgk_rate: "21.75",
  employer_unemployment_rate: "2",
  incentive_points: "5",
  employer_rate: "18.75",
  stamp_tax_per_mille: "7.59",
  tax_brackets: ["190000", "400000", "1500000", "5300000"],
  tax_rates: ["15", "20", "27", "35", "40"],
  exemption_base: "28075.50",
  bes_rate: "3",
  meal_exemption_daily: "0",
};

const payrollRow = (over: Partial<PayrollRow> = {}): PayrollRow =>
  ({
    employee: {
      id: 7,
      employee_no: "P-001",
      full_name: "Ali Veli",
      department: "Üretim",
      title: "",
      hire_date: "2025-03-01",
      termination_date: null,
      is_active: true,
      payroll_external: false,
      bes_enrolled: true,
    },
    external: false,
    figure: null,
    warnings: [],
    line: {
      employed_days: 30,
      worked_days: 21,
      paid_days: 30,
      unpaid_days: 0,
      sick_days: 0,
      unpaid_leave_days: 0,
      absent_days: 0,
      sgk_days: 30,
      monthly_wage: "40000.00",
      missing_wage: false,
      salary: "40000.00",
      short_days: 0,
      short_day_deduction: "0.00",
      overtime_worked_hours: "0",
      overtime_worked_pay: "0.00",
      overtime_rest_hours: "0",
      overtime_rest_pay: "0.00",
      holiday_days: 0,
      holiday_half_days: 0,
      holiday_hours: "0",
      holiday_extra_hours: "0",
      holiday_pay: "0.00",
      extras: [],
      extras_total: "0.00",
      gross_total: "40000.00",
      meal_exemption: "0.00",
      sgk_gross: "40000.00",
      sgk_base: "40000.00",
      floor_applied: false,
      ceiling_applied: false,
      employee_sgk: "5600.00",
      employee_unemployment: "400.00",
      tax_base: "34000.00",
      cumulative_tax_base_before: "340000.00",
      cumulative_tax_base_after: "374000.00",
      income_tax: "4100.00",
      income_tax_computed: "6900.00",
      income_tax_exemption: "2800.00",
      exemption_base_before: "280755.00",
      exemption_base_added: "28075.50",
      stamp_tax_computed: "303.60",
      stamp_tax_exemption: "250.69",
      stamp_tax: "52.91",
      net_pay: "29847.09",
      bes_deduction: "1200.00",
      deductions: [],
      deductions_total: "1200.00",
      payable: "28647.09",
      employer_sgk_gross: "8700.00",
      incentive: "2000.00",
      employer_sgk: "6700.00",
      employer_unemployment: "800.00",
      floor_gap: "0.00",
      employer_cost: "47500.00",
    },
    gross_total: "40000.00",
    employer_cost: "47500.00",
    items: [],
    opening: null,
    openings: [],
    entry_month: 1,
    opening_needed: false,
    suggestion_months: 0,
    suggestion_base: "0",
    carry_months: [],
    ...over,
  }) as PayrollRow;

const payrollMonth = (over: Partial<PayrollMonth> = {}): PayrollMonth =>
  ({
    year: 2026,
    month: 11,
    period_label: "Kasım 2026",
    attendance_status: "APPROVED",
    attendance_number: "PT-2026-00011",
    attendance_approved: true,
    attendance_finished: true,
    net: true,
    net_available: true,
    start: "2026-10",
    parameters: { origin: "saved", year: 2026, record: 1, valid_from: "2026-01-01", values },
    rows: [payrollRow()],
    orphan_items: [],
    totals: {
      employee_count: 1,
      external_count: 0,
      gross_total: "40000.00",
      employer_cost: "47500.00",
      computed_gross_total: "40000.00",
      computed_employer_cost: "47500.00",
      salary: "40000.00",
      short_day_deduction: "0",
      overtime_worked_pay: "0",
      overtime_rest_pay: "0",
      holiday_pay: "0",
      extras_total: "0",
      sgk_base: "40000.00",
      employee_sgk: "5600.00",
      employee_unemployment: "400.00",
      income_tax: "4100.00",
      stamp_tax: "52.91",
      net_pay: "29847.09",
      bes_deduction: "1200.00",
      deductions_total: "1200.00",
      payable: "28647.09",
      employer_sgk_gross: "8700.00",
      incentive: "2000.00",
      employer_sgk: "6700.00",
      employer_unemployment: "800.00",
      floor_gap: "0",
    },
    payroll: {
      run: 3,
      number: "BR-2026-00002",
      status: "OPEN",
      status_display: "Açık",
      approved: false,
      approval: null,
      history: [],
      previous_open: false,
      can_reopen: false,
      gates: [
        {
          code: "exit_in_month",
          level: "acknowledge",
          employees: [{ id: 7, full_name: "Ali Veli" }],
        },
      ],
      fingerprint: "abc",
      card_changes: [],
    },
    ...over,
  }) as PayrollMonth;

describe("bordro", () => {
  it("bordroyu gösterir, kalem ekler ve onaylar", async () => {
    const onOpenEmployee = jest.fn();
    const { calls } = mockServer({
      "GET /personnel/payroll/2026/11/": { status: 200, body: payrollMonth() },
      "POST /personnel/payroll/items/": { status: 201, body: {} },
      "POST /personnel/payroll/2026/11/approve/": {
        status: 200,
        body: { id: 3, number: "BR-2026-00002", status: "APPROVED" },
      },
      "GET /personnel/payroll/2026/11/register.pdf": {
        status: 200,
        file: { content: "%PDF", type: "application/pdf", name: "bordro.pdf" },
      },
    });
    const view = await render(
      wrap(
        <PayrollScreen
          user={user({ "personnel.payroll": "vca" })}
          initialMonth="2026-11"
          onOpenEmployee={onOpenEmployee}
          onOpenAttendance={jest.fn()}
          onOpenWages={jest.fn()}
          onOpenParameters={jest.fn()}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("Bordro taslak")).toBeTruthy();
    expect(screen.getByText("Puantaj onaylı (PT-2026-00011)")).toBeTruthy();
    expect(screen.getAllByText("28.647,09").length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByTestId("py-row-7"));
    expect(onOpenEmployee).toHaveBeenCalledWith("2026-11", 7);

    await fireEvent.press(screen.getByTestId("py-register"));
    await waitFor(() => expect(globalThis.__files.shared.length).toBe(1));

    await fireEvent.press(screen.getByTestId("py-view-kalemler"));
    await fireEvent.press(screen.getByTestId("py-item-add"));
    await fireEvent.press(screen.getByTestId("py-item-person"));
    await fireEvent.press(await screen.findByTestId("py-item-picker-item-7"));
    await fireEvent.press(screen.getByTestId("py-item-category-OTHER_EXTRA"));
    await fireEvent.changeText(screen.getByTestId("py-item-amount"), "1.500");
    await fireEvent.press(screen.getByTestId("py-item-save"));
    expect(screen.getByText("Diğer kalemde açıklama yazın (pusulada görünür).")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("py-item-description"), "Bayram");
    await fireEvent.press(screen.getByTestId("py-item-save"));
    expect(await screen.findByText("Kalem kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/items/"))?.body).toEqual({
      employee: 7,
      category: "OTHER_EXTRA",
      description: "Bayram",
      amount: "1500",
      year: 2026,
      month: 11,
    });

    await fireEvent.press(screen.getByTestId("py-approve"));
    await fireEvent.changeText(screen.getByTestId("py-approve-payment"), "01.04.2027");
    expect(screen.getByText("01.11.2026 ile 28.02.2027 arasında olmalı.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("py-approve-payment"), "05.12.2026");
    expect(screen.getByTestId("py-approve-confirm")).toBeDisabled();
    await fireEvent(screen.getByTestId("py-ack-exit_in_month"), "valueChange", true);
    await fireEvent.press(screen.getByTestId("py-approve-confirm"));
    expect(await screen.findByText("Kasım 2026 bordrosu onaylandı (BR-2026-00002).")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/approve/"))?.body).toEqual({
      payment_date: "2026-12-05",
      fingerprint: "abc",
      acknowledged: ["exit_in_month"],
    });
    await view.unmount();
  });

  it("mali müşavirdeki kişinin rakamlarını girer", async () => {
    const external = payrollRow({
      external: true,
      warnings: ["external_missing"],
      employee: { ...payrollRow().employee, id: 9, full_name: "Can Öz", payroll_external: true },
    });
    const { calls } = mockServer({
      "GET /personnel/payroll/2026/11/": {
        status: 200,
        body: payrollMonth({ rows: [payrollRow(), external] }),
      },
      "POST /personnel/payroll/2026/11/external/": { status: 200, body: {} },
    });
    const view = await render(
      wrap(
        <PayrollScreen
          user={user({ "personnel.payroll": "vc" })}
          initialMonth="2026-11"
          onOpenEmployee={jest.fn()}
          onOpenAttendance={jest.fn()}
          onOpenWages={jest.fn()}
          onOpenParameters={jest.fn()}
          {...noop}
        />,
      ),
    );
    await fireEvent.press(await screen.findByTestId("py-check-figures-action"));
    await fireEvent.press(screen.getByTestId("py-figure-9"));
    await fireEvent.changeText(screen.getByTestId("py-figure-gross"), "30000");
    await fireEvent.changeText(screen.getByTestId("py-figure-cost"), "20000");
    await fireEvent.press(screen.getByTestId("py-figure-save"));
    expect(screen.getByText("İşverene maliyet brüt toplamdan az olamaz.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("py-figure-cost"), "36.000,50");
    await fireEvent.press(screen.getByTestId("py-figure-save"));
    expect(await screen.findByText("Rakamlar kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      employee: 9,
      gross_total: "30000",
      employer_cost: "36000.50",
      note: "",
    });
    await view.unmount();
  });

  it("kişi dökümünü gösterir ve devir girer", async () => {
    const row = payrollRow({
      opening_needed: true,
      entry_month: 11,
      suggestion_months: 10,
      warnings: ["opening_missing"],
    });
    const { calls } = mockServer({
      "GET /personnel/payroll/2026/11/": { status: 200, body: payrollMonth({ rows: [row] }) },
      "POST /personnel/payroll/openings/": { status: 201, body: {} },
    });
    const view = await render(
      wrap(
        <PayrollEmployeeScreen
          user={user({ "personnel.payroll": "vc" })}
          month="2026-11"
          id={7}
          onOpen={jest.fn()}
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("SGK gün (tam ay 30)")).toBeTruthy();
    expect(screen.getByText("Kesilen gelir vergisi")).toBeTruthy();
    expect(screen.getByText("BES (SGK matrahının %3)")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("py-tab-opening"));
    await fireEvent.press(screen.getByTestId("py-emp-opening-enter"));
    expect(screen.getByTestId("py-opening-months").props.value).toBe("10");
    await fireEvent.changeText(screen.getByTestId("py-opening-tax-base"), "340.000");
    await fireEvent.press(screen.getByTestId("py-opening-save"));
    expect(await screen.findByText("1 devir kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      employee: 7,
      tax_base: "340000",
      exemption_months: 10,
      note: "",
      confirm_override: false,
      year: 2026,
      month: 11,
    });
    await view.unmount();
  });

  it("parametre setini doğrular ve kaydeder", async () => {
    const set = {
      id: 1,
      valid_from: "2026-01-01",
      source: "Resmî Gazete",
      note: "",
      year: 2026,
      derived: values,
      is_active: true,
      created_at: "2026-01-02T09:00:00Z",
      updated_at: "2026-01-02T09:00:00Z",
      updated_by_name: "Ayşe",
      minimum_wage: "33030.00",
      ceiling_multiplier: "9.00",
      employee_sgk_rate: "14.00",
      employee_unemployment_rate: "1.00",
      employer_sgk_rate: "21.75",
      employer_unemployment_rate: "2.00",
      incentive_points: "5.00",
      stamp_tax_per_mille: "7.590",
      tax_bracket_1: "190000.00",
      tax_bracket_2: "400000.00",
      tax_bracket_3: "1500000.00",
      tax_bracket_4: "5300000.00",
      tax_rate_1: "15.00",
      tax_rate_2: "20.00",
      tax_rate_3: "27.00",
      tax_rate_4: "35.00",
      tax_rate_5: "40.00",
      bes_rate: "3.00",
      meal_exemption_daily: "0.00",
    };
    const { calls } = mockServer({
      "GET /personnel/payroll/parameters/": { status: 200, body: [set] },
      "GET /personnel/payroll/parameters/defaults/": {
        status: 200,
        body: { year: 2026, known: true, values_year: 2026, legal_source: "RG", values },
      },
      "PATCH /personnel/payroll/parameters/1/": { status: 200, body: set },
    });
    const view = await render(
      wrap(
        <ParametersScreen user={user({ "personnel.settings": "vc" })} month="2026-11" {...noop} />,
      ),
    );
    expect(
      await screen.findByText(
        "Günlük SGK alt / üst sınır 1.101,00 / 9.909,00 TL · etkin işveren oranı %18,75",
      ),
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("pp-employer_sgk_rate"), "121");
    await fireEvent.press(screen.getByTestId("pp-save"));
    expect(screen.getByText("0 ile 100 arasında, en çok 2 ondalık (ör. 21,75).")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("pp-employer_sgk_rate"), "21,75");
    await fireEvent.press(screen.getByTestId("pp-incentive-2"));
    await fireEvent.press(screen.getByTestId("pp-save"));
    expect(await screen.findByText("Parametreler kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toMatchObject({
      valid_from: "2026-01",
      minimum_wage: "33030",
      employer_sgk_rate: "21.75",
      incentive_points: "2",
      stamp_tax_per_mille: "7.59",
    });
    await view.unmount();
  });
});

describe("personel maliyeti", () => {
  it("aşamaları gösterir, oran ekler ve birimi eşleştirir", async () => {
    const report = {
      year: 2026,
      month: 11,
      period_label: "Kasım 2026",
      attendance_status: "APPROVED",
      attendance_number: "PT-2026-00011",
      attendance_approved: true,
      payroll_status: "APPROVED",
      payroll_number: "BR-2026-00002",
      payroll_required: true,
      employer_rate: "18.75",
      parameters_origin: "saved",
      parameters_year: 2026,
      missing_wage_count: 0,
      gross_salary: "40000.00",
      overtime_pay: "0.00",
      extras_total: "0.00",
      employer_share: "7500.00",
      total_cost: "47500.00",
      stages: [
        {
          stage: "PRODUCTION",
          cost: "47500.00",
          employee_count: 1,
          kg: "95000.0000",
          unconverted: 0,
          current_rate: "0.4500",
          suggested_rate: "0.5000",
          missing_wage_count: 0,
        },
      ],
      rows: [],
    };
    const { calls } = mockServer({
      "GET /costing/personnel-costs/2026/11/": { status: 200, body: report },
      "GET /costing/cost-centers/": { status: 200, body: [{ department: "Üretim", stage: "" }] },
      "POST /costing/personnel-costs/2026/11/labor-rate/": { status: 201, body: {} },
      "PUT /costing/cost-centers/": {
        status: 200,
        body: { department: "Üretim", stage: "PRODUCTION" },
      },
    });
    const view = await render(
      wrap(
        <PersonnelCostScreen
          user={user({ "costing.personnel_cost": "vc", "costing.rates": "vc" })}
          initialMonth="2026-11"
          {...noop}
        />,
      ),
    );
    expect(await screen.findByText("Bordro onaylı · BR-2026-00002")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("kp-rate-PRODUCTION"));
    expect(screen.getByTestId("kp-rate-valid-from").props.value).toBe("01.12.2026");
    await fireEvent.press(screen.getByTestId("kp-rate-save"));
    expect(await screen.findByText("İşçilik oranı eklendi.")).toBeTruthy();
    expect(calls.find((call) => call.url.endsWith("/labor-rate/"))?.body).toEqual({
      stage: "PRODUCTION",
      valid_from: "2026-12-01",
    });
    await fireEvent.press(screen.getByTestId("kp-center-Üretim-PRODUCTION"));
    expect(await screen.findByText("Birim eşleştirmesi kaydedildi.")).toBeTruthy();
    expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
      department: "Üretim",
      stage: "PRODUCTION",
    });
    await view.unmount();
  });
});
