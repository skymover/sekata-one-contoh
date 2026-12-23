/* Pengganti window.claude saat halaman Analisis dibuka di Sekata One. Disisipkan oleh publish.mjs. */
(() => {
  const IDLE = 33 * 60e3;
  async function api(url, body) {
    let r;
    try {
      r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
    } catch { throw { message: "No connection. Check your internet and try again." }; }
    if (r.status === 401) { location.reload(); throw { message: "Session ended. Log in again." }; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw { message: j.message || "Server error " + r.status + "." };
    return j;
  }
  const quo = {}; // No. QUO per baris CRM, dibaca halaman tepat sebelum menulis; dipakai untuk log.
  // Hemat trafik: datanya sudah ditanam di halaman. Baca daftar versi dulu (~0,5 KB); isi dataset diunduh hanya kalau di
  // database lebih baru. Baris yang dijawab tanpa isi dilewati oleh halaman.
  const VER = /^v\d{8}-\d{4}$/, punya = {};
  let daftar = null;
  async function sudahAda(a) {
    const m = /^Data!A([2-8]):L\1$/.exec(a.range);
    if (!m) return null;
    if (!daftar) {
      daftar = api("/analisis/api/sheets", { op: "baca", sheet: a.spreadsheetId, range: "Data!A1:C11" }).then((j) => j.values);
      const lepas = () => { daftar = null; };
      daftar.then(() => setTimeout(lepas, 5e3), lepas);
    }
    const r = (await daftar.catch(() => []))[m[1] - 1] || [], id = r[0], ver = String(r[1] || "");
    const ada = punya[id] || (document.getElementById("d-" + id) || { dataset: {} }).dataset.sheetVer || "";
    if (VER.test(ver) && VER.test(ada) && ver <= ada) return { payload: { values: [[id, ver]] } };
    if (id) punya[id] = ver;
    return null;
  }
  const mcp = {
    async callTool(_server, name, a) {
      if (name === "get_values") {
        const ada = await sudahAda(a);
        if (ada) return ada;
        const j = await api("/analisis/api/sheets", { op: "baca", sheet: a.spreadsheetId, range: a.range });
        const m = /^CRM!S(\d+)$/.exec(a.range);
        if (m) quo[m[1]] = String((j.values[0] || [])[0] || "");
        return { payload: { values: j.values } };
      }
      if (name === "update_values") {
        const m = /^CRM![A-Z](\d+)$/.exec(a.range);
        await api("/analisis/api/sheets", { op: "tulis", sheet: a.spreadsheetId, range: a.range, values: a.values, ref: m ? quo[m[1]] : "" });
        return { payload: {} };
      }
      throw { message: "Not supported." };
    },
  };
  let kabari = [];
  async function muat() {
    const { docs } = await api("/analisis/api/kelompok");
    const snap = { docs: docs.map(({ id, ...d }) => ({ id, exists: true, data: () => d })), metadata: { fromCache: false } };
    kabari.forEach(([cb]) => cb(snap));
  }
  const ubah = async (body) => { await api("/analisis/api/kelompok", body); await muat(); };
  const db = {
    collection: () => ({
      onSnapshot(cb, err) {
        const x = [cb]; kabari.push(x);
        muat().catch((e) => err && err(e));
        return () => { kabari = kabari.filter((k) => k !== x); };
      },
    }),
    doc: (p) => {
      const id = p.replace(/^kelompok\//, "");
      return { set: (data) => ubah({ op: "simpan", id, data }), delete: () => ubah({ op: "hapus", id }) };
    },
  };
  const downloads = {
    async save({ filename, data }) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data], { type: "text/csv;charset=utf-8" }));
      a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10e3);
    },
  };
  const alat = { mcp, db, downloads, user: { canEdit: async () => true } };
  window.claude = { use: async (n) => alat[n] || null };

  let last = Date.now(), sent = last;
  for (const e of ["pointerdown", "pointermove", "keydown", "scroll"]) addEventListener(e, () => { last = Date.now(); }, { passive: true, capture: true });
  setInterval(async () => {
    // Lama didiamkan: tanya dulu, jangan langsung muat ulang (muat ulang dihitung aktivitas dan memperpanjang "Tetap masuk").
    if (Date.now() - last > IDLE) {
      const c = await fetch("/api/sesi").catch(() => null);
      if (c && c.status === 401) location.reload();
      return;
    }
    if (last <= sent) return;
    sent = Date.now();
    const r = await fetch("/api/sesi", { method: "POST" }).catch(() => null);
    if (r && r.status === 401) location.reload();
  }, 120e3);
})();
