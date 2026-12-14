// Sayfalı liste: ilk sayfa yüklenir, "Daha fazla" sonraki sayfayı ekler. `fetchPage` değişince
// (süzgeç) liste baştan yüklenir; `fetchPage` kararlı bir başvuru olmalı (useCallback).
import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, isUnauthenticated } from "./api/client";
import type { Paginated } from "./api/types";

export interface Paged<T> {
  rows: T[];
  count: number;
  loading: boolean;
  loaded: boolean;
  error: string;
  hasMore: boolean;
  more: () => void;
  reload: () => void;
}

export function usePaged<T>(
  fetchPage: (page: number) => Promise<Paginated<T>>,
  onSessionLost: (error: unknown) => void,
): Paged<T> {
  const [rows, setRows] = useState<T[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const seq = useRef(0);

  const load = useCallback(
    (target: number) => {
      const mine = ++seq.current;
      setLoading(true);
      fetchPage(target)
        .then((data) => {
          if (mine !== seq.current) return;
          setRows((current) => (target === 1 ? data.results : [...current, ...data.results]));
          setCount(data.count);
          setHasMore(Boolean(data.next));
          setPage(target);
          setError("");
          setLoaded(true);
        })
        .catch((err: unknown) => {
          if (mine !== seq.current) return;
          if (isUnauthenticated(err)) onSessionLost(err);
          else setError(errorMessage(err));
        })
        .finally(() => {
          if (mine === seq.current) setLoading(false);
        });
    },
    [fetchPage, onSessionLost],
  );

  useEffect(() => {
    // İstek gönderilir; durum yanıt gelince (eşzamansız) güncellenir.
    const timer = setTimeout(() => load(1), 0);
    return () => clearTimeout(timer);
  }, [load]);

  return {
    rows,
    count,
    loading,
    loaded,
    error,
    hasMore,
    more: () => load(page + 1),
    reload: () => load(1),
  };
}
