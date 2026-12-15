// Sunucudan gelen dosyayı (Excel / PDF) önbelleğe yazar ve Android paylaşım penceresini açar:
// kullanıcı dosyayı bir uygulamada açar, kaydeder ya da gönderir. Önbellek sistemce temizlenir.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { FileResponse } from "./api/client";
import { ApiError } from "./api/client";
import { t } from "./strings";

/** Dosya adındaki yol ve denetim karakterleri atılır. */
function safeName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  return cleaned || "dosya";
}

export async function shareFile(result: Extract<FileResponse, { kind: "file" }>): Promise<string> {
  const name = safeName(result.fileName);
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(new Uint8Array(result.bytes));
  if (!(await Sharing.isAvailableAsync())) throw new ApiError(0, "no_share", t.files.noShare);
  await Sharing.shareAsync(file.uri, {
    mimeType: result.contentType || undefined,
    dialogTitle: name,
  });
  return name;
}

/** Cihazdan tek dosya seçtirir (sistem seçicisi); vazgeçilirse null. */
export async function pickFile(mimeTypes: string[]): Promise<{
  uri: string;
  name: string;
  type: string;
  size: number;
} | null> {
  const picked = await File.pickFileAsync({ mimeTypes });
  if (picked.canceled) return null;
  const file = picked.result;
  return {
    uri: file.uri,
    name: file.name,
    type: file.type || "application/octet-stream",
    size: file.size,
  };
}
