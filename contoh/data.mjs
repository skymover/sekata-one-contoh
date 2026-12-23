// Data palsu untuk halaman contoh. Dibuat dari nol dengan angka acak ber-seed: hasilnya selalu sama, dan tidak ada yang berasal dari data asli.
let s = 20261223;
const acak = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const antara = (a, b) => a + Math.floor(acak() * (b - a + 1));
const pilih = (x) => x[Math.floor(acak() * x.length)];
const bobot = (x) => { let r = acak() * x.reduce((a, [, w]) => a + w, 0); for (const [v, w] of x) if ((r -= w) < 0) return v; return x[0][0]; };
const dua = (n) => String(n).padStart(2, "0"), tiga = (n) => String(n).padStart(3, "0");
export const ASOF = "2026-12-23";
const hari = (tgl, n) => new Date(Date.parse(tgl) + n * 864e5).toISOString().slice(0, 10);
const selisih = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const ROMAWI = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

const ORANG = ["Bpk Aruna", "Ibu Kalista", "Bpk Bramasta", "Ibu Nareswari", "Bpk Tirtayasa", "Ibu Maheswari", "Bpk Candrakara", "Ibu Lituhayu", "Bpk Wiryawan", "Ibu Sekarjati", "Bpk Danadyaksa", "Ibu Prameswari", "Bpk Janitra", "Ibu Anindita", "Bpk Gantari", "Ibu Kirana", "Bpk Abimana", "Ibu Larasati", "Bpk Baskara", "Ibu Wulandari"]
  .map((n) => ({ nama: n + " (contoh)", jenis: "End User", tipe: [["Residential", 9], ["Commercial", 1]] }));
const PT = ["Bangun Cakrawala", "Ruang Senja", "Karya Lintang", "Griya Samudra", "Mitra Angkasa", "Selaras Interior", "Pilar Nusa", "Graha Pelangi", "Sentra Kayu", "Arsa Konstruksi", "Tata Buana", "Cipta Mentari", "Lingkar Bumi", "Prima Teduh"]
  .map((n, i) => ({ nama: `PT Contoh ${n}`, jenis: i % 3 ? "Contractor" : "Designer", tipe: [["Hotel", 4], ["Commercial", 3], ["Office", 3], ["Residential", 2], ["Restaurant", 1], ["Showroom", 1]] }));
const KLIEN = [...ORANG, ...PT, ...PT]; // perusahaan lebih sering memesan
const CONSULTANT = ["Studio Contoh A", "Studio Contoh B", "Studio Contoh C", "Atelier Contoh", "Rupa Contoh", "Garis Contoh", "Denah Contoh"];
const LOKASI = ["Jakarta", "Bandung", "Surabaya", "Bali", "Medan", "Bogor", "Tangerang"];
const PROYEK = { Hotel: ["Hotel Contoh Pantai", "Hotel Contoh Kota", "Resort Contoh Bukit"], Office: ["Kantor Contoh Lantai 8", "Kantor Contoh Selatan"], Commercial: ["Mal Contoh", "Klinik Contoh"], Restaurant: ["Resto Contoh"], Showroom: ["Showroom Contoh"], Residential: ["Rumah Contoh Utara", "Rumah Contoh Barat", "Apartemen Contoh"] };
const AREA = ["Living Room", "Master Bedroom", "Lobby", "Meeting Room", "Corridor", "Dining Room", "Kids Bedroom", "Reception"];
const MOTIF = ["Daun Contoh", "Awan Contoh", "Garis Contoh", "Gunung Contoh", "Ombak Contoh"];
const BAHAN = ["Vinyl Paperbacked", "Vinyl Fabricbacked", "Polyester"];
// [kategori, produk, kode, satuan, harga daftar (karangan), qty min, qty max, bobot]
const BARANG = [
  ["Custom Design/CSD", "CSD Wallpaper On Vinyl", "9000.01", "m²", 700000, 4, 45, 38], ["Sincol", "Sincol", "9000.02", "m'", 150000, 20, 160, 24],
  ["General Wallpaper", "General Wallpaper", "9000.03", "Roll", 900000, 2, 24, 14], ["Sekata Collection", "Sekata Collection Contoh", "9000.04", "m²", 800000, 4, 40, 9],
  ["Natural/Jing Shang (TJS)", "Natural Wallpaper", "9000.05", "m'", 700000, 8, 60, 6], ["Sticker", "Sticker Contoh", "9000.06", "m²", 300000, 3, 30, 3],
  ["Artwork/3D", "Artwork Contoh", "9000.07", "Panel", 5000000, 1, 6, 3], ["Fabric", "Fabric Contoh", "9000.08", "yds", 400000, 5, 40, 3],
].map(([kategori, produk, kode, satuan, harga, a, b, w]) => [{ kategori, produk, kode, satuan, harga, a, b }, w]);
const PASANG = { "m²": 100000, "m'": 50000, Roll: 150000 };
const SERI = [["KMP-ES", 24, "Joint ES"], ["KMP-RY", 18, "Raka"], ["KMP-VL", 17, "Dimas"], ["SKT-ES", 16, "Joint ES"], ["SKT-VL", 14, "Dimas"], ["SKT-RY", 6, "Raka"], ["KMP-VS", 5, "Sinta"]];

function barisBarang(diskon) {
  const x = [], n = antara(1, 4);
  for (let i = 0; i < n; i++) {
    const b = bobot(BARANG), qty = b.satuan === "m²" ? antara(b.a * 100, b.b * 100) / 100 : antara(b.a, b.b), motif = b.kategori === "Sincol" ? "CT-" + antara(101, 140) : pilih(MOTIF), bahan = /CSD|Sekata|Sticker/.test(b.kategori) ? pilih(BAHAN) : "";
    x.push({ item: b.produk, kode: b.kode, produk: b.produk, kategori: b.kategori, motif, bahan, satuan: b.satuan, qty, harga_list: b.harga, diskon_pct: diskon, area: pilih(AREA), catatan: bahan ? `Design : ${motif} | Material : ${bahan}` : `Code : ${motif}` });
  }
  const p = x.find((l) => PASANG[l.satuan]);
  if (p && acak() < 0.7) x.push({ item: "Installation - Contoh", kode: "900001", produk: "Installation - Contoh", kategori: "Installation/Jasa", motif: "", bahan: "", satuan: p.satuan, qty: p.qty, harga_list: PASANG[p.satuan], diskon_pct: 0, area: "Installation", catatan: "" });
  for (const l of x) { l.harga_bersih_per_satuan = l.harga_list * (1 - l.diskon_pct / 100); l.nilai_bersih = Math.round(l.qty * l.harga_bersih_per_satuan); }
  return x;
}
const utama = (baris) => { const t = {}; for (const l of baris) if (l.kategori !== "Installation/Jasa") t[l.kategori] = (t[l.kategori] || 0) + l.nilai_bersih; return Object.entries(t).sort((a, b) => b[1] - a[1])[0][0]; };

export function buat() {
  const quo = [], so = [], so_lines = [], ro = [], drafts = [], draft_lines = [], luar_accurate = [], urut = {}, joUrut = {}, roUrut = {};
  const nomor = (k, wadah) => (wadah[k] = (wadah[k] || 0) + 1);
  const tanggal = [];
  for (let i = 0; i < 380; i++) tanggal.push(hari("2025-01-02", Math.floor(Math.pow(acak(), 0.95) * 719)));
  tanggal.sort();
  for (const t0 of tanggal) {
    const h = new Date(t0).getUTCDay(), tgl = h === 0 ? hari(t0, 1) : h === 6 ? hari(t0, -1) : t0; // hari kerja saja
    const [seri, , sales] = bobot(SERI.map((x) => [x, x[1]])), k = pilih(KLIEN), tipe = bobot(k.tipe), tahun = +tgl.slice(0, 4), bulan = +tgl.slice(5, 7), yymm = tgl.slice(2, 4) + tgl.slice(5, 7);
    const no = `QUO/${seri}/${yymm}-${tiga(nomor(seri + tahun, urut))}`, baris = barisBarang(pilih([0, 5, 10, 10, 15, 15, 20])), nilai = baris.reduce((a, l) => a + l.nilai_bersih, 0), umur = selisih(tgl, ASOF);
    const status = umur < 45 ? bobot([["Terbuka", 6], ["Jadi SO", 4]]) : bobot([["Jadi SO", 60], ["Tidak jadi", 34], ["Revisi (tidak dihitung)", 6]]);
    const proyek = pilih(PROYEK[tipe]), consultant = acak() < 0.72 ? pilih(CONSULTANT) : "(tanpa consultant)", dari = consultant[0] === "(" ? "Kosong di Reporting, Accurate dan draft" : "Reporting";
    const [co, pic] = seri.split("-"), jadi = status === "Jadi SO", jo = jadi ? `${co} JO${yymm.slice(0, 2)} ${pic}-${ROMAWI[bulan]}-${tiga(nomor(pic + tahun, joUrut))}` : "", segmen = tipe === "Residential" ? "Retail" : "Project";
    const umum = { no, tahun, tgl, bulan, seri, sales, klien: k.nama, deskripsi: `${proyek} - ${pilih(AREA)}`, consultant, nilai, kategori: utama(baris), proyek: segmen === "Project" ? proyek : "", project_type: tipe, segmen, pic_joint: pic === "ES" ? pilih(["RES", "VLES"]) : "", jo, consultant_dari: dari };
    const polos = baris.map(({ kode, produk, ...l }) => l);
    quo.push({ ...umum, status, revisi_dari_quo: "", baris: jadi ? null : polos });
    if (!jadi) continue;
    // RO: test print, lalu cetak atau indent
    const punya = [], nRo = umur < 12 ? 0 : antara(1, 3);
    for (let i = 0; i < nRo; i++) {
      const tr = hari(tgl, 3 + i * antara(5, 14)); if (tr > ASOF) break;
      const ry = tr.slice(2, 4) + tr.slice(5, 7), indent = baris.some((l) => /Sincol|Natural|Fabric|General/.test(l.kategori)), jenis = i === 0 && nRo > 1 ? "Test Print" : indent && acak() < 0.6 ? "Indent" : "Cetak Besar";
      const r = { no: `RO/${seri}/${ry}-${tiga(nomor(seri + tr.slice(0, 4), roUrut))}`, tahun: +tr.slice(0, 4), tgl: tr, jenis, keterangan: `${jenis} Proj. ${proyek} | ${no} | ${jo}`, quo: no, punya_so: true, jo,
        baris: baris.filter((l) => l.kategori !== "Installation/Jasa").map((l) => ({ item: l.item, qty: jenis === "Test Print" ? 1 : l.qty, satuan: jenis === "Test Print" ? "PCS" : l.satuan, catatan: l.catatan })) };
      punya.push(r); ro.push(r);
    }
    const lunas = umur > 60 && acak() < 0.8 ? hari(tgl, antara(20, 60)) : "";
    so.push({ ...umum, company: co, isi: baris.map((l) => l.item).join(", "), client_type: k.jenis, status: "Terproses", tgl_dp: hari(tgl, 0), tgl_pelunasan: lunas, hari_ke_pelunasan: lunas ? selisih(tgl, lunas) : null, jumlah_ro: punya.length, ro_pertama: punya[0]?.tgl || "", status_ro: punya.length ? "Sudah ada RO" : "Belum ada RO (masih berjalan)", detail_baris: true, cek: !punya.length && tahun === 2026 ? "RO" : "" });
    for (const l of baris) { const r = punya.at(-1), jasa = l.kategori === "Installation/Jasa"; so_lines.push({ id: "so" + (so_lines.length + 1), no, tahun, tgl, klien: k.nama, ...l, bahan_diisi: false, ro_material: jasa ? "" : l.bahan, ro_kode: "", ro_no: jasa ? "" : r?.no || "", mat_src: jasa ? "" : r ? "RO" : "QUO" }); }
  }
  // Beberapa penawaran punya revisi
  for (const r of quo.filter((q) => q.status.startsWith("Revisi"))) { const g = quo.find((q) => q.seri === r.seri && q.tgl > r.tgl && !q.status.startsWith("Revisi")); if (g) r.revisi_dari_quo = g.no; else r.status = "Tidak jadi"; }
  for (let i = 1; i <= 48; i++) {
    const k = pilih(KLIEN), tgl = hari("2026-01-08", antara(0, 340)), baris = barisBarang(10), hasil = bobot([["Sudah jadi QUO", 4], ["Cek harga / tender (tidak lanjut ke QUO)", 4], ["Belum pasti", 3], ["Duplikat / revisi (tidak dihitung)", 3]]), sheet = `Draft Contoh ${i}`, q = hasil === "Sudah jadi QUO" ? quo.find((x) => x.tgl >= tgl) : null;
    drafts.push({ file: "contoh", sheet, tgl, klien: k.nama, klien_grup: k.nama, consultant: pilih(CONSULTANT), lokasi: pilih(LOKASI), marketing: pilih(["Raka", "Dimas"]), company: "SKT", nilai: baris.reduce((a, l) => a + l.nilai_bersih, 0), hasil: hasil === "Sudah jadi QUO" && !q ? "Belum pasti" : hasil, quo_cocok: q?.no || "", keyakinan: q ? "tinggi" : "", proyek: "", catatan_dedupe: "dipakai" });
    for (const l of baris) draft_lines.push({ id: "dr" + (draft_lines.length + 1), file: "contoh", sheet, bagian: "Wallpaper", item: l.area, baris: "Code", keterangan: l.motif, material: l.bahan || null, kategori: l.kategori, qty: l.qty, satuan: l.satuan, harga: l.harga_list, diskon_pct: l.diskon_pct, nilai: l.nilai_bersih });
  }
  for (let i = 1; i <= 46; i++) {
    const skl = i > 38, tgl = hari("2025-01-10", Math.floor(((i - 1) % 38) * 18.5)), k = pilih(PT), kat = skl ? "Custom Design/CSD" : bobot([["Klinkt", 8], ["Orac Décor", 2]]), qty = antara(2, 30), harga = kat === "Klinkt" ? 1000000 : 500000, nilai = Math.round(qty * harga * 0.9);
    const status = selisih(tgl, ASOF) < 40 ? "Terbuka" : bobot([["Jadi", 6], ["Tidak jadi", 4]]);
    luar_accurate.push({ id: "lu" + i, sumber: skl ? "SKL" : "MP", tahun: +tgl.slice(0, 4), no: `QUO/${skl ? "SKL" : "MP"}-ES/${tgl.slice(2, 4)}${tgl.slice(5, 7)}-${tiga(i)}`, tgl, klien: k.nama, proyek: "Kantor Contoh Selatan", consultant: pilih(CONSULTANT), produk: kat, kategori: kat, nilai, status, asal: "Contoh", bukti: "", revisi: 0, baris: [["Panel contoh", kat, qty, "Lembar", harga, 10, nilai]], project_type: "Office", segmen: "Project", pic_joint: "RES" });
  }
  // Ringkasan minggu ini, dihitung dari data di atas
  const jt = (x) => x.reduce((a, r) => a + r.nilai, 0), S = (a, b) => so.filter((r) => r.tgl >= a && r.tgl <= b), persen = (a, b) => { const p = Math.round((a / b - 1) * 100); return (p < 0 ? "−" : "+") + Math.abs(p) + "%"; };
  const perSales = (x) => Object.entries(Object.groupBy(x, (r) => r.sales)).map(([n, v]) => [n, v.length, jt(v)]), senin = "2026-12-21", ms = S(senin, ASOF), mq = quo.filter((q) => q.tgl >= senin && q.tgl <= ASOF), b0 = S("2026-12-01", ASOF), b1 = S("2026-11-01", "2026-11-30"), b2 = S("2025-12-01", "2025-12-23"), y = S("2026-01-01", ASOF), y1 = S("2025-01-01", "2025-12-23");
  const buka = quo.filter((q) => q.status === "Terbuka"), kalah = quo.filter((q) => q.tahun === 2026 && q.status === "Tidak jadi").length, kartu = (q) => [q.klien, q.deskripsi, q.nilai, selisih(q.tgl, ASOF), q.sales, q.no];
  const laporan = { v: 1, tanggal: ASOF, label: "Sen 21 Des – Rab 23 Des 2026", asof: ASOF,
    minggu: { so_n: ms.length, so_nilai: jt(ms), so_sales: perSales(ms), so_no: ms.map((r) => r.no), quo_no: mq.map((r) => r.no), so_top: [], quo_n: mq.length, quo_nilai: jt(mq), quo_sales: perSales(mq), telat_n: 0, telat_nilai: 0, telat: [] },
    bulan: { nama: "Desember", sampai: 23, n: b0.length, nilai: jt(b0), lalu: jt(b1), vs_lalu: persen(jt(b0), jt(b1)), thn_lalu: jt(b2), vs_thn: persen(jt(b0), jt(b2)) },
    ytd: { n: y.length, nilai: jt(y), n25: y1.length, nilai25: jt(y1), vs: persen(jt(y), jt(y1)), winrate: Math.round((y.length / (y.length + kalah)) * 100), terbuka_n: buka.length, terbuka_nilai: jt(buka) },
    fu: [...buka].sort((a, b) => b.nilai - a.nilai).slice(0, 8).map(kartu), hampir: buka.filter((q) => selisih(q.tgl, ASOF) >= 30).slice(0, 6).map(kartu), otomatis: { isi: { ubah: 0, baru: 0, detail: [] }, langkah: [] }, perlu_jawaban: [], aksi: [], bulanan: null };
  return { so, quo, ro, so_lines, drafts, draft_lines, luar_accurate, laporan };
}
