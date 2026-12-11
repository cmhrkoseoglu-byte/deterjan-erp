import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Vibration } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setCsrfToken } from "../api/client";
import type { CurrentUser } from "../api/types";
import { parseCopies, PrintAction } from "../components/PrintAction";
import { countLabels, printLabel, testLabelZpl, type Printer } from "../printing/printers";
import { sendZpl } from "../printing/tcp";
import { AccountScreen } from "../screens/AccountScreen";
import { mockServer } from "../test/fetch";

interface FakeTcp {
  sent: { host: string; port: number; data: string }[];
  fail: string | null;
  hang: boolean;
}
const tcp = () => (globalThis as unknown as { __tcp: FakeTcp }).__tcp;

const zebra: Printer = {
  id: 7,
  code: "YZC-01",
  name: "Depo Zebra",
  printer_type: "ZPL",
  host: "192.168.1.50",
  port: 9100,
  dpi: 300,
  location_code: null,
  is_active: true,
};

const ZPL = "^XA^FDLOT:L-1^FS^XZ\n^XA^FDLOT:L-1^FS^XZ";

beforeEach(async () => {
  jest.spyOn(Vibration, "vibrate").mockImplementation(() => undefined);
  setCsrfToken("tok");
  await AsyncStorage.clear();
  tcp().sent = [];
  tcp().fail = null;
  tcp().hang = false;
});
afterEach(() => {
  jest.restoreAllMocks();
  setCsrfToken("");
});

const wrap = (node: React.ReactElement) => <SafeAreaProvider>{node}</SafeAreaProvider>;

describe("yazdırma yardımcıları", () => {
  it("kopya sayısını ve etiket sayısını okur", () => {
    expect(parseCopies("3")).toBe(3);
    expect(parseCopies(" 100 ")).toBe(100);
    expect(parseCopies("0")).toBeNull();
    expect(parseCopies("101")).toBeNull();
    expect(parseCopies("1,5")).toBeNull();
    expect(countLabels(ZPL)).toBe(2);
  });

  it("deneme etiketi ZPL özel karakterlerini temizler", () => {
    const zpl = testLabelZpl({ ...zebra, name: "Hat^1~" }, new Date("2026-12-11T09:00:00Z"));
    expect(zpl.startsWith("^XA\n^CI28")).toBe(true);
    expect(zpl).toContain("YZC-01 - Hat 1 ");
    expect(zpl).toContain("192.168.1.50:9100 · 300 dpi");
    expect(zpl.trim().endsWith("^XZ")).toBe(true);
  });

  it("ZPL'i yazıcıya TCP ile gönderir; bağlanamazsa ya da süre dolarsa hata verir", async () => {
    await sendZpl("10.0.0.5", 9100, "^XA^XZ");
    expect(tcp().sent).toEqual([{ host: "10.0.0.5", port: 9100, data: "^XA^XZ" }]);
    tcp().fail = "ECONNREFUSED";
    await expect(sendZpl("10.0.0.5", 9100, "^XA^XZ")).rejects.toThrow("ECONNREFUSED");
    tcp().fail = null;
    tcp().hang = true;
    await expect(sendZpl("10.0.0.5", 9100, "^XA^XZ", 20)).rejects.toThrow("timeout");
  });

  it("etiketi yazıcı parametresiyle ZPL olarak alır ve cihazdan gönderir", async () => {
    const { calls } = mockServer({ "GET /inventory/lots/5/label/": { status: 200, body: ZPL } });
    const count = await printLabel(zebra, { path: "/inventory/lots/5/label/" }, 2);
    expect(count).toBe(2);
    expect(calls[0].url).toContain("output=zpl");
    expect(calls[0].url).toContain("copies=2");
    expect(calls[0].url).toContain("printer=7");
    expect(calls[0].headers.Accept).toContain("text/plain");
    expect(tcp().sent).toEqual([{ host: "192.168.1.50", port: 9100, data: ZPL }]);
  });
});

describe("PrintAction", () => {
  it("yazıcı seçtirir, hatırlar ve etiketi gönderir", async () => {
    mockServer({
      "GET /masterdata/printers/": {
        status: 200,
        body: { count: 1, next: null, previous: null, results: [zebra] },
      },
      "GET /inventory/lots/5/case-label/": { status: 200, body: ZPL },
    });
    await render(
      wrap(
        <PrintAction
          title="Koli etiketi"
          label={{ path: "/inventory/lots/5/case-label/" }}
          onSessionLost={jest.fn()}
          testID="print-case"
        />,
      ),
    );
    await fireEvent.press(screen.getByTestId("print-case"));
    await fireEvent.press(await screen.findByTestId("print-case-submit"));
    expect(await screen.findByText("Önce yazıcı seçin.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("print-case-printer"));
    await fireEvent.press(await screen.findByTestId("print-case-printer-picker-item-7"));
    await fireEvent.changeText(screen.getByTestId("print-case-copies"), "0");
    await fireEvent.press(screen.getByTestId("print-case-submit"));
    expect(await screen.findByText("Kopya 1 ile 100 arasında bir tam sayı olmalı.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("print-case-copies"), "2");
    await fireEvent.press(screen.getByTestId("print-case-submit"));
    expect(await screen.findByText("2 etiket YZC-01 yazıcısına gönderildi.")).toBeTruthy();
    expect(JSON.parse((await AsyncStorage.getItem("etiket.yazici")) ?? "null")?.id).toBe(7);
  });

  it("hatırlanan yazıcıyı kullanır; ulaşılamazsa uyarır", async () => {
    await AsyncStorage.setItem("etiket.yazici", JSON.stringify(zebra));
    mockServer({ "GET /inventory/lots/5/label/": { status: 200, body: ZPL } });
    tcp().fail = "EHOSTUNREACH";
    await render(
      wrap(
        <PrintAction
          title="Lot etiketi"
          label={{ path: "/inventory/lots/5/label/" }}
          onSessionLost={jest.fn()}
          testID="print-lot"
        />,
      ),
    );
    await fireEvent.press(screen.getByTestId("print-lot"));
    expect(await screen.findByText("YZC-01 · Depo Zebra")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("print-lot-submit"));
    expect(
      await screen.findByText(/Depo Zebra yazıcısına ulaşılamadı \(192\.168\.1\.50:9100\)/),
    ).toBeTruthy();
  });

  it("sunucu hatasını gösterir (pasif yazıcı)", async () => {
    await AsyncStorage.setItem("etiket.yazici", JSON.stringify(zebra));
    mockServer({
      "GET /inventory/lots/5/label/": {
        status: 400,
        body: { code: "inactive", detail: "YZC-01 yazıcısı pasif." },
      },
    });
    await render(
      wrap(
        <PrintAction
          title="Lot etiketi"
          label={{ path: "/inventory/lots/5/label/" }}
          onSessionLost={jest.fn()}
          testID="print-lot"
        />,
      ),
    );
    await fireEvent.press(screen.getByTestId("print-lot"));
    await screen.findByText("YZC-01 · Depo Zebra");
    await fireEvent.press(screen.getByTestId("print-lot-submit"));
    expect(await screen.findByText("YZC-01 yazıcısı pasif.")).toBeTruthy();
    expect(tcp().sent).toEqual([]);
  });
});

describe("Hesabım: etiket yazıcısı", () => {
  const staff: CurrentUser = {
    id: 3,
    username: "u",
    full_name: "U",
    email: "",
    roles: ["depo"],
    is_superuser: false,
    is_admin: false,
    access: {},
    account_type: "staff",
    otp_enabled: false,
    password_change_required: false,
    otp_setup_required: false,
  };

  it("deneme etiketini cihazdan gönderir", async () => {
    await AsyncStorage.setItem("etiket.yazici", JSON.stringify(zebra));
    mockServer({
      "GET /auth/security/": {
        status: 200,
        body: {
          otp_enabled: false,
          otp_required: false,
          recovery_codes_remaining: 0,
          password_help: [],
        },
      },
    });
    await render(
      wrap(
        <AccountScreen
          user={staff}
          forced={false}
          onUserChanged={jest.fn()}
          onLogout={jest.fn()}
          onSessionLost={jest.fn()}
        />,
      ),
    );
    expect(await screen.findByText("192.168.1.50:9100 · 300 dpi")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("printer-test"));
    expect(await screen.findByText("Deneme etiketi YZC-01 yazıcısına gönderildi.")).toBeTruthy();
    expect(tcp().sent[0].data).toContain("Deneme etiketi");
  });
});
