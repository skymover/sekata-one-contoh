// Menyusun tabel untuk AI dari dataset halaman Analisis, dengan aturan hitung yang SAMA dengan template.html (rebuildDerived):
// penjualan = SO Accurate + MP/SKL "Jadi"; penawaran = tanpa revisi, tanpa yang diganti (kelompok revisi/ganti nama), tender dihitung satu.
export type Baris = Record<string, unknown>;
export type Dataset = Record<"so" | "quo" | "ro" | "so_lines" | "drafts" | "luar_accurate", Baris[]>;
export type Kelompok = { label: string; quos: string[]; nama: string; diubah: string };
export type Tabel = Record<string, Baris[]>;

const t = (v: unknown) => (v == null ? "" : String(v));
const n = (v: unknown) => Number(v) || 0;
const SALES: Record<string, string> = { ES: "Joint ES", RES: "Joint ES", VLES: "Joint ES", RY: "Raka", VL: "Dimas", VS: "Sinta", VN: "Sinta" };
const seri = (no: unknown) => /QUO\/([A-Z]+-[A-Z]+)\//.exec(t(no))?.[1] ?? "";
const salesDari = (s: string) => SALES[s.split("-")[1]] ?? "";
const BULAN = ["jan", "feb", "mar", "apr", "mei", "jun", "jul", "agu", "sep", "okt", "nov", "des"], INGGRIS: Record<string, string> = { may: "mei", aug: "agu", oct: "okt", dec: "des" };
/** "21 Des 26" (tampilan di sheet) -> "2026-12-21"; selain itu null. */
export const tglIso = (v: unknown) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(t(v).trim())) return t(v).trim();
  const m = /^(\d{1,2}) ([A-Za-z]{3})\w* (\d{2}|\d{4})$/.exec(t(v).trim()), k = m ? m[2].toLowerCase() : "", b = BULAN.indexOf(INGGRIS[k] ?? k);
  return m && b >= 0 ? `${m[3].length === 2 ? "20" + m[3] : m[3]}-${String(b + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};
/** "(tanpa consultant)" dan sejenisnya = teks pengganti di halaman, bukan nama. */
const kosong = (v: unknown) => { const s = t(v).trim(); return !s || /^\((tanpa|belum) [^)]*\)$/i.test(s) ? null : s; };

export function susunTabel(d: Dataset, kelompok: Kelompok[], crm: Baris[], target: string[][]): Tabel {
  const luar = d.luar_accurate.map((r) => ({ ...r, no: t(r.no) || t(r.id) }) as Baris);
  const luarHitung = luar.filter((r) => ["Jadi", "Tidak jadi", "Terbuka"].includes(t(r.status)));

  const penjualan = [
    ...d.so.map((r) => ({
      no: r.no, tgl: r.tgl, tahun: r.tahun, bulan: r.bulan, company: r.company, sales: r.sales, klien: r.klien, deskripsi: r.deskripsi, isi: r.isi, consultant: kosong(r.consultant),
      client_type: kosong(r.client_type), project_type: kosong(r.project_type), segmen: kosong(r.segmen), kategori_utama: r.kategori, nilai: n(r.nilai), jo: kosong(r.jo),
      jumlah_ro: r.jumlah_ro, ro_pertama: r.ro_pertama, tgl_dp: r.tgl_dp, tgl_pelunasan: r.tgl_pelunasan, hari_ke_pelunasan: r.hari_ke_pelunasan, kurang: kosong(r.cek),
    })),
    ...luar.filter((r) => r.status === "Jadi").map((r) => ({
      no: r.no, tgl: r.tgl, tahun: r.tahun, bulan: n(t(r.tgl).slice(5, 7)), company: r.sumber, sales: salesDari(seri(r.no)), klien: r.klien, deskripsi: r.proyek, isi: r.produk,
      consultant: kosong(r.consultant), project_type: kosong(r.project_type), segmen: kosong(r.segmen), kategori_utama: r.kategori || r.produk || "Lain-lain", nilai: n(r.nilai),
    })),
  ];

  // Kelompok yang disimpan user: terbaru dulu, satu QUO hanya milik satu kelompok.
  type Q = Baris & { no: string; status: string; nilai: number; tgl: string };
  const semua: Q[] = [
    ...d.quo.map((r) => ({
      no: t(r.no), tgl: t(r.tgl), tahun: r.tahun, bulan: r.bulan, company: seri(r.no).split("-")[0], sales: t(r.sales) || salesDari(seri(r.no)), klien: r.klien, deskripsi: r.deskripsi,
      consultant: kosong(r.consultant), project_type: kosong(r.project_type), segmen: kosong(r.segmen), kategori_utama: r.kategori, nilai: n(r.nilai), status: t(r.status),
    })),
    ...luar.map((r) => ({
      no: t(r.no), tgl: t(r.tgl), tahun: r.tahun, bulan: n(t(r.tgl).slice(5, 7)), company: r.sumber, sales: salesDari(seri(r.no)), klien: r.klien, deskripsi: r.proyek,
      consultant: kosong(r.consultant), project_type: kosong(r.project_type), segmen: kosong(r.segmen), kategori_utama: r.kategori || r.produk, nilai: n(r.nilai),
      status: r.status === "Jadi" ? "Jadi SO" : t(r.status),
    })),
  ];
  const perNo = new Map(semua.map((q) => [q.no, q])), alasan = new Map<string, string>(), sudah = new Set<string>();
  const urut = [...kelompok].sort((a, b) => Number(a.label === "bukan") - Number(b.label === "bukan") || b.diubah.localeCompare(a.diubah));
  for (const k of urut) {
    const nos = [...new Set(k.quos.map((x) => x.trim()))].filter((x) => x && !sudah.has(x));
    nos.forEach((x) => sudah.add(x));
    const ada = nos.flatMap((x) => perNo.get(x) ?? []).sort((a, b) => a.tgl.localeCompare(b.tgl) || a.no.localeCompare(b.no));
    if (!ada.length) continue;
    const jadi = ada.filter((q) => q.status === "Jadi SO"), nilai = (a: Q, b: Q) => b.nilai - a.nilai;
    if (k.label === "tender") {
      const utama = [...jadi].sort(nilai)[0] ?? ada.filter((q) => q.status === "Terbuka").sort(nilai)[0] ?? [...ada].sort(nilai)[0];
      for (const q of ada) if (q !== utama && q.status !== "Jadi SO") alasan.set(q.no, `tender yang sama dengan ${utama.no}`);
    } else if (k.label === "ganti_nama" || k.label === "revisi") {
      const utama = [...jadi].sort((a, b) => b.tgl.localeCompare(a.tgl) || nilai(a, b))[0] ?? [...ada].sort((a, b) => b.tgl.localeCompare(a.tgl) || b.no.localeCompare(a.no))[0];
      for (const q of ada) if (q !== utama) alasan.set(q.no, `diganti oleh ${utama.no}`);
    }
  }
  const aktifLuar = new Set(luarHitung.map((r) => t(r.no))), dariLuar = new Set(luar.map((r) => t(r.no)));
  for (const q of semua) if (!alasan.has(q.no) && (dariLuar.has(q.no) ? !aktifLuar.has(q.no) : q.status === "Revisi (tidak dihitung)")) alasan.set(q.no, q.status);

  const soPerNo = new Map(d.so.map((r) => [r.no, r]));
  const barisPenjualan = [
    ...d.so_lines.map((r) => {
      const p = soPerNo.get(r.no);
      return {
        no: r.no, tgl: r.tgl, tahun: r.tahun, klien: r.klien, company: p?.company ?? seri(r.no).split("-")[0], sales: p?.sales ?? salesDari(seri(r.no)), consultant: kosong(p?.consultant),
        item: r.item, produk: r.produk, kategori: r.kategori, motif: kosong(r.motif), bahan: kosong(r.bahan), area: kosong(r.area), qty: n(r.qty), satuan: r.satuan,
        harga_list: n(r.harga_list), diskon_pct: n(r.diskon_pct), nilai_bersih: n(r.nilai_bersih), catatan: kosong(r.catatan),
      };
    }),
    ...luar.filter((r) => r.status === "Jadi").flatMap((r) => {
      const dasar = { no: r.no, tgl: r.tgl, tahun: r.tahun, klien: r.klien, company: r.sumber, sales: salesDari(seri(r.no)), consultant: kosong(r.consultant), area: kosong(r.proyek) };
      const kat = t(r.kategori) || t(r.produk) || "Lain-lain", isi = Array.isArray(r.baris) ? (r.baris as unknown[][]) : [];
      if (!isi.length) return [{ ...dasar, item: t(r.produk) || kat, produk: t(r.produk) || kat, kategori: kat, qty: 1, satuan: "LS", harga_list: n(r.nilai), diskon_pct: 0, nilai_bersih: n(r.nilai) }];
      return isi.map((b) => ({
        ...dasar, item: t(b[0]), produk: t(b[10]) || t(b[0]), kategori: t(b[1]) || kat, motif: kosong(b[7]), bahan: kosong(b[8]), satuan: t(b[3]), qty: n(b[2]),
        harga_list: n(b[4]), diskon_pct: n(b[5]), nilai_bersih: n(b[6]),
      }));
    }),
  ];
  // Penawaran yang jadi SO tidak punya baris sendiri di dataset (halaman memakai baris SO-nya, nomornya sama); MP/SKL punya bentuk lain.
  const barisSo = new Map<string, Baris[]>();
  for (const l of d.so_lines) barisSo.set(t(l.no), [...(barisSo.get(t(l.no)) ?? []), l]);
  const barisPenawaran = [...d.quo.map((q) => ({ no: q.no, baris: Array.isArray(q.baris) && q.baris.length ? (q.baris as Baris[]) : (barisSo.get(t(q.no)) ?? []) })),
    ...luar.map((r) => ({ no: r.no, baris: (Array.isArray(r.baris) ? (r.baris as unknown[][]) : []).map((b): Baris => ({ item: t(b[0]), produk: t(b[10]) || t(b[0]), kategori: t(b[1]) || r.kategori, qty: b[2], satuan: b[3], harga_list: b[4], diskon_pct: b[5], nilai_bersih: b[6], motif: b[7], bahan: b[8] })) })),
  ].flatMap((q) => q.baris.map((b) => ({
    no: q.no, item: b.item, produk: b.produk ?? b.item, kategori: b.kategori, motif: b.motif, bahan: b.bahan, area: b.area, qty: n(b.qty), satuan: b.satuan,
    harga_list: n(b.harga_list), diskon_pct: n(b.diskon_pct), nilai_bersih: n(b.nilai_bersih), catatan: b.catatan,
  })));

  return {
    penjualan, baris_penjualan: barisPenjualan,
    penawaran: semua.filter((q) => !alasan.has(q.no)),
    penawaran_tidak_dihitung: semua.filter((q) => alasan.has(q.no)).map((q) => ({ ...q, alasan: alasan.get(q.no) })),
    baris_penawaran: barisPenawaran,
    ro: d.ro.map((r) => ({ no: r.no, tgl: r.tgl, tahun: r.tahun, jenis: r.jenis, keterangan: r.keterangan, quo: kosong(r.quo), jo: kosong(r.jo), punya_so: r.punya_so ? 1 : 0 })),
    baris_ro: d.ro.flatMap((r) => (Array.isArray(r.baris) ? (r.baris as Baris[]) : []).map((b) => ({ no: r.no, item: b.item, qty: n(b.qty), satuan: b.satuan, catatan: b.catatan }))),
    cek_harga: d.drafts.map((r) => ({
      tgl: r.tgl, klien: r.klien, consultant: kosong(r.consultant), lokasi: r.lokasi, marketing: r.marketing, company: r.company, nilai: n(r.nilai), hasil: r.hasil, quo_cocok: kosong(r.quo_cocok), proyek: kosong(r.proyek),
    })),
    // Tanpa kolom kontak: nomor telepon klien tidak dikirim ke layanan AI.
    crm: crm.map((r) => ({
      quo_no: r.quo_no, nama_client: r.nama_client, nama_project: r.nama_project, client_status: kosong(r.client_status), client_type: kosong(r.client_type), consultant: kosong(r.consultant),
      source: kosong(r.source), leads_status: kosong(r.leads_status), quo_status: kosong(r.quo_status), termin: kosong(r.termin), closed: r.closed ? 1 : 0,
      last_follow_up: tglIso(r.last_follow_up),
    })),
    target: target.slice(1).filter((r) => r[0]).map((r) => ({ tahun: n(r[0]), bulan: n(r[1]), pic: r[2], segmen: r[3], target: n(t(r[4]).replace(/[^\d]/g, "")) })),
  };
}
