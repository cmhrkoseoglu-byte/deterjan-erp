// Excel / PDF alma: dosya gelirse paylaşım penceresi açılır; sunucu işi arka plana aldıysa (202)
// bilgi verilir. `busy` hangi düğmenin beklediğini söyler.
import { useState } from "react";
import { errorMessage, isUnauthenticated, type FileResponse } from "./api/client";
import { shareFile } from "./files";
import { t } from "./strings";

export function useFileShare(onSessionLost: (error: unknown) => void, jobMessage?: string) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function share(key: string, load: () => Promise<FileResponse>) {
    setBusy(key);
    setMessage("");
    setError("");
    try {
      const result = await load();
      if (result.kind === "file") setMessage(t.files.shared(await shareFile(result)));
      else setMessage(jobMessage ?? t.common.unexpectedError);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }
  return { busy, message, error, share };
}
