// Ekran verisi yükleme: yükleniyor / hata / yeniden yükle. Oturum düştüyse (401) giriş ekranına
// dönülür; diğer hatalar Türkçe metin olarak gösterilir. Eski isteğin geç gelen yanıtı yok sayılır
// ve veri yalnız onu getiren `load` hâlâ geçerliyse gösterilir (ör. başka lot seçilince eski ağaç
// görünmez).
import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, isUnauthenticated } from "./api/client";

export interface Loaded<T> {
  data: T | null;
  loading: boolean;
  error: string;
  /** Aynı isteği yeniden gönderir (aşağı çekip yenileme). */
  reload: () => void;
  /** Son yükleme zamanı (pano "… itibarıyla" satırı için). */
  loadedAt: Date | null;
}

interface Outcome<T> {
  load: () => Promise<T>;
  data: T | null;
  error: string;
  at: Date | null;
}

/**
 * `load` kararlı bir başvuru olmalı (useCallback, useMemo ya da modül düzeyinde); değişince yeniden
 * yüklenir. `load` null ise istek gönderilmez (ör. lot seçilmedi). `refreshMs` verilirse veri bu
 * aralıkla yenilenir (panolar dakikada bir).
 */
export function useLoad<T>(
  load: (() => Promise<T>) | null,
  onSessionLost: (error: unknown) => void,
  refreshMs?: number,
): Loaded<T> {
  const [outcome, setOutcome] = useState<Outcome<T> | null>(null);
  const [pending, setPending] = useState(0);
  const seq = useRef(0);

  const fetchNow = useCallback(() => {
    if (!load) return;
    const mine = ++seq.current;
    setPending((n) => n + 1);
    load()
      .then((data) => {
        if (mine === seq.current) setOutcome({ load, data, error: "", at: new Date() });
      })
      .catch((err: unknown) => {
        if (mine !== seq.current) return;
        if (isUnauthenticated(err)) onSessionLost(err);
        else
          setOutcome((prev) => ({
            load,
            data: prev?.load === load ? prev.data : null,
            error: errorMessage(err),
            at: prev?.load === load ? prev.at : null,
          }));
      })
      .finally(() => setPending((n) => n - 1));
  }, [load, onSessionLost]);

  useEffect(() => {
    // İstek gönderilir; durum yanıt gelince (eşzamansız) güncellenir.
    const first = setTimeout(fetchNow, 0);
    const timer = load && refreshMs ? setInterval(fetchNow, refreshMs) : null;
    return () => {
      clearTimeout(first);
      if (timer) clearInterval(timer);
    };
  }, [fetchNow, load, refreshMs]);

  const current = load && outcome?.load === load ? outcome : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? "",
    loading: Boolean(load) && (pending > 0 || !current),
    reload: fetchNow,
    loadedAt: current?.at ?? null,
  };
}
