import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { can } from "./access";
import { fetchCsrf, fetchMe, logout } from "./api/auth";
import { errorMessage, isSessionExpired, isUnauthenticated } from "./api/client";
import { markActivity } from "./api/idle";
import type { CurrentUser } from "./api/types";
import { fetchUnreadCount } from "./api/workflow";
import { registerAfterSignIn, unregisterDevice, watchTaps, watchTokenChanges } from "./push/push";
import { BottomNav, type Tab } from "./components/BottomNav";
import type { WarehousePage } from "./components/WarehouseTiles";
import { Button, Glow, Notice } from "./components/ui";
import { AccountScreen } from "./screens/AccountScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { LoginScreen } from "./screens/LoginScreen";
import { UpdateRequiredScreen } from "./components/UpdateViews";
import { UpdateProvider, useUpdate } from "./update";
import { NotificationsScreen } from "./screens/NotificationsScreen";
import { ScanScreen } from "./screens/ScanScreen";
import { TasksScreen } from "./screens/TasksScreen";
import { BATCH_STATUSES, PREP_STATUSES } from "./api/production";
import { FILL_PREP_STATUSES, FILL_RUN_STATUSES } from "./api/filling";
import { SHIPMENT_STATUSES } from "./api/sales";
import { FillOrderScreen } from "./screens/filling/FillOrderScreen";
import { FillOrderFormScreen } from "./screens/filling/FillOrderFormScreen";
import { FillOrdersScreen } from "./screens/filling/FillOrdersScreen";
import { FillPlanScreen } from "./screens/filling/FillPlanScreen";
import { PackSpecScreen, PackSpecsScreen } from "./screens/filling/PackSpecScreens";
import { FillPrepOrderScreen } from "./screens/filling/FillPrepOrderScreen";
import { FillRunScreen } from "./screens/filling/FillRunScreen";
import { loadFillingOrders } from "./screens/filling/orders";
import { PartnerScreen, PartnersScreen } from "./screens/ledger/LedgerScreens";
import {
  CostReportsScreen,
  LotCostScreen,
  LotCostsScreen,
  RatesScreen,
  StandardCostsScreen,
} from "./screens/costing/CostingScreens";
import { JobsScreen, ReportsScreen } from "./screens/reporting/ReportScreens";
import type { MasterEndpoint } from "./api/masterdata";
import {
  CompanyScreen,
  LabelSettingsScreen,
  MasterListScreen,
} from "./screens/masterdata/MasterDataScreens";
import { RecipeScreen, RecipesScreen, VersionScreen } from "./screens/recipes/RecipeScreens";
import {
  HazardsScreen,
  HseSettingsScreen,
  HseSummaryScreen,
  SdsScreen,
  StatementsScreen,
  StorageScreen,
  WasteScreen,
} from "./screens/hse/HseScreens";
import {
  IncidentScreen,
  IncidentsScreen,
  ReportIncidentScreen,
} from "./screens/hse/IncidentScreens";
import {
  CalibrationScreen,
  ChangeoversScreen,
  DowntimesScreen,
  MaintenanceSettingsScreen,
  PlansScreen,
} from "./screens/maintenance/MaintenanceScreens";
import {
  BreakdownScreen,
  WorkOrderFormScreen,
  WorkOrderScreen,
  WorkOrdersScreen,
} from "./screens/maintenance/WorkOrderScreens";
import {
  DeliveriesScreen,
  PerformanceScreen,
  PurchasingSettingsScreen,
} from "./screens/purchasing/InsightScreens";
import { PurchaseOrderFormScreen } from "./screens/purchasing/OrderFormScreen";
import { PurchaseOrderScreen, PurchaseOrdersScreen } from "./screens/purchasing/OrderScreens";
import { PurchaseRequestsScreen, SuggestionsScreen } from "./screens/purchasing/RequestScreens";
import { PortalRequestScreen, PortalRequestsScreen } from "./screens/sales/PortalRequestsScreens";
import { ReturnFormScreen, ReturnScreen, ReturnsScreen } from "./screens/sales/ReturnsScreens";
import { SalesOrderFormScreen } from "./screens/sales/SalesOrderFormScreen";
import { ShipmentScreen } from "./screens/sales/ShipmentScreen";
import { ShipmentsScreen } from "./screens/sales/ShipmentsScreen";
import { CustomerTrackingScreen, TrackingScreen } from "./screens/sales/TrackingScreens";
import { loadShipmentCards } from "./screens/sales/shipments";
import { BatchScreen } from "./screens/production/BatchScreen";
import { loadProductionOrders, OrderList } from "./screens/production/OrderList";
import { ApprovalsScreen } from "./screens/manage/ApprovalsScreen";
import { DashboardsScreen } from "./screens/manage/DashboardsScreen";
import { PurchaseApprovalScreen } from "./screens/manage/PurchaseApprovalScreen";
import { SalesOrderScreen, SalesOrdersScreen } from "./screens/manage/SalesOrdersScreen";
import { TraceScreen, type TraceLot, type TraceMode } from "./screens/manage/TraceScreen";
import { SampleScreen } from "./screens/quality/SampleScreen";
import { SamplesScreen } from "./screens/quality/SamplesScreen";
import { SpecScreen } from "./screens/quality/SpecScreen";
import { SpecsScreen } from "./screens/quality/SpecsScreen";
import { TestsScreen } from "./screens/quality/TestsScreen";
import { PrepOrderScreen } from "./screens/production/PrepOrderScreen";
import { ProductionOrderScreen } from "./screens/production/ProductionOrderScreen";
import { OrdersScreen } from "./screens/production/OrdersScreen";
import { OrderFormScreen } from "./screens/production/OrderFormScreen";
import { PlanOrderScreen } from "./screens/production/PlanOrderScreen";
import { CountScreen } from "./screens/warehouse/CountScreen";
import { CountsScreen, ReceiptsScreen } from "./screens/warehouse/lists";
import { ReceiptScreen } from "./screens/warehouse/ReceiptScreen";
import { TransferScreen } from "./screens/warehouse/TransferScreen";
import { LotScreen } from "./screens/warehouse/LotScreen";
import { LotsScreen, StockScreen } from "./screens/warehouse/StockScreens";
import { AttendanceScreen, HolidaysScreen } from "./screens/personnel/AttendanceScreens";
import { EmployeeScreen, EmployeesScreen } from "./screens/personnel/EmployeeScreens";
import { ParametersScreen } from "./screens/personnel/ParametersScreen";
import { PayrollEmployeeScreen, PayrollScreen } from "./screens/personnel/PayrollScreens";
import { PersonnelCostScreen } from "./screens/personnel/PersonnelCostScreen";
import { WagesScreen } from "./screens/personnel/WagesScreen";
import { GuideScreen, HelpScreen } from "./screens/help/HelpScreens";
import { CodingScreen } from "./screens/system/CodingScreens";
import {
  DeviceScreen,
  RoleAccessScreen,
  SystemStatusScreen,
  UsersScreen,
} from "./screens/system/SystemScreens";
import { UserAccessScreen } from "./screens/system/UserAccessScreen";
import { t } from "./strings";
import { colors } from "./theme";

const LOAD_PREP = loadProductionOrders(PREP_STATUSES);
const LOAD_BATCH = loadProductionOrders(BATCH_STATUSES);
const LOAD_FILL_PREP = loadFillingOrders(FILL_PREP_STATUSES);
const LOAD_FILL_RUN = loadFillingOrders(FILL_RUN_STATUSES);
const LOAD_SHIPMENTS = loadShipmentCards(SHIPMENT_STATUSES);

type State =
  | { kind: "loading" }
  | { kind: "offline"; message: string }
  | { kind: "signedOut"; notice?: string }
  | { kind: "signedIn"; user: CurrentUser; tab: Tab; page: Page | null };

/** Sekmenin üstünde açılan alt sayfa (depo ve üretim işlemleri). */
type Page =
  | { name: "receipts" }
  | { name: "receipt"; id: number | null; purchaseOrderId?: number }
  | { name: "transfer"; lotId?: number }
  | { name: "counts" }
  | { name: "count"; id: number | null }
  | { name: "prep" }
  | { name: "prepOrder"; id: number; plan?: boolean }
  | { name: "production" }
  | { name: "productionOrder"; id: number; plan?: boolean }
  | { name: "batch"; id: number; orderId: number; plan?: boolean }
  | { name: "pOrders" }
  | { name: "planOrder"; id: number }
  /** Yeni emir (id yok), taslak düzenleme (id) ya da yeniden işleme (reworkLot). */
  | { name: "orderForm"; id?: number; reworkLot?: number }
  | { name: "fillPrep" }
  | { name: "fillPrepOrder"; id: number; plan?: boolean }
  | { name: "filling" }
  | { name: "fillingOrder"; id: number; plan?: boolean }
  | { name: "fillRun"; id: number; orderId: number; plan?: boolean }
  | { name: "fOrders" }
  | { name: "fillPlan"; id: number }
  | { name: "fillForm"; id?: number }
  | { name: "packSpecs" }
  /** id yoksa yeni ambalaj reçetesi. */
  | { name: "packSpec"; id?: number }
  | { name: "shipping" }
  | { name: "shipments" }
  | { name: "returns" }
  | { name: "portalRequests" }
  | { name: "tracking" }
  | { name: "customerTracking"; id: number }
  | { name: "portalRequest"; id: number }
  | { name: "return"; id: number }
  | { name: "returnForm"; id?: number }
  | { name: "shipment"; id: number; from?: "shipments" | "salesOrder"; orderId?: number }
  | { name: "salesOrderForm"; id?: number }
  | { name: "dashboards" }
  | { name: "approvals" }
  | { name: "purchaseOrder"; id: number }
  | { name: "pRequests" }
  | { name: "pSuggestions" }
  | { name: "pchOrders" }
  | { name: "pchOrder"; id: number; from?: "pDeliveries" | "pRequests" }
  | { name: "pchForm"; id?: number }
  | { name: "pDeliveries" }
  | { name: "pPerformance" }
  | { name: "pSettings" }
  | { name: "mWorkOrders" }
  | { name: "mWorkOrder"; id: number }
  | { name: "mWorkOrderForm" }
  | { name: "mBreakdown" }
  | { name: "mDowntimes" }
  | { name: "mPlans" }
  | { name: "mCalibration" }
  | { name: "mChangeovers" }
  | { name: "mSettings" }
  | { name: "hsIncidents" }
  | { name: "hsIncident"; id: number }
  | { name: "hsReport" }
  | { name: "hsSds" }
  | { name: "hsHazards" }
  | { name: "hsStatements" }
  | { name: "hsStorage" }
  | { name: "hsWaste" }
  | { name: "hsSummary" }
  | { name: "hsSettings" }
  | { name: "mdList"; endpoint: MasterEndpoint }
  | { name: "mdCompany" }
  | { name: "mdLabels" }
  | { name: "rcpList" }
  | { name: "rcpRecipe"; id: number }
  | { name: "rcpVersion"; recipeId: number; id: number }
  | { name: "cstLots" }
  | { name: "cstLot"; id: number; from: Page }
  | { name: "cstReports" }
  | { name: "cstRates" }
  | { name: "cstStandard" }
  | { name: "rpReports" }
  | { name: "rpJobs" }
  | { name: "cstPersonnel"; month?: string; from?: Page }
  | { name: "peEmployees" }
  | { name: "peEmployee"; id: number }
  | { name: "peAttendance"; month?: string; from?: Page }
  | { name: "peHolidays" }
  | { name: "peWages"; former?: boolean; from?: Page }
  | { name: "pePayroll"; month?: string; from?: Page }
  | { name: "pePayrollEmployee"; month: string; id: number; tab?: "opening"; from: Page }
  | { name: "peParameters"; month?: string; from?: Page }
  | { name: "sysStatus"; from?: Page }
  | { name: "sysUsers"; portal?: boolean }
  | { name: "sysUserAccess"; id: number; from?: Page }
  | { name: "sysRoles" }
  | { name: "sysCoding" }
  | { name: "sysDevice" }
  | { name: "help" }
  | { name: "helpGuide"; slug: string }
  | { name: "ledgerCustomers" }
  | { name: "ledgerSuppliers" }
  | { name: "ledgerPartner"; side: "customers" | "suppliers"; id: number }
  | { name: "salesOrders" }
  | { name: "salesOrder"; id: number }
  | { name: "trace"; mode?: TraceMode; lot?: TraceLot }
  | { name: "samples" }
  /** `fromList`: numune listesinden açıldı (geri listeye); değilse okut ekranına döner. */
  | { name: "sample"; id: number; fromList?: boolean; returnId?: number }
  | { name: "specs" }
  | { name: "spec"; id: number }
  | { name: "tests" }
  | { name: "stock" }
  | { name: "lots" }
  /** `from`: hangi listeden açıldı (geri oraya); yoksa okut ekranına döner. */
  | { name: "lot"; id: number; from?: "stock" | "lots"; returnId?: number };

/** Alt sayfadan geri: belgeden listesine, listeden sekmeye. */
function parentPage(page: Page): Page | null {
  if (page.name === "receipt" && page.purchaseOrderId)
    return { name: "pchOrder", id: page.purchaseOrderId };
  if (page.name === "receipt") return { name: "receipts" };
  if (page.name === "mWorkOrder" || page.name === "mWorkOrderForm") return { name: "mWorkOrders" };
  if (page.name === "hsIncident") return { name: "hsIncidents" };
  if (page.name === "rcpRecipe") return { name: "rcpList" };
  if (page.name === "cstLot") return page.from;
  if (page.name === "peEmployee") return { name: "peEmployees" };
  if (page.name === "helpGuide") return { name: "help" };
  if (page.name === "sysUserAccess") return page.from ?? { name: "sysUsers" };
  if (page.name === "sysStatus") return page.from ?? null;
  if (
    page.name === "cstPersonnel" ||
    page.name === "peAttendance" ||
    page.name === "peWages" ||
    page.name === "pePayroll" ||
    page.name === "pePayrollEmployee" ||
    page.name === "peParameters"
  )
    return page.from ?? null;
  if (page.name === "rcpVersion") return { name: "rcpRecipe", id: page.recipeId };
  if (page.name === "ledgerPartner")
    return { name: page.side === "customers" ? "ledgerCustomers" : "ledgerSuppliers" };
  if (page.name === "pchOrder") return { name: page.from ?? "pchOrders" };
  if (page.name === "pchForm")
    return page.id ? { name: "pchOrder", id: page.id } : { name: "pchOrders" };
  if (page.name === "count") return { name: "counts" };
  // Emir ayrıntısından açılan hazırlama / şarj sayfaları oraya döner.
  if (page.name === "prepOrder")
    return page.plan ? { name: "planOrder", id: page.id } : { name: "prep" };
  if (page.name === "productionOrder") {
    return page.plan ? { name: "planOrder", id: page.id } : { name: "production" };
  }
  if (page.name === "batch") return { name: "productionOrder", id: page.orderId, plan: page.plan };
  if (page.name === "planOrder") return { name: "pOrders" };
  if (page.name === "orderForm") {
    if (page.id) return { name: "planOrder", id: page.id };
    if (page.reworkLot) return { name: "lot", id: page.reworkLot };
    return { name: "pOrders" };
  }
  if (page.name === "fillPrepOrder") {
    return page.plan ? { name: "fillPlan", id: page.id } : { name: "fillPrep" };
  }
  if (page.name === "fillingOrder") {
    return page.plan ? { name: "fillPlan", id: page.id } : { name: "filling" };
  }
  if (page.name === "fillRun") return { name: "fillingOrder", id: page.orderId, plan: page.plan };
  if (page.name === "fillPlan") return { name: "fOrders" };
  if (page.name === "fillForm")
    return page.id ? { name: "fillPlan", id: page.id } : { name: "fOrders" };
  if (page.name === "packSpec") return { name: "packSpecs" };
  if (page.name === "shipment") {
    if (page.from === "salesOrder" && page.orderId) return { name: "salesOrder", id: page.orderId };
    return { name: page.from === "shipments" ? "shipments" : "shipping" };
  }
  if (page.name === "salesOrderForm")
    return page.id ? { name: "salesOrder", id: page.id } : { name: "salesOrders" };
  if (page.name === "purchaseOrder") return { name: "approvals" };
  if (page.name === "salesOrder") return { name: "salesOrders" };
  if (page.name === "sample" && page.fromList) return { name: "samples" };
  if (page.name === "sample" && page.returnId) return { name: "return", id: page.returnId };
  if (page.name === "lot" && page.returnId) return { name: "return", id: page.returnId };
  if (page.name === "return") return { name: "returns" };
  if (page.name === "portalRequest") return { name: "portalRequests" };
  if (page.name === "customerTracking") return { name: "tracking" };
  if (page.name === "returnForm")
    return page.id ? { name: "return", id: page.id } : { name: "returns" };
  if (page.name === "spec") return { name: "specs" };
  if (page.name === "lot" && page.from) return { name: page.from };
  if (page.name === "transfer" && page.lotId) return { name: "lot", id: page.lotId };
  return null;
}

/** Zorunlu kurulumdaki kullanıcı Hesabım'da başlar; kurulum bitince de orada kalır (onay görünür). */
function signedIn(user: CurrentUser): State {
  const forced = user.password_change_required || user.otp_setup_required;
  return { kind: "signedIn", user, tab: forced ? "account" : "home", page: null };
}

/** Açılışta oturumu sunucudan okur; sonuç ekran durumudur. */
async function resolveSession(): Promise<State> {
  try {
    await fetchCsrf();
    const user = await fetchMe();
    return user.account_type === "staff"
      ? signedIn(user)
      : { kind: "signedOut", notice: t.login.staffOnly };
  } catch (err) {
    if (isUnauthenticated(err)) {
      return {
        kind: "signedOut",
        notice: isSessionExpired(err) ? t.login.sessionExpired : undefined,
      };
    }
    return { kind: "offline", message: errorMessage(err) };
  }
}

export default function App() {
  return (
    <UpdateProvider>
      <AppBody />
    </UpdateProvider>
  );
}

function AppBody() {
  const update = useUpdate();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [unread, setUnread] = useState(0);

  // Oturum var mı? (Açılışta ve web ekranından dönüşte.)
  const boot = useCallback(() => {
    void resolveSession().then(setState);
  }, []);

  useEffect(() => {
    boot();
  }, [boot]);

  const start = useCallback(() => {
    setState({ kind: "loading" });
    boot();
  }, [boot]);

  const onSessionLost = useCallback((err: unknown) => {
    setState({
      kind: "signedOut",
      notice: isSessionExpired(err) ? t.login.sessionExpired : undefined,
    });
  }, []);

  const onLogout = useCallback(async () => {
    // Cihaz kaydı oturum kapanmadan silinir: ortak tablette sonraki kişiye bildirim gitmez.
    await unregisterDevice().catch(() => undefined);
    await logout().catch(() => undefined);
    setState({ kind: "signedOut" });
  }, []);

  const setTab = useCallback((tab: Tab) => {
    setState((prev) => (prev.kind === "signedIn" ? { ...prev, tab, page: null } : prev));
  }, []);

  const setPage = useCallback((page: Page | null) => {
    setState((prev) => (prev.kind === "signedIn" ? { ...prev, page } : prev));
  }, []);

  const openWarehouse = useCallback(
    (name: WarehousePage) => {
      if (name === "lookup") setTab("scan");
      else if (name.startsWith("md:"))
        setPage({ name: "mdList", endpoint: name.slice(3) as MasterEndpoint });
      // Kutucuk sayfaları parametresizdir; birleşim 25 üyeyi aşınca TS daraltamaz.
      else setPage({ name } as Page);
    },
    [setTab, setPage],
  );

  /** Şifre/2FA değişti: kullanıcı sunucudan yeniden okunur (zorunlu kurulum biter mi?). */
  const refreshUser = useCallback(() => {
    fetchMe().then(
      (user) => setState((prev) => (prev.kind === "signedIn" ? { ...prev, user } : prev)),
      (err: unknown) => {
        if (isUnauthenticated(err)) onSessionLost(err);
      },
    );
  }, [onSessionLost]);

  const refreshUnread = useCallback(() => {
    fetchUnreadCount().then(setUnread, () => undefined);
  }, []);

  // Anlık bildirim: giriş yapılınca (zorunlu kurulum yoksa) cihaz kaydedilir; bildirime dokununca
  // görev ya da bildirim listesi açılır.
  const userId = state.kind === "signedIn" ? state.user.id : null;
  const ready =
    state.kind === "signedIn" &&
    !state.user.password_change_required &&
    !state.user.otp_setup_required;
  useEffect(() => {
    if (!ready || userId === null) return;
    void registerAfterSignIn();
    const stopToken = watchTokenChanges();
    const stopTaps = watchTaps((target) => setTab(target));
    return () => {
      stopToken();
      stopTaps();
    };
  }, [ready, userId, setTab]);

  // Donanım geri tuşu: alt sayfadan bir üstüne, ana sayfa dışındaki sekmeden ana sayfaya döner.
  const signedInTab = state.kind === "signedIn" ? state.tab : null;
  const currentPage = state.kind === "signedIn" ? state.page : null;
  useEffect(() => {
    if (!signedInTab || (signedInTab === "home" && !currentPage)) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (currentPage) setPage(parentPage(currentPage));
      else setTab("home");
      return true;
    });
    return () => sub.remove();
  }, [signedInTab, currentPage, setTab, setPage]);

  let body;
  switch (state.kind) {
    case "loading":
      body = (
        <View style={styles.center}>
          <Glow />
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.muted}>{t.common.loading}</Text>
        </View>
      );
      break;
    case "offline":
      body = (
        <View style={[styles.center, styles.padded]}>
          <Glow />
          <Notice tone="error">{state.message}</Notice>
          <Button title={t.common.retry} onPress={start} />
        </View>
      );
      break;
    case "signedOut":
      // Desteklenmeyen sürüm: giriş yerine güncelleme ekranı (indirme giriş gerektirmez).
      body =
        update.status === "required" ? (
          <UpdateRequiredScreen />
        ) : (
          <LoginScreen notice={state.notice} onSignedIn={(user) => setState(signedIn(user))} />
        );
      break;
    case "signedIn": {
      const { user } = state;
      // Geçici şifre ya da zorunlu 2FA kurulumu: yalnız Hesabım, menü yok (sunucu da diğer
      // uç noktaları 403 ile kapatır).
      const forced = user.password_change_required || user.otp_setup_required;
      if (update.status === "required") {
        body = <UpdateRequiredScreen onLogout={onLogout} />;
        break;
      }
      const tab: Tab = forced ? "account" : state.tab;
      const page = state.page;
      body = (
        <View style={styles.flex}>
          {page && !forced ? (
            <WarehouseScreen
              page={page}
              user={user}
              onPage={setPage}
              onSessionLost={onSessionLost}
            />
          ) : tab === "home" ? (
            <HomeScreen
              user={user}
              onNavigate={setTab}
              onOpenWarehouse={openWarehouse}
              onUnread={setUnread}
              onSessionLost={onSessionLost}
            />
          ) : tab === "tasks" ? (
            <TasksScreen onSessionLost={onSessionLost} />
          ) : tab === "scan" ? (
            <ScanScreen
              user={user}
              onTrace={(mode, lot) => setPage({ name: "trace", mode, lot })}
              onOpenSample={(id) => setPage({ name: "sample", id })}
              onOpenLot={(id) => setPage({ name: "lot", id })}
              onSessionLost={onSessionLost}
            />
          ) : tab === "notifications" ? (
            <NotificationsScreen onSessionLost={onSessionLost} onUnreadChanged={refreshUnread} />
          ) : (
            <AccountScreen
              user={user}
              forced={forced}
              onUserChanged={refreshUser}
              onLogout={onLogout}
              onSessionLost={onSessionLost}
            />
          )}
          {forced ? null : <BottomNav active={tab} unread={unread} onSelect={setTab} />}
        </View>
      );
      break;
    }
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView
        // Üst boşluğu ekranlar kendisi bırakır: yeşil ışıma durum çubuğunun altına da uzanır.
        edges={["left", "right", "bottom"]}
        style={styles.root}
        onTouchStart={() => markActivity()}
      >
        <StatusBar style="light" />
        {body}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  padded: { padding: 20 },
  muted: { fontSize: 15, color: colors.muted },
});

function WarehouseScreen({
  page,
  user,
  onPage,
  onSessionLost,
}: {
  page: Page;
  user: CurrentUser;
  onPage: (page: Page | null) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const back = () => onPage(parentPage(page));
  switch (page.name) {
    case "receipts":
      return (
        <ReceiptsScreen
          user={user}
          onOpen={(id) => onPage({ name: "receipt", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "receipt":
      return <ReceiptScreen id={page.id} onBack={back} onSessionLost={onSessionLost} />;
    case "transfer":
      return (
        <TransferScreen
          key={page.lotId ?? 0}
          initialLotId={page.lotId}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "counts":
      return (
        <CountsScreen
          user={user}
          onOpen={(id) => onPage({ name: "count", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "count":
      return <CountScreen id={page.id} user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "prep":
      return (
        <OrderList
          title={t.pr.prep}
          subtitle={t.pr.prepHint}
          load={LOAD_PREP}
          onOpen={(id) => onPage({ name: "prepOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
          testID="prep-order"
        />
      );
    case "prepOrder":
      return <PrepOrderScreen id={page.id} onBack={back} onSessionLost={onSessionLost} />;
    case "production":
      return (
        <OrderList
          title={t.pr.batches}
          subtitle={t.pr.batchesHint}
          load={LOAD_BATCH}
          onOpen={(id) => onPage({ name: "productionOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
          testID="production-order"
        />
      );
    case "productionOrder":
      return (
        <ProductionOrderScreen
          id={page.id}
          user={user}
          onBack={back}
          onOpenBatch={(id) => onPage({ name: "batch", id, orderId: page.id, plan: page.plan })}
          onSessionLost={onSessionLost}
        />
      );
    case "pOrders":
      return (
        <OrdersScreen
          user={user}
          onOpen={(id) => onPage({ name: "planOrder", id })}
          onNew={() => onPage({ name: "orderForm" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "planOrder":
      return (
        <PlanOrderScreen
          key={page.id}
          id={page.id}
          user={user}
          onEdit={(id) => onPage({ name: "orderForm", id })}
          onPrep={(id) => onPage({ name: "prepOrder", id, plan: true })}
          onBatches={(id) => onPage({ name: "productionOrder", id, plan: true })}
          onOpenBatch={(id, orderId) => onPage({ name: "batch", id, orderId, plan: true })}
          onOpenLot={(id) => onPage({ name: "lot", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "orderForm":
      return (
        <OrderFormScreen
          key={`${page.id ?? 0}-${page.reworkLot ?? 0}`}
          id={page.id}
          reworkLot={page.reworkLot}
          onSaved={(id) => onPage({ name: "planOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "batch":
      return <BatchScreen id={page.id} onBack={back} onSessionLost={onSessionLost} />;
    case "fillPrep":
      return (
        <OrderList
          title={t.fl.prep}
          subtitle={t.fl.prepHint}
          load={LOAD_FILL_PREP}
          onOpen={(id) => onPage({ name: "fillPrepOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
          testID="fill-prep-order"
        />
      );
    case "fillPrepOrder":
      return <FillPrepOrderScreen id={page.id} onBack={back} onSessionLost={onSessionLost} />;
    case "filling":
      return (
        <OrderList
          title={t.fl.runs}
          subtitle={t.fl.runsHint}
          load={LOAD_FILL_RUN}
          onOpen={(id) => onPage({ name: "fillingOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
          testID="filling-order"
        />
      );
    case "fillingOrder":
      return (
        <FillOrderScreen
          id={page.id}
          onBack={back}
          onOpenRun={(id) => onPage({ name: "fillRun", id, orderId: page.id, plan: page.plan })}
          onSessionLost={onSessionLost}
        />
      );
    case "fOrders":
      return (
        <FillOrdersScreen
          user={user}
          onOpen={(id) => onPage({ name: "fillPlan", id })}
          onNew={() => onPage({ name: "fillForm" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "fillPlan":
      return (
        <FillPlanScreen
          key={page.id}
          id={page.id}
          user={user}
          onEdit={(id) => onPage({ name: "fillForm", id })}
          onPrep={(id) => onPage({ name: "fillPrepOrder", id, plan: true })}
          onLine={(id) => onPage({ name: "fillingOrder", id, plan: true })}
          onOpenRun={(id, orderId) => onPage({ name: "fillRun", id, orderId, plan: true })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "fillForm":
      return (
        <FillOrderFormScreen
          key={page.id ?? 0}
          id={page.id}
          onSaved={(id) => onPage({ name: "fillPlan", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "packSpecs":
      return (
        <PackSpecsScreen
          user={user}
          onOpen={(id) => onPage({ name: "packSpec", id })}
          onNew={() => onPage({ name: "packSpec" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "packSpec":
      return (
        <PackSpecScreen
          key={page.id ?? 0}
          id={page.id}
          user={user}
          onOpen={(id) => onPage({ name: "packSpec", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "fillRun":
      return <FillRunScreen id={page.id} onBack={back} onSessionLost={onSessionLost} />;
    case "shipping":
      return (
        <OrderList
          title={t.sh.picking}
          subtitle={t.sh.pickingHint}
          load={LOAD_SHIPMENTS}
          onOpen={(id) => onPage({ name: "shipment", id })}
          onBack={back}
          onSessionLost={onSessionLost}
          testID="shipment"
          emptyText={t.sh.noShipments}
        />
      );
    case "shipment":
      return (
        <ShipmentScreen
          key={page.id}
          id={page.id}
          user={user}
          onOpenOrder={
            page.from === "salesOrder" ? undefined : (id) => onPage({ name: "salesOrder", id })
          }
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "tracking":
      return (
        <TrackingScreen
          onOpen={(id) => onPage({ name: "customerTracking", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "customerTracking":
      return (
        <CustomerTrackingScreen
          key={page.id}
          id={page.id}
          user={user}
          onOpenOrder={(id) => onPage({ name: "salesOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "portalRequests":
      return (
        <PortalRequestsScreen
          onOpen={(id) => onPage({ name: "portalRequest", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "portalRequest":
      return (
        <PortalRequestScreen
          key={page.id}
          id={page.id}
          user={user}
          onOpenOrder={(id) => onPage({ name: "salesOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "returns":
      return (
        <ReturnsScreen
          user={user}
          onOpen={(id) => onPage({ name: "return", id })}
          onNew={() => onPage({ name: "returnForm" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "return":
      return (
        <ReturnScreen
          key={page.id}
          id={page.id}
          user={user}
          onEdit={(id) => onPage({ name: "returnForm", id })}
          onOpenLot={
            can(user, "inventory.lots")
              ? (lotId) => onPage({ name: "lot", id: lotId, returnId: page.id })
              : undefined
          }
          onOpenSample={
            can(user, "quality.samples")
              ? (sampleId) => onPage({ name: "sample", id: sampleId, returnId: page.id })
              : undefined
          }
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "returnForm":
      return (
        <ReturnFormScreen
          id={page.id}
          onSaved={(id) => onPage({ name: "return", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "shipments":
      return (
        <ShipmentsScreen
          onOpen={(id) => onPage({ name: "shipment", id, from: "shipments" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "dashboards":
      return <DashboardsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "approvals":
      return (
        <ApprovalsScreen
          user={user}
          onOpenOrder={(id) => onPage({ name: "purchaseOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "pRequests":
      return (
        <PurchaseRequestsScreen
          user={user}
          onOpenOrder={(id) => onPage({ name: "pchOrder", id, from: "pRequests" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "pSuggestions":
      return <SuggestionsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "pchOrders":
      return (
        <PurchaseOrdersScreen
          user={user}
          onOpen={(id) => onPage({ name: "pchOrder", id })}
          onNew={() => onPage({ name: "pchForm" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "pchOrder":
      return (
        <PurchaseOrderScreen
          key={page.id}
          id={page.id}
          user={user}
          onEdit={(id) => onPage({ name: "pchForm", id })}
          onReceipt={
            can(user, "inventory.receipts")
              ? (receiptId) => onPage({ name: "receipt", id: receiptId, purchaseOrderId: page.id })
              : undefined
          }
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "pchForm":
      return (
        <PurchaseOrderFormScreen
          id={page.id}
          user={user}
          onSaved={(id) => onPage({ name: "pchOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "pDeliveries":
      return (
        <DeliveriesScreen
          user={user}
          onOpenOrder={(id) => onPage({ name: "pchOrder", id, from: "pDeliveries" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "pPerformance":
      return <PerformanceScreen onBack={back} onSessionLost={onSessionLost} />;
    case "pSettings":
      return <PurchasingSettingsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "mWorkOrders":
      return (
        <WorkOrdersScreen
          user={user}
          onOpen={(id) => onPage({ name: "mWorkOrder", id })}
          onNew={() => onPage({ name: "mWorkOrderForm" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "mWorkOrder":
      return (
        <WorkOrderScreen
          key={page.id}
          id={page.id}
          user={user}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "mWorkOrderForm":
      return (
        <WorkOrderFormScreen
          onSaved={(id) => onPage({ name: "mWorkOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "mBreakdown":
      return <BreakdownScreen onBack={back} onSessionLost={onSessionLost} />;
    case "mDowntimes":
      return <DowntimesScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "mPlans":
      return <PlansScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "mCalibration":
      return <CalibrationScreen onBack={back} onSessionLost={onSessionLost} />;
    case "mChangeovers":
      return <ChangeoversScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "mSettings":
      return <MaintenanceSettingsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "mdList":
      return (
        <MasterListScreen
          key={page.endpoint}
          endpoint={page.endpoint}
          user={user}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "mdCompany":
      return <CompanyScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "mdLabels":
      return <LabelSettingsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "rcpList":
      return (
        <RecipesScreen
          user={user}
          onOpen={(id) => onPage({ name: "rcpRecipe", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "rcpRecipe":
      return (
        <RecipeScreen
          key={page.id}
          id={page.id}
          user={user}
          onOpenVersion={(id) => onPage({ name: "rcpVersion", recipeId: page.id, id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "rcpVersion":
      return (
        <VersionScreen
          key={page.id}
          id={page.id}
          recipeId={page.recipeId}
          user={user}
          onOpenVersion={(id) => onPage({ name: "rcpVersion", recipeId: page.recipeId, id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "cstLots":
      return (
        <LotCostsScreen
          onOpen={(id) => onPage({ name: "cstLot", id, from: page })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "cstLot":
      return (
        <LotCostScreen
          key={page.id}
          lotId={page.id}
          user={user}
          onOpenLot={(id) => onPage({ name: "cstLot", id, from: page })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "cstReports":
      return (
        <CostReportsScreen
          onOpenLot={(id) => onPage({ name: "cstLot", id, from: page })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "cstRates":
      return <RatesScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "cstStandard":
      return <StandardCostsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "rpReports":
      return <ReportsScreen onBack={back} onSessionLost={onSessionLost} />;
    case "rpJobs":
      return <JobsScreen onBack={back} onSessionLost={onSessionLost} />;
    case "cstPersonnel":
      return (
        <PersonnelCostScreen
          user={user}
          initialMonth={page.month}
          onOpenPayroll={(month) => onPage({ name: "pePayroll", month, from: page })}
          onOpenWages={(former) => onPage({ name: "peWages", former, from: page })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "peEmployees":
      return (
        <EmployeesScreen
          user={user}
          onOpen={(id) => onPage({ name: "peEmployee", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "peEmployee":
      return (
        <EmployeeScreen
          key={page.id}
          id={page.id}
          user={user}
          onOpenAttendance={(month) => onPage({ name: "peAttendance", month, from: page })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "peAttendance":
      return (
        <AttendanceScreen
          user={user}
          initialMonth={page.month}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "peHolidays":
      return <HolidaysScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "peWages":
      return (
        <WagesScreen
          user={user}
          initialFormer={page.former}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "pePayroll":
      return (
        <PayrollScreen
          user={user}
          initialMonth={page.month}
          onOpenEmployee={(month, id, tab) =>
            onPage({ name: "pePayrollEmployee", month, id, tab, from: { ...page, month } })
          }
          onOpenAttendance={(month) =>
            onPage({ name: "peAttendance", month, from: { ...page, month } })
          }
          onOpenWages={(former) => onPage({ name: "peWages", former, from: page })}
          onOpenParameters={(month) =>
            onPage({ name: "peParameters", month, from: { ...page, month } })
          }
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "pePayrollEmployee":
      return (
        <PayrollEmployeeScreen
          key={`${page.month}-${page.id}`}
          user={user}
          month={page.month}
          id={page.id}
          initialTab={page.tab}
          onOpen={(id) => onPage({ ...page, id, tab: undefined })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "peParameters":
      return (
        <ParametersScreen
          user={user}
          month={page.month}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "sysStatus":
      return <SystemStatusScreen onBack={back} onSessionLost={onSessionLost} />;
    case "sysUsers":
      return (
        <UsersScreen
          user={user}
          initialPortal={page.portal}
          onOpenAccess={(id) => onPage({ name: "sysUserAccess", id, from: page })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "sysUserAccess":
      return (
        <UserAccessScreen key={page.id} id={page.id} onBack={back} onSessionLost={onSessionLost} />
      );
    case "sysRoles":
      return (
        <RoleAccessScreen
          onOpenAccess={(id) => onPage({ name: "sysUserAccess", id, from: page })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "sysCoding":
      return (
        <CodingScreen
          user={user}
          onOpenStatus={() => onPage({ name: "sysStatus", from: page })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "sysDevice":
      return <DeviceScreen onBack={back} onSessionLost={onSessionLost} />;
    case "help":
      return (
        <HelpScreen
          user={user}
          onOpen={(slug) => onPage({ name: "helpGuide", slug })}
          onBack={back}
        />
      );
    case "helpGuide":
      return <GuideScreen key={page.slug} user={user} slug={page.slug} onBack={back} />;
    case "hsIncidents":
      return (
        <IncidentsScreen
          user={user}
          onOpen={(id) => onPage({ name: "hsIncident", id })}
          onReport={() => onPage({ name: "hsReport" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "hsIncident":
      return (
        <IncidentScreen
          key={page.id}
          id={page.id}
          user={user}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "hsReport":
      return (
        <ReportIncidentScreen
          onSaved={(incident) => onPage({ name: "hsIncident", id: incident.id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "hsSds":
      return <SdsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "hsHazards":
      return <HazardsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "hsStatements":
      return <StatementsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "hsStorage":
      return <StorageScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "hsWaste":
      return <WasteScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "hsSummary":
      return <HseSummaryScreen onBack={back} onSessionLost={onSessionLost} />;
    case "hsSettings":
      return <HseSettingsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "ledgerCustomers":
    case "ledgerSuppliers": {
      const side = page.name === "ledgerCustomers" ? "customers" : "suppliers";
      return (
        <PartnersScreen
          key={side}
          side={side}
          user={user}
          onOpen={(id) => onPage({ name: "ledgerPartner", side, id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    }
    case "ledgerPartner":
      return (
        <PartnerScreen
          key={`${page.side}-${page.id}`}
          side={page.side}
          id={page.id}
          user={user}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "purchaseOrder":
      return (
        <PurchaseApprovalScreen
          id={page.id}
          user={user}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "salesOrders":
      return (
        <SalesOrdersScreen
          user={user}
          onNew={() => onPage({ name: "salesOrderForm" })}
          onOpen={(id) => onPage({ name: "salesOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "salesOrder":
      return (
        <SalesOrderScreen
          key={page.id}
          id={page.id}
          user={user}
          onEdit={(id) => onPage({ name: "salesOrderForm", id })}
          onOpenShipment={(shipmentId) =>
            onPage({ name: "shipment", id: shipmentId, from: "salesOrder", orderId: page.id })
          }
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "salesOrderForm":
      return (
        <SalesOrderFormScreen
          id={page.id}
          onSaved={(id) => onPage({ name: "salesOrder", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "samples":
      return (
        <SamplesScreen
          user={user}
          onOpen={(id) => onPage({ name: "sample", id, fromList: true })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "sample":
      return (
        <SampleScreen
          key={page.id}
          id={page.id}
          user={user}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "stock":
      return (
        <StockScreen
          onOpenLot={(id) => onPage({ name: "lot", id, from: "stock" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "lots":
      return (
        <LotsScreen
          onOpenLot={(id) => onPage({ name: "lot", id, from: "lots" })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "lot":
      return (
        <LotScreen
          key={page.id}
          id={page.id}
          user={user}
          onTrace={(mode, lot) => onPage({ name: "trace", mode, lot })}
          onTransfer={(lotId) => onPage({ name: "transfer", lotId })}
          onOpenSample={(id) => onPage({ name: "sample", id })}
          onRework={(lotId) => onPage({ name: "orderForm", reworkLot: lotId })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "specs":
      return (
        <SpecsScreen
          user={user}
          onOpen={(id) => onPage({ name: "spec", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "spec":
      return (
        <SpecScreen
          key={page.id}
          id={page.id}
          user={user}
          onOpen={(id) => onPage({ name: "spec", id })}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
    case "tests":
      return <TestsScreen user={user} onBack={back} onSessionLost={onSessionLost} />;
    case "trace":
      return (
        <TraceScreen
          // Okut ekranından başka bir lotla gelince ekran baştan kurulur.
          key={`${page.mode ?? ""}-${page.lot?.id ?? ""}`}
          initialMode={page.mode}
          initialLot={page.lot}
          onBack={back}
          onSessionLost={onSessionLost}
        />
      );
  }
}
