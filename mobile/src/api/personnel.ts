// /api/v1/personnel/* (personel kartları ve özlük belgeleri). Kişisel veri (docs/KVKK.md). Kart
// silinmez: işten ayrılış `terminate`, yeniden işe başlama `reinstate`; belge `remove` ile
// kaldırılır. Tipler web'deki frontend/src/api/personnel.ts ile aynıdır.
import { api, type FileResponse } from "./client";
import type { Paginated } from "./types";

export interface LinkedUser {
  id: number;
  username: string;
  full_name: string;
  is_active: boolean;
}

export type EducationLevel =
  "PRIMARY" | "MIDDLE" | "HIGH_SCHOOL" | "ASSOCIATE" | "BACHELOR" | "MASTER" | "DOCTORATE";

export interface Employee {
  id: number;
  employee_no: string;
  full_name: string;
  department: string;
  title: string;
  hire_date: string | null;
  termination_date: string | null;
  phone: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  national_id: string;
  birth_date: string | null;
  birth_place: string;
  education_level: EducationLevel | "";
  education_level_display: string;
  school: string;
  field_of_study: string;
  graduation_year: number | null;
  payroll_external: boolean;
  bes_enrolled: boolean;
  user: number | null;
  user_info: LinkedUser | null;
  is_active: boolean;
  payroll_external_records?: string[];
  payroll_external_kept?: string[];
}

export type EmployeeInput = Pick<
  Employee,
  | "employee_no"
  | "full_name"
  | "department"
  | "title"
  | "hire_date"
  | "phone"
  | "emergency_contact_name"
  | "emergency_contact_phone"
  | "national_id"
  | "birth_date"
  | "birth_place"
  | "education_level"
  | "school"
  | "field_of_study"
  | "graduation_year"
  | "payroll_external"
  | "bes_enrolled"
  | "user"
>;

export type DocumentKind = "ID_COPY" | "PAYROLL" | "CONTRACT" | "DIPLOMA";

export interface EmployeeDocument {
  id: number;
  employee: number;
  kind: DocumentKind;
  kind_display: string;
  original_name: string;
  size: number;
  mime_type: string;
  period: string | null;
  valid_from: string | null;
  valid_until: string | null;
  note: string;
  uploaded_by_name: string | null;
  created_at: string;
  download_url: string;
}

export interface AuditEntry {
  id: number;
  timestamp: string;
  actor_name: string;
  action_label: string;
  changes: Record<string, [unknown, unknown]>;
  note: string;
}

/** Yüklenecek dosya: cihazdaki adresi, adı ve türü (React Native FormData biçimi). */
export interface UploadFile {
  uri: string;
  name: string;
  type: string;
  size: number;
}

export function listEmployees(params: {
  page: number;
  search?: string;
  department?: string;
  is_active?: boolean;
}): Promise<Paginated<Employee>> {
  return api.get("/personnel/employees/", { ...params, page_size: 50 });
}

export function getEmployee(id: number): Promise<Employee> {
  return api.get(`/personnel/employees/${id}/`);
}

export function saveEmployee(id: number | null, input: EmployeeInput): Promise<Employee> {
  return id
    ? api.patch(`/personnel/employees/${id}/`, input)
    : api.post("/personnel/employees/", input);
}

export function terminateEmployee(
  id: number,
  terminationDate: string,
  note: string,
  removeAttendance: boolean,
): Promise<Employee> {
  return api.post(`/personnel/employees/${id}/terminate/`, {
    termination_date: terminationDate,
    note,
    remove_attendance: removeAttendance,
  });
}

export function reinstateEmployee(id: number): Promise<Employee> {
  return api.post(`/personnel/employees/${id}/reinstate/`);
}

export function employeeHistory(id: number): Promise<AuditEntry[]> {
  return api.get(`/personnel/employees/${id}/history/`);
}

export function listDocuments(employeeId: number): Promise<EmployeeDocument[]> {
  return api.get("/personnel/documents/", { employee: employeeId });
}

export function uploadDocument(
  employeeId: number,
  input: {
    kind: DocumentKind;
    file: UploadFile;
    period?: string;
    valid_from?: string;
    valid_until?: string;
    note?: string;
  },
): Promise<EmployeeDocument> {
  const form = new FormData();
  form.append("employee", String(employeeId));
  form.append("kind", input.kind);
  // React Native FormData dosyayı { uri, name, type } nesnesiyle alır.
  form.append("file", {
    uri: input.file.uri,
    name: input.file.name,
    type: input.file.type,
  } as unknown as Blob);
  if (input.period) form.append("period", input.period);
  if (input.valid_from) form.append("valid_from", input.valid_from);
  if (input.valid_until) form.append("valid_until", input.valid_until);
  if (input.note) form.append("note", input.note);
  return api.upload("/personnel/documents/", form);
}

export function removeDocument(id: number, reason: string): Promise<EmployeeDocument> {
  return api.post(`/personnel/documents/${id}/remove/`, { reason });
}

/** Belgeyi açar (her açılış kartın geçmişine yazılır). `download_url` /api/v1 ile başlar. */
export function openDocument(document: EmployeeDocument): Promise<FileResponse> {
  return api.file(document.download_url.replace(/^\/api\/v1/, ""), document.original_name);
}

export function listDepartments(): Promise<string[]> {
  return api.get("/personnel/departments/");
}

export function listLinkableUsers(employeeId?: number): Promise<LinkedUser[]> {
  return api.get("/personnel/linkable-users/", { employee: employeeId });
}
