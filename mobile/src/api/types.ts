// Sunucu yanıt tipleri (frontend/src/api/types.ts ve workflow.ts'nin uygulamada kullanılan kısmı).
export interface CurrentUser {
  id: number;
  username: string;
  full_name: string;
  email: string;
  roles: string[];
  is_superuser: boolean;
  is_admin: boolean;
  access: Readonly<Record<string, string>>;
  account_type: "staff" | "customer_portal" | "supplier_portal";
  otp_enabled: boolean;
  password_change_required: boolean;
  otp_setup_required: boolean;
  field_device?: boolean;
  idle_timeout_seconds?: number;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface UserBrief {
  id: number;
  username: string;
  full_name: string;
}

export interface Task {
  id: number;
  title: string;
  description: string;
  status: "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELLED";
  status_label: string;
  priority: 1 | 2 | 3 | 4;
  priority_label: string;
  due_at: string | null;
  assigned_role: string | null;
  assigned_user: UserBrief | null;
  claimed_by: UserBrief | null;
  related: { model: string; id: number; repr: string } | null;
  created_at: string;
  can_act: boolean;
}
