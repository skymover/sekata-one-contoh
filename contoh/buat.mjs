// Menanam data palsu ke template.html -> jadi/index.html.   node contoh/buat.mjs
import fs from "node:fs"; import path from "node:path"; import { gzipSync } from "node:zlib";
import { ASOF, buat } from "./data.mjs"; import { TUTUP } from "./tutup.mjs";
const di = import.meta.dirname;
let html = fs.readFileSync(path.join(di, "template.html"), "utf8");
for (const [nama, isi] of Object.entries(buat())) {
  const pat = new RegExp(`(<script type="application/octet-stream" id="d-${nama}")[^>]*>[^<]*</script>`);
  if (!pat.test(html)) throw new Error("Tempat data tidak ketemu: " + nama);
  html = html.replace(pat, (_, a) => `${a} data-ver="${ASOF}">${gzipSync(JSON.stringify(isi), { level: 9 }).toString("base64")}</script>`);
}
const pita = `<div role="note" style="position:relative;z-index:50;padding:8px 16px;background:#3a3a3c;color:#fff;font:14px/1.4 Lato,sans-serif;text-align:center">Contoh untuk uji coba. Semua nama dan angka di sini palsu. Ditutup ${new Date(TUTUP).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}. <a href="https://github.com/skymover/sekata-one-contoh#readme" style="color:#fff;text-decoration:underline">Penjelasan dan cara memberi masukan</a></div>`;
html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"></head><body>\n${pita}\n${html}\n</body></html>`;
fs.mkdirSync(path.join(di, "jadi"), { recursive: true });
fs.writeFileSync(path.join(di, "jadi/index.html"), html);
console.log(`contoh/jadi/index.html: ${Math.round(html.length / 1024)} KB, data per ${ASOF}`);
