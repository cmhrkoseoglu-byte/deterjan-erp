// Web'den üretilen iki dosyayı uygulamaya kopyalar; web'dekiler değişince
// `node scripts/sync-web.mjs` çalıştırılır, testler (help, system) farkı yakalar:
// - yardım kılavuzları (frontend/src/modules/help/guides/*.md) → src/screens/help/guides.generated.ts
// - yetki kataloğu (frontend/src/auth/access.gen.ts) → src/screens/system/access.gen.ts
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "..", "frontend", "src", "modules", "help", "guides");
const index = readFileSync(join(source, "index.ts"), "utf8");
const files = [...index.matchAll(/import (\w+) from "\.\/([\w-]+)\.md\?raw";/g)].map((m) => [
  m[1],
  m[2],
]);
const lines = [
  "// Bu dosya scripts/sync-guides.mjs ile üretilir; elle değiştirmeyin.",
  "export const GUIDE_SOURCES: Record<string, string> = {",
];
for (const [, file] of files) {
  const text = readFileSync(join(source, `${file}.md`), "utf8").replace(/\r\n/g, "\n");
  lines.push(`  ${JSON.stringify(file)}: ${JSON.stringify(text)},`);
}
lines.push("};", "");
writeFileSync(join(root, "src", "screens", "help", "guides.generated.ts"), lines.join("\n"));
console.log(`${files.length} kılavuz yazıldı.`);

const catalog = readFileSync(join(root, "..", "frontend", "src", "auth", "access.gen.ts"), "utf8");
writeFileSync(
  join(root, "src", "screens", "system", "access.gen.ts"),
  catalog.replace(/\r\n/g, "\n"),
);
console.log("Yetki kataloğu yazıldı.");
