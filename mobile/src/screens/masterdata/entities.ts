// Ana veri türlerinin tanımı (web'deki modules/masterdata/entities.tsx ile aynı alanlar ve
// yetkiler): liste satırı, form alanları, varsayılanlar, süzgeç. Kartları "Ana veri kartları:
// Değiştirir" yazar; birimleri ve yazıcıları "Referans veriler: Değiştirir".
import type { MasterEndpoint, MasterRecord } from "../../api/masterdata";
import { formatQuantity } from "../../format";

export type FieldType =
  "text" | "textarea" | "email" | "decimal" | "integer" | "checkbox" | "select" | "relation";

export interface Option {
  value: string;
  label: string;
}

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  description?: string;
  options?: Option[];
  /** Seçim kaynağı; `display`: kayıtta seçilenin kodu/adı. */
  relation?: { endpoint: MasterEndpoint; params?: Record<string, string>; display: string };
  /** Düzenlemede değiştirilemez. */
  lockedOnEdit?: boolean;
  /** Kaydın bu alanı true ise alan kilitli; açıklama yerine `lockedHelp`. */
  lockedBy?: string;
  lockedHelp?: string;
  /** Özel alan: malzeme GTIN'i ya da koli GTIN'i (öneri düğmesi). */
  gtin?: "material" | "case";
}

export type FormValues = Record<string, string | boolean>;

export interface EntityConfig {
  endpoint: MasterEndpoint;
  /** Kodlama sistematiği anahtarı: biçim açıksa yeni kayıtta kodu sistem verir. */
  codeType?: string;
  /** Türe göre önekli kod (ekipman türü). */
  codeTypeField?: string;
  title: string;
  singular: string;
  section: string;
  fields: FieldDef[];
  defaults?: FormValues;
  filter?: { field: string; label: string; options: Option[] };
  /** Liste satırı: başlık ve alt satır. */
  title_of: (row: MasterRecord) => string;
  subtitle_of?: (row: MasterRecord) => string;
}

export const CARDS = "masterdata.cards";
export const REFERENCE = "masterdata.reference";
export const CASE_UNIT = "KOLI";

const VAT_RATES: Option[] = [
  { value: "20.00", label: "%20" },
  { value: "10.00", label: "%10" },
  { value: "1.00", label: "%1" },
  { value: "0.00", label: "%0" },
];

export const MATERIAL_TYPES: Option[] = [
  { value: "RAW", label: "Hammadde" },
  { value: "PACKAGING", label: "Ambalaj" },
  { value: "BULK", label: "Yarı mamul (dökme)" },
  { value: "FINISHED", label: "Mamul" },
];

const UNIT_KINDS: Option[] = [
  { value: "MASS", label: "Kütle" },
  { value: "VOLUME", label: "Hacim" },
  { value: "COUNT", label: "Adet" },
];

const LOCATION_TYPES: Option[] = [
  { value: "STORAGE", label: "Depolama" },
  { value: "QUARANTINE", label: "Karantina" },
  { value: "PRODUCTION", label: "Üretim" },
  { value: "SHIPPING", label: "Sevkiyat" },
  { value: "TANK", label: "Tank" },
];

const EQUIPMENT_TYPES: Option[] = [
  { value: "MIXING_TANK", label: "Karıştırma tankı" },
  { value: "STORAGE_TANK", label: "Stok tankı" },
  { value: "FILLING_LINE", label: "Dolum hattı" },
  { value: "SCALE", label: "Terazi" },
  { value: "OTHER", label: "Diğer" },
];

const code: FieldDef = { name: "code", label: "Kod", type: "text", required: true };
const name: FieldDef = { name: "name", label: "Ad", type: "text", required: true };
const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));
const codeName = (row: MasterRecord) => `${str(row.code)} - ${str(row.name)}`;
const join = (...parts: unknown[]) => parts.map(str).filter(Boolean).join(" · ");
const unitRelation = { endpoint: "units" as const, display: "code" };

export const materialConfig: EntityConfig = {
  endpoint: "materials",
  codeType: "masterdata.material",
  title: "Malzemeler",
  singular: "Malzeme",
  section: CARDS,
  title_of: codeName,
  subtitle_of: (row) =>
    join(
      row.material_type_display,
      row.base_unit_code,
      row.category_name,
      row.is_hazardous ? "Tehlikeli" : "",
    ),
  fields: [
    code,
    name,
    {
      name: "material_type",
      label: "Tür",
      type: "select",
      required: true,
      options: MATERIAL_TYPES,
    },
    {
      name: "base_unit",
      label: "Temel birim",
      type: "relation",
      required: true,
      relation: { ...unitRelation, display: "base_unit_code" },
      description: "Stok bu birimde tutulur",
    },
    {
      name: "category",
      label: "Kategori",
      type: "relation",
      relation: { endpoint: "categories", display: "category_name" },
    },
    {
      name: "density",
      label: "Yoğunluk (g/ml)",
      type: "decimal",
      description: "kg ↔ lt dönüşümü için",
    },
    { name: "shelf_life_days", label: "Raf ömrü (gün)", type: "integer" },
    { name: "min_stock", label: "Minimum stok", type: "decimal", description: "Temel birimde" },
    {
      name: "gtin",
      label: "GTIN (barkod no)",
      type: "text",
      description: "Mamulde doluysa koli etiketi GS1-128 basılır (8, 12, 13 ya da 14 hane)",
      lockedBy: "gtin_locked",
      lockedHelp: "Lotu olan mamulün GTIN'i değiştirilemez.",
      gtin: "material",
    },
    { name: "requires_incoming_qc", label: "Giriş kontrolü gerekli", type: "checkbox" },
    { name: "is_hazardous", label: "Tehlikeli madde", type: "checkbox" },
    { name: "storage_notes", label: "Depolama notu", type: "textarea" },
    {
      name: "vat_rate",
      label: "KDV oranı",
      type: "select",
      required: true,
      options: VAT_RATES,
      description: "Sevkiyat ve mal kabul cariye bu oranla KDV dahil yazılır",
    },
  ],
  defaults: { requires_incoming_qc: true, material_type: "RAW", vat_rate: "20.00" },
  filter: { field: "material_type", label: "Tüm türler", options: MATERIAL_TYPES },
};

export const conversionConfig: EntityConfig = {
  endpoint: "conversions",
  title: "Birim dönüşümleri",
  singular: "Birim dönüşümü",
  section: CARDS,
  title_of: (row) => str(row.material_code),
  subtitle_of: (row) =>
    join(
      `1 ${str(row.unit_code)} = ${formatQuantity(str(row.factor_to_base))} ${str(row.base_unit_code)}`,
      row.gtin,
    ),
  fields: [
    {
      name: "material",
      label: "Malzeme",
      type: "relation",
      required: true,
      relation: { endpoint: "materials", display: "material_code" },
      lockedOnEdit: true,
    },
    {
      name: "unit",
      label: "Birim",
      type: "relation",
      required: true,
      relation: { ...unitRelation, display: "unit_code" },
      lockedOnEdit: true,
    },
    {
      name: "factor_to_base",
      label: "Temel birim karşılığı",
      type: "decimal",
      required: true,
      description: "1 birim kaç temel birim eder (1 KOLI = 12 ADET → 12)",
    },
    {
      name: "gtin",
      label: "Koli GTIN'i",
      type: "text",
      description:
        "Koli ve palet etiketinin barkoduna basılır (genelde 14 hane). Boşsa etiketlere ürün GTIN'i basılır.",
      lockedBy: "gtin_locked",
      lockedHelp:
        "Lotu olan mamulün koli GTIN'i değiştirilemez. Koli içi miktar değişirse yeni miktarla birlikte yeni koli GTIN'i girilir.",
      gtin: "case",
    },
  ],
};

export const categoryConfig: EntityConfig = {
  endpoint: "categories",
  codeType: "masterdata.materialcategory",
  title: "Kategoriler",
  singular: "Kategori",
  section: CARDS,
  title_of: codeName,
  fields: [code, name],
};

export const unitConfig: EntityConfig = {
  endpoint: "units",
  title: "Birimler",
  singular: "Birim",
  section: REFERENCE,
  title_of: codeName,
  subtitle_of: (row) =>
    join(
      row.kind_display,
      row.factor_to_kind_base ? formatQuantity(str(row.factor_to_kind_base)) : "Malzemeye özel",
      row.unece_code,
      row.symbol,
    ),
  fields: [
    code,
    name,
    { name: "kind", label: "Tür", type: "select", required: true, options: UNIT_KINDS },
    {
      name: "factor_to_kind_base",
      label: "Tür temel birimine katsayı",
      type: "decimal",
      description: "KG ve LT için 1, G ve ML için 0,001. Koli gibi birimlerde boş bırakın.",
    },
    {
      name: "unece_code",
      label: "UN/ECE kodu",
      type: "text",
      description:
        "Uluslararası birim kodu (UN/ECE Rec 20): KGM, GRM, LTR, MLT, C62; koli XCT, palet XPX",
    },
    {
      name: "symbol",
      label: "Sembol",
      type: "text",
      description: "kg, g, L, mL; adet, koli gibi birimlerde boş",
    },
  ],
};

export const warehouseConfig: EntityConfig = {
  endpoint: "warehouses",
  codeType: "masterdata.warehouse",
  title: "Depolar",
  singular: "Depo",
  section: CARDS,
  title_of: codeName,
  fields: [code, name],
};

export const locationConfig: EntityConfig = {
  endpoint: "locations",
  codeType: "masterdata.location",
  title: "Lokasyonlar",
  singular: "Lokasyon",
  section: CARDS,
  title_of: codeName,
  subtitle_of: (row) => join(row.warehouse_code, row.location_type_display),
  fields: [
    {
      name: "warehouse",
      label: "Depo",
      type: "relation",
      required: true,
      relation: { endpoint: "warehouses", display: "warehouse_code" },
    },
    code,
    name,
    {
      name: "location_type",
      label: "Tür",
      type: "select",
      required: true,
      options: LOCATION_TYPES,
      description: "Tanklar da birer lokasyondur (üretilen ürün tankta durur)",
    },
  ],
  defaults: { location_type: "STORAGE" },
  filter: { field: "location_type", label: "Tüm türler", options: LOCATION_TYPES },
};

export const equipmentConfig: EntityConfig = {
  endpoint: "equipment",
  codeType: "masterdata.equipment",
  codeTypeField: "equipment_type",
  title: "Ekipmanlar",
  singular: "Ekipman",
  section: CARDS,
  title_of: codeName,
  subtitle_of: (row) =>
    join(
      row.equipment_type_display,
      row.capacity ? `${formatQuantity(str(row.capacity))} ${str(row.capacity_unit_code)}` : "",
      row.location_code,
    ),
  fields: [
    code,
    name,
    {
      name: "equipment_type",
      label: "Tür",
      type: "select",
      required: true,
      options: EQUIPMENT_TYPES,
    },
    {
      name: "location",
      label: "Lokasyon",
      type: "relation",
      relation: { endpoint: "locations", display: "location_code" },
      description: "Tanklar için zorunlu; “Tank” türünde lokasyon seçin",
    },
    { name: "capacity", label: "Kapasite", type: "decimal" },
    {
      name: "capacity_unit",
      label: "Kapasite birimi",
      type: "relation",
      relation: { ...unitRelation, display: "capacity_unit_code" },
    },
  ],
  defaults: { equipment_type: "MIXING_TANK" },
  filter: { field: "equipment_type", label: "Tüm türler", options: EQUIPMENT_TYPES },
};

const partnerFields: FieldDef[] = [
  code,
  { name: "name", label: "Ünvan", type: "text", required: true },
  { name: "tax_office", label: "Vergi dairesi", type: "text" },
  { name: "tax_number", label: "Vergi no / TCKN", type: "text" },
  { name: "phone", label: "Telefon", type: "text" },
  { name: "email", label: "E-posta", type: "email" },
  { name: "contact_person", label: "Yetkili kişi", type: "text" },
  {
    name: "country_code",
    label: "Ülke",
    type: "text",
    required: true,
    description: "ISO 3166-1 ülke kodu (TR, DE, IQ …)",
  },
  { name: "address", label: "Adres", type: "textarea" },
  {
    name: "payment_term_days",
    label: "Vade (gün)",
    type: "integer",
    description: "Boş bırakılırsa peşin; cari hesapta vade ve yaşlandırma bundan hesaplanır",
  },
  {
    name: "vat_exempt",
    label: "KDV muaf",
    type: "checkbox",
    description: "İhracat müşterisi / ithalat tedarikçisi: cariye KDV'siz yazılır",
  },
];

const partnerSubtitle = (row: MasterRecord) =>
  join(row.tax_number, row.phone, row.contact_person, row.country_code);

export const supplierConfig: EntityConfig = {
  endpoint: "suppliers",
  codeType: "masterdata.supplier",
  title: "Tedarikçiler",
  singular: "Tedarikçi",
  section: CARDS,
  title_of: codeName,
  subtitle_of: partnerSubtitle,
  fields: partnerFields,
  defaults: { country_code: "TR" },
};

export const customerConfig: EntityConfig = {
  endpoint: "customers",
  codeType: "masterdata.customer",
  title: "Müşteriler",
  singular: "Müşteri",
  section: CARDS,
  title_of: codeName,
  subtitle_of: partnerSubtitle,
  fields: [
    ...partnerFields,
    {
      name: "min_remaining_shelf_life_days",
      label: "Asgari kalan raf ömrü (gün)",
      type: "integer",
      description: "Boş bırakılırsa şart yok (zincir marketler genelde 180 gün ister)",
    },
  ],
  defaults: { country_code: "TR" },
};

export const printerConfig: EntityConfig = {
  endpoint: "printers",
  codeType: "masterdata.printer",
  title: "Yazıcılar",
  singular: "Yazıcı",
  section: REFERENCE,
  title_of: codeName,
  subtitle_of: (row) =>
    join(`${str(row.host)}:${str(row.port)}`, `${str(row.dpi)} dpi`, row.location_code),
  fields: [
    code,
    name,
    {
      name: "host",
      label: "IP adresi",
      type: "text",
      required: true,
      description: "Zebra yazıcının ağ adresi (ör. 192.168.1.50)",
    },
    { name: "port", label: "Port", type: "integer", required: true },
    {
      name: "dpi",
      label: "Çözünürlük (dpi)",
      type: "select",
      required: true,
      options: [
        { value: "203", label: "203 dpi" },
        { value: "300", label: "300 dpi" },
        { value: "600", label: "600 dpi" },
      ],
    },
    {
      name: "location",
      label: "Lokasyon",
      type: "relation",
      relation: { endpoint: "locations", display: "location_code" },
    },
    { name: "note", label: "Not", type: "textarea" },
  ],
  defaults: { port: "9100", dpi: "203" },
};

/** Menüdeki sıra (web sekmeleriyle aynı). */
export const ENTITIES: Record<MasterEndpoint, EntityConfig> = {
  materials: materialConfig,
  suppliers: supplierConfig,
  customers: customerConfig,
  warehouses: warehouseConfig,
  locations: locationConfig,
  equipment: equipmentConfig,
  categories: categoryConfig,
  conversions: conversionConfig,
  units: unitConfig,
  printers: printerConfig,
};

/** "12.5000" → "12.5" (formda gereksiz sıfırlar gösterilmez). */
export function trimDecimal(value: string): string {
  if (!value.includes(".")) return value;
  return value.replace(/0+$/, "").replace(/\.$/, "");
}

/** "1.234,5" ya da "1,05" → "1234.5" / "1.05" (API biçimi). */
export function normalizeDecimal(value: string): string {
  const text = value.trim().replace(/\s/g, "");
  if (text.includes(",") && text.includes(".")) return text.replace(/\./g, "").replace(",", ".");
  return text.replace(",", ".");
}

/** Ondalığın sayı olarak eşitlik anahtarı ("12", "12,0", "12.000" → "12"); sayı değilse null. */
export function decimalKey(value: string): string | null {
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(normalizeDecimal(value));
  if (!match || !(match[2] || match[3])) return null;
  const whole = match[2].replace(/^0+/, "") || "0";
  const fraction = (match[3] ?? "").replace(/0+$/, "");
  const number = fraction ? `${whole}.${fraction}` : whole;
  return match[1] === "-" && number !== "0" ? `-${number}` : number;
}

/** Kayıttan form değerleri (yeni kayıtta varsayılanlar). */
export function toFormValues(
  fields: readonly FieldDef[],
  record: MasterRecord | null,
  defaults: FormValues = {},
): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    const raw = record ? record[field.name] : defaults[field.name];
    if (field.type === "checkbox") {
      values[field.name] = typeof raw === "boolean" ? raw : Boolean(defaults[field.name] ?? false);
    } else if (raw === null || raw === undefined) {
      values[field.name] = "";
    } else if (field.type === "decimal") {
      values[field.name] = trimDecimal(String(raw));
    } else {
      values[field.name] = String(raw);
    }
  }
  return values;
}

/** Form değerlerinden API gövdesi: boş isteğe bağlı alanlar null olur. */
export function toPayload(
  fields: readonly FieldDef[],
  values: FormValues,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.name];
    if (field.type === "checkbox") {
      payload[field.name] = Boolean(value);
      continue;
    }
    const text = typeof value === "string" ? value.trim() : "";
    if (field.type === "decimal") payload[field.name] = text ? normalizeDecimal(text) : null;
    else if (field.type === "integer" || field.type === "relation")
      payload[field.name] = text ? Number(text) : null;
    else payload[field.name] = text;
  }
  return payload;
}

/** Zorunlu alan, tam sayı ve ondalık denetimi: alan adı → mesaj. */
export function validate(fields: readonly FieldDef[], values: FormValues, skip: Set<string>) {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (skip.has(field.name) || field.type === "checkbox") continue;
    const text = String(values[field.name] ?? "").trim();
    if (!text) {
      if (field.required) errors[field.name] = "Bu alan zorunlu.";
    } else if (field.type === "integer" && !/^-?\d+$/.test(text)) {
      errors[field.name] = "Tam sayı girin.";
    } else if (field.type === "decimal" && decimalKey(text) === null) {
      errors[field.name] = "Sayı girin.";
    }
  }
  return errors;
}
