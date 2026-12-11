import { api } from "./client";
import type { CurrentUser, OtpSetup, SecurityStatus } from "./types";

export interface LoginPayload {
  username: string;
  password: string;
  /** İki aşamalı doğrulama kodu (6 hane) ya da kurtarma kodu. */
  otp_code?: string;
}

/** `csrftoken` çerezini ayarlatır (204). Uygulama açılışta bir kez çağırır. */
export async function fetchCsrf(): Promise<void> {
  await api.get<void>("/auth/csrf/");
}

export function fetchMe(): Promise<CurrentUser> {
  return api.get<CurrentUser>("/auth/me/");
}

/**
 * Başarılı girişte `me` ile aynı gövde. 400 hata kodları: invalid_credentials, account_locked,
 * otp_required (aynı bilgilerle `otp_code` eklenerek yeniden gönderilir), invalid_otp.
 */
export function login(payload: LoginPayload): Promise<CurrentUser> {
  return api.post<CurrentUser>("/auth/login/", payload);
}

export async function logout(): Promise<void> {
  await api.post<void>("/auth/logout/");
}

export function fetchSecurity(): Promise<SecurityStatus> {
  return api.get<SecurityStatus>("/auth/security/");
}

/** 204; hata kodları wrong_password, weak_password (detail kuralları sayar). Oturum açık kalır. */
export async function changePassword(payload: {
  old_password: string;
  new_password: string;
}): Promise<void> {
  await api.post<void>("/auth/password/", payload);
}

export function startOtpSetup(): Promise<OtpSetup> {
  return api.post<OtpSetup>("/auth/otp/setup/");
}

/** Kurulumu doğrular; tek seferlik gösterilecek kurtarma kodlarını döner. */
export async function confirmOtpSetup(code: string): Promise<string[]> {
  const data = await api.post<{ recovery_codes: string[] }>("/auth/otp/confirm/", { code });
  return data.recovery_codes;
}

/** Rol 2FA istemiyorsa kapatır (şifre ister). */
export async function disableOtp(password: string): Promise<void> {
  await api.post<void>("/auth/otp/disable/", { password });
}
