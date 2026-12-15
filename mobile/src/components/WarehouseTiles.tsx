// Ana sayfadaki "Depo işlemleri" kutucukları; yalnız yetkisi olana görünür (denetim sunucuda).
import type { MasterEndpoint } from "../api/masterdata";
import { ENTITIES } from "../screens/masterdata/entities";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can, isAdmin } from "../access";
import type { CurrentUser } from "../api/types";
import { t } from "../strings";
import { at, kp, pe, pn, wt } from "../screens/personnel/strings";

import { sx, sy } from "../screens/system/strings";
import { colors, radius } from "../theme";
import { SectionHeader, type IconName } from "./ui";

export type WarehousePage =
  | "receipts"
  | "transfer"
  | "counts"
  | "lookup"
  | "prep"
  | "production"
  | "fillPrep"
  | "filling"
  | "shipping"
  | "dashboards"
  | "approvals"
  | "salesOrders"
  | "trace"
  | "samples"
  | "specs"
  | "tests"
  | "stock"
  | "lots"
  | "pOrders"
  | "fOrders"
  | "packSpecs"
  | "shipments"
  | "returns"
  | "portalRequests"
  | "tracking"
  | "pRequests"
  | "pSuggestions"
  | "pchOrders"
  | "pDeliveries"
  | "pPerformance"
  | "pSettings"
  | "ledgerCustomers"
  | "ledgerSuppliers"
  | "mWorkOrders"
  | "mBreakdown"
  | "mDowntimes"
  | "mPlans"
  | "mCalibration"
  | "mChangeovers"
  | "mSettings"
  | "hsIncidents"
  | "hsReport"
  | "hsSds"
  | "hsHazards"
  | "hsStatements"
  | "hsStorage"
  | "hsWaste"
  | "hsSummary"
  | "hsSettings"
  | `md:${MasterEndpoint}`
  | "mdCompany"
  | "mdLabels"
  | "rcpList"
  | "cstLots"
  | "cstReports"
  | "cstRates"
  | "cstStandard"
  | "rpReports"
  | "rpJobs"
  | "cstPersonnel"
  | "peEmployees"
  | "peAttendance"
  | "peHolidays"
  | "peWages"
  | "pePayroll"
  | "sysStatus"
  | "sysUsers"
  | "sysRoles"
  | "sysCoding"
  | "sysDevice"
  | "help";

interface Tile {
  page: WarehousePage;
  icon: IconName;
  title: string;
  hint: string;
}

export function warehouseTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (can(user, "inventory.receipts")) {
    tiles.push({
      page: "receipts",
      icon: "download-outline",
      title: t.wh.receipts,
      hint: t.wh.receiptsHint,
    });
  }
  if (can(user, "inventory.stock", "change")) {
    tiles.push({
      page: "transfer",
      icon: "swap-horizontal",
      title: t.wh.transfer,
      hint: t.wh.transferHint,
    });
  }
  if (can(user, "inventory.adjustments")) {
    tiles.push({
      page: "counts",
      icon: "calculator-outline",
      title: t.wh.counts,
      hint: t.wh.countsHint,
    });
  }
  if (can(user, "inventory.stock")) {
    tiles.push({ page: "stock", icon: "layers-outline", title: t.st.stock, hint: t.st.stockHint });
  }
  if (can(user, "inventory.lots")) {
    tiles.push({ page: "lots", icon: "pricetags-outline", title: t.st.lots, hint: t.st.lotsHint });
  }
  if (tiles.length) {
    tiles.push({
      page: "lookup",
      icon: "barcode-outline",
      title: t.wh.lookup,
      hint: t.wh.lookupHint,
    });
  }
  return tiles;
}

export function fillingTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (can(user, "filling.orders")) {
    tiles.push({
      page: "fOrders",
      icon: "document-text-outline",
      title: t.fo.orders,
      hint: t.fo.ordersHint,
    });
  }
  if (can(user, "filling.prep", "change")) {
    tiles.push({ page: "fillPrep", icon: "cube-outline", title: t.fl.prep, hint: t.fl.prepHint });
  }
  if (can(user, "filling.runs", "change")) {
    tiles.push({ page: "filling", icon: "water-outline", title: t.fl.runs, hint: t.fl.runsHint });
  }
  if (can(user, "filling.specs")) {
    tiles.push({
      page: "packSpecs",
      icon: "layers-outline",
      title: t.fo.specs,
      hint: t.fo.specsHint,
    });
  }
  return tiles;
}

export function salesTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (can(user, "sales.picking", "change") || can(user, "sales.shipments", "approve")) {
    tiles.push({
      page: "shipping",
      icon: "car-outline",
      title: t.sh.picking,
      hint: t.sh.pickingHint,
    });
  }
  if (can(user, "sales.shipments")) {
    tiles.push({
      page: "shipments",
      icon: "bus-outline",
      title: t.sh.shipments,
      hint: t.sh.shipmentsHint,
    });
  }
  if (can(user, "returns.returns") || can(user, "returns.receiving")) {
    tiles.push({
      page: "returns",
      icon: "return-down-back-outline",
      title: t.rt.title,
      hint: t.rt.hint,
    });
  }
  if (can(user, "sales.orders")) {
    tiles.push({
      page: "tracking",
      icon: "time-outline",
      title: t.trk.title,
      hint: t.trk.hint,
    });
    tiles.push({
      page: "portalRequests",
      icon: "mail-unread-outline",
      title: t.ptr.title,
      hint: t.ptr.hint,
    });
  }
  return tiles;
}

/** Satın alma: talepler, öneriler, siparişler, beklenen teslimatlar, performans, ayarlar. */
export function purchasingTiles(user: CurrentUser): Tile[] {
  const p = t.pur;
  const all: (Tile & { section: string })[] = [
    {
      section: "purchasing.orders",
      page: "pchOrders",
      icon: "cart-outline",
      title: p.orders,
      hint: p.ordersHint,
    },
    {
      section: "purchasing.requests",
      page: "pRequests",
      icon: "create-outline",
      title: p.requests,
      hint: p.requestsHint,
    },
    {
      section: "purchasing.suggestions",
      page: "pSuggestions",
      icon: "bulb-outline",
      title: p.suggestions,
      hint: p.suggestionsHint,
    },
    {
      section: "purchasing.deliveries",
      page: "pDeliveries",
      icon: "cube-outline",
      title: p.deliveries,
      hint: p.deliveriesHint,
    },
    {
      section: "purchasing.performance",
      page: "pPerformance",
      icon: "stats-chart-outline",
      title: p.performance,
      hint: p.performanceHint,
    },
    {
      section: "purchasing.settings",
      page: "pSettings",
      icon: "settings-outline",
      title: p.settings,
      hint: p.settingsHint,
    },
  ];
  return all
    .filter((tile) => can(user, tile.section))
    .map(({ section: _section, ...tile }) => tile);
}

/** Bakım: iş emirleri, arıza, duruşlar, planlar, kalibrasyon, temizliksiz geçiş, ayarlar. */
export function hseTiles(user: CurrentUser): Tile[] {
  const h = t.hs;
  const tiles: Tile[] = [];
  if (can(user, "hse.incidents") || can(user, "hse.incident_report"))
    tiles.push({
      page: "hsIncidents",
      icon: "medkit-outline",
      title: h.incidents,
      hint: h.incidentsHint,
    });
  if (can(user, "hse.incident_report", "change"))
    tiles.push({
      page: "hsReport",
      icon: "alert-circle-outline",
      title: h.report,
      hint: h.reportHint,
    });
  const rest: (Tile & { section: string })[] = [
    {
      section: "hse.sds",
      page: "hsSds",
      icon: "document-text-outline",
      title: h.sds,
      hint: h.sdsHint,
    },
    {
      section: "hse.hazards",
      page: "hsHazards",
      icon: "flame-outline",
      title: h.hazards,
      hint: h.hazardsHint,
    },
    {
      section: "hse.hazards",
      page: "hsStatements",
      icon: "list-outline",
      title: h.statements,
      hint: h.statementsHint,
    },
    {
      section: "hse.storage",
      page: "hsStorage",
      icon: "cube-outline",
      title: h.storage,
      hint: h.storageHint,
    },
    {
      section: "hse.waste",
      page: "hsWaste",
      icon: "trash-outline",
      title: h.waste,
      hint: h.wasteHint,
    },
    {
      section: "hse.summary",
      page: "hsSummary",
      icon: "stats-chart-outline",
      title: h.summary,
      hint: h.summaryHint,
    },
    {
      section: "hse.settings",
      page: "hsSettings",
      icon: "settings-outline",
      title: h.settings,
      hint: h.settingsHint,
    },
  ];
  return [
    ...tiles,
    ...rest.filter((tile) => can(user, tile.section)).map(({ section: _section, ...tile }) => tile),
  ];
}

const MASTER_ICONS: Record<MasterEndpoint, IconName> = {
  materials: "cube-outline",
  suppliers: "business-outline",
  customers: "people-outline",
  warehouses: "home-outline",
  locations: "location-outline",
  equipment: "hardware-chip-outline",
  categories: "pricetags-outline",
  conversions: "swap-horizontal-outline",
  units: "speedometer-outline",
  printers: "print-outline",
};

/** Ana veriler (web'deki sekmelerle aynı sırada) ve reçeteler. */
export function masterDataTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  for (const config of Object.values(ENTITIES)) {
    if (!can(user, config.section)) continue;
    tiles.push({
      page: `md:${config.endpoint}`,
      icon: MASTER_ICONS[config.endpoint],
      title: config.title,
      hint: t.md.hints[config.endpoint],
    });
  }
  if (can(user, "masterdata.company"))
    tiles.push({
      page: "mdCompany",
      icon: "id-card-outline",
      title: t.md.company,
      hint: t.md.companyHint,
    });
  if (can(user, "masterdata.reference"))
    tiles.push({
      page: "mdLabels",
      icon: "barcode-outline",
      title: t.md.labels,
      hint: t.md.labelsHint,
    });
  if (can(user, "recipes.recipes"))
    tiles.push({ page: "rcpList", icon: "flask-outline", title: t.rcp.title, hint: t.rcp.hint });
  return tiles;
}

/** Maliyet (web'deki sekmeler). */
export function costingTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (can(user, "costing.lot_costs")) {
    tiles.push({ page: "cstLots", icon: "cash-outline", title: t.cst.lots, hint: t.cst.lotsHint });
    tiles.push({
      page: "cstReports",
      icon: "stats-chart-outline",
      title: t.cst.reports,
      hint: t.cst.reportsHint,
    });
  }
  if (can(user, "costing.rates")) {
    tiles.push({
      page: "cstRates",
      icon: "flash-outline",
      title: t.cst.rates,
      hint: t.cst.ratesHint,
    });
    tiles.push({
      page: "cstStandard",
      icon: "pricetag-outline",
      title: t.cst.standard,
      hint: t.cst.standardHint,
    });
  }
  if (can(user, "costing.personnel_cost"))
    tiles.push({ page: "cstPersonnel", icon: "people-outline", title: kp.title, hint: kp.hint });
  return tiles;
}

const payrollHint = "Brütten nete ön bordro, işveren maliyeti, ek ödeme ve kesinti, onay";

/** Personel (web'deki Personel sekmeleri; yalnızca yönetim ve sistem yöneticisi). */
export function personnelTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (can(user, "personnel.cards"))
    tiles.push({
      page: "peEmployees",
      icon: "id-card-outline",
      title: pe.cards,
      hint: pe.cardsHint,
    });
  if (can(user, "personnel.attendance")) {
    tiles.push({ page: "peAttendance", icon: "calendar-outline", title: at.title, hint: at.hint });
    tiles.push({
      page: "peHolidays",
      icon: "sunny-outline",
      title: at.holidaysTitle,
      hint: at.holidaysHint,
    });
  }
  if (can(user, "personnel.wages"))
    tiles.push({ page: "peWages", icon: "wallet-outline", title: wt.title, hint: wt.hint });
  if (can(user, "personnel.payroll"))
    tiles.push({
      page: "pePayroll",
      icon: "receipt-outline",
      title: pn.viewPayroll,
      hint: payrollHint,
    });
  return tiles;
}

/** Sistem (web'deki Sistem sayfası; yalnız sistem yöneticisi). */
export function systemTiles(user: CurrentUser): Tile[] {
  if (!isAdmin(user)) return [];
  return [
    { page: "sysStatus", icon: "pulse-outline", title: sy.tabs.status, hint: sx.hints.status },
    { page: "sysUsers", icon: "people-outline", title: sy.tabs.users, hint: sx.hints.users },
    { page: "sysRoles", icon: "key-outline", title: sy.tabs.roles, hint: sx.hints.roles },
    { page: "sysCoding", icon: "barcode-outline", title: sy.tabs.coding, hint: sx.hints.coding },
    {
      page: "sysDevice",
      icon: "phone-portrait-outline",
      title: sy.tabs.device,
      hint: sx.hints.device,
    },
  ];
}

/** Yardım: herkese açık kullanım kılavuzları. */
export function helpTiles(): Tile[] {
  return [{ page: "help", icon: "help-circle-outline", title: t.help.title, hint: t.help.hint }];
}

const REPORTING_SECTIONS = [
  "reporting.management",
  "reporting.warehouse",
  "reporting.stock",
  "reporting.production",
  "reporting.filling",
  "reporting.lab",
  "reporting.shipping",
  "reporting.shipping_report",
];

/** Raporlar ve indirmeler: modülün bir bölümünü görene (web'de menü de böyle açılır). */
export function reportTiles(user: CurrentUser): Tile[] {
  if (!REPORTING_SECTIONS.some((key) => can(user, key))) return [];
  return [
    { page: "rpReports", icon: "document-text-outline", title: t.rp.title, hint: t.rp.hint },
    { page: "rpJobs", icon: "cloud-download-outline", title: t.rp.jobs, hint: t.rp.jobsHint },
  ];
}

export function maintenanceTiles(user: CurrentUser): Tile[] {
  const m = t.mt;
  const all: (Tile & { section: string; level?: "c" })[] = [
    {
      section: "maintenance.work_orders",
      page: "mWorkOrders",
      icon: "construct-outline",
      title: m.workOrders,
      hint: m.workOrdersHint,
    },
    {
      section: "maintenance.breakdowns",
      level: "c",
      page: "mBreakdown",
      icon: "warning-outline",
      title: m.breakdown,
      hint: m.breakdownHint,
    },
    {
      section: "maintenance.downtimes",
      page: "mDowntimes",
      icon: "pause-circle-outline",
      title: m.downtimes,
      hint: m.downtimesHint,
    },
    {
      section: "maintenance.plans",
      page: "mPlans",
      icon: "calendar-outline",
      title: m.plans,
      hint: m.plansHint,
    },
    {
      section: "maintenance.calibration",
      page: "mCalibration",
      icon: "speedometer-outline",
      title: m.calibration,
      hint: m.calibrationHint,
    },
    {
      section: "maintenance.uncleaned",
      page: "mChangeovers",
      icon: "swap-horizontal",
      title: m.changeovers,
      hint: m.changeoversHint,
    },
    {
      section: "maintenance.settings",
      page: "mSettings",
      icon: "settings-outline",
      title: m.settings,
      hint: m.settingsHint,
    },
  ];
  return all
    .filter((tile) => can(user, tile.section, tile.level === "c" ? "change" : "view"))
    .map(({ section: _section, level: _level, ...tile }) => tile);
}

/** Cari hesaplar: müşteri ve tedarikçi carileri. */
export function ledgerTiles(user: CurrentUser): Tile[] {
  const l = t.led;
  const tiles: Tile[] = [];
  if (can(user, "ledger.customers")) {
    tiles.push({
      page: "ledgerCustomers",
      icon: "wallet-outline",
      title: l.customers,
      hint: l.customersHint,
    });
  }
  if (can(user, "ledger.suppliers")) {
    tiles.push({
      page: "ledgerSuppliers",
      icon: "card-outline",
      title: l.suppliers,
      hint: l.suppliersHint,
    });
  }
  return tiles;
}

const DASHBOARD_SECTIONS = [
  "reporting.management",
  "reporting.warehouse",
  "reporting.production",
  "reporting.lab",
  "reporting.shipping",
];

/** Yönetim: panolar (rolüne açık bir pano varsa), onaylar, satış siparişleri, izlenebilirlik. */
export function managementTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (DASHBOARD_SECTIONS.some((key) => can(user, key))) {
    tiles.push({
      page: "dashboards",
      icon: "bar-chart-outline",
      title: t.mg.dashboards,
      hint: t.mg.dashboardsHint,
    });
  }
  if (
    can(user, "quality.conditional", "approve") ||
    can(user, "purchasing.over_limit", "approve")
  ) {
    tiles.push({
      page: "approvals",
      icon: "checkmark-done-outline",
      title: t.mg.approvals,
      hint: t.mg.approvalsHint,
    });
  }
  if (can(user, "sales.orders")) {
    tiles.push({
      page: "salesOrders",
      icon: "document-text-outline",
      title: t.mg.salesOrders,
      hint: t.mg.salesOrdersHint,
    });
  }
  if (can(user, "traceability.trace")) {
    tiles.push({
      page: "trace",
      icon: "git-network-outline",
      title: t.mg.trace,
      hint: t.mg.traceHint,
    });
  }
  return tiles;
}

/** Kalite: numuneler (kuyruk, sonuç, karar), spesifikasyonlar ve test tanımları. */
export function qualityTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (can(user, "quality.samples")) {
    tiles.push({
      page: "samples",
      icon: "flask-outline",
      title: t.qc.samples,
      hint: t.qc.samplesHint,
    });
  }
  if (can(user, "quality.specs")) {
    tiles.push(
      { page: "specs", icon: "options-outline", title: t.qc.specs, hint: t.qc.specsHint },
      { page: "tests", icon: "beaker-outline", title: t.qc.tests, hint: t.qc.testsHint },
    );
  }
  return tiles;
}

export function productionTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (can(user, "production.orders")) {
    tiles.push({
      page: "pOrders",
      icon: "document-text-outline",
      title: t.po.orders,
      hint: t.po.ordersHint,
    });
  }
  if (can(user, "production.prep", "change")) {
    tiles.push({ page: "prep", icon: "cube-outline", title: t.pr.prep, hint: t.pr.prepHint });
  }
  if (can(user, "production.batches", "change")) {
    tiles.push({
      page: "production",
      icon: "flask-outline",
      title: t.pr.batches,
      hint: t.pr.batchesHint,
    });
  }
  return tiles;
}

export function WarehouseTiles({
  user,
  onOpen,
}: {
  user: CurrentUser;
  onOpen: (page: WarehousePage) => void;
}) {
  return (
    <>
      <TileGroup title={t.mg.title} tiles={managementTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.qc.title} tiles={qualityTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.wh.title} tiles={warehouseTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.pr.title} tiles={productionTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.fl.title} tiles={fillingTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.sh.title} tiles={salesTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.pur.title} tiles={purchasingTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.led.title} tiles={ledgerTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.mt.title} tiles={maintenanceTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.hs.title} tiles={hseTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.md.title} tiles={masterDataTiles(user)} onOpen={onOpen} />
      <TileGroup title={pe.title} tiles={personnelTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.cst.title} tiles={costingTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.rp.title} tiles={reportTiles(user)} onOpen={onOpen} />
      <TileGroup title={sy.title} tiles={systemTiles(user)} onOpen={onOpen} />
      <TileGroup title={t.help.title} tiles={helpTiles()} onOpen={onOpen} />
    </>
  );
}

function TileGroup({
  title,
  tiles,
  onOpen,
}: {
  title: string;
  tiles: Tile[];
  onOpen: (page: WarehousePage) => void;
}) {
  if (!tiles.length) return null;
  return (
    <View style={styles.wrap}>
      <SectionHeader title={title} />
      <View style={styles.grid}>
        {tiles.map((tile) => (
          <Pressable
            key={tile.page}
            accessibilityRole="button"
            accessibilityLabel={tile.title}
            onPress={() => onOpen(tile.page)}
            testID={`tile-${tile.page}`}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          >
            <View style={styles.icon}>
              <Ionicons name={tile.icon} size={22} color={colors.accent} />
            </View>
            <Text style={styles.title}>{tile.title}</Text>
            <Text style={styles.hint} numberOfLines={2}>
              {tile.hint}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    flexGrow: 1,
    flexBasis: "45%",
    minHeight: 120,
    gap: 6,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentSoft,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  pressed: { opacity: 0.75 },
});
