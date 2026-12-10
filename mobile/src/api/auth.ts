import { api } from "./client";
import type { CurrentUser } from "./types";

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
