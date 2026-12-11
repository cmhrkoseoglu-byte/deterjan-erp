import { api } from "./client";
import type { AppNotification, Paginated, Task } from "./types";

/** Bana ya da rollerime açık görevler (web'deki "Görevlerim"). */
export function fetchMyOpenTasks(pageSize = 20, page = 1): Promise<Paginated<Task>> {
  return api.get<Paginated<Task>>("/workflow/tasks/", {
    mine: true,
    open: true,
    page_size: pageSize,
    page,
  });
}

export async function fetchUnreadCount(): Promise<number> {
  const data = await api.get<{ count: number }>("/workflow/notifications/unread-count/");
  return data.count;
}

/** Görevi üstlenir (OPEN → IN_PROGRESS). Yetki ve durum sunucuda denetlenir. */
export function claimTask(id: number): Promise<Task> {
  return api.post<Task>(`/workflow/tasks/${id}/claim/`);
}

/** Görevi tamamlar; not isteğe bağlıdır. */
export function completeTask(id: number, note = ""): Promise<Task> {
  return api.post<Task>(`/workflow/tasks/${id}/complete/`, { note });
}

export function fetchNotifications(params: {
  unread?: boolean;
  page?: number;
  page_size?: number;
}): Promise<Paginated<AppNotification>> {
  return api.get<Paginated<AppNotification>>("/workflow/notifications/", params);
}

/** `ids` verilmezse tüm bildirimler okundu işaretlenir. */
export async function markNotificationsRead(ids?: number[]): Promise<number> {
  const data = await api.post<{ updated: number }>(
    "/workflow/notifications/mark-read/",
    ids ? { ids } : { all: true },
  );
  return data.updated;
}
