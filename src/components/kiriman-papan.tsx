"use client";

import { startTransition, useId, useState, useTransition } from "react";
import { hapusKiriman, simpanKiriman } from "@/actions/kiriman";
import { KEPUTUSAN, type Keputusan, type Kiriman, type KirimanIsi, type Saring, cocok, hariIniWib, terlambat } from "@/lib/kiriman";

const SARING: [Saring, string][] = [["semua", "Semua"], ["belum", "Belum ditentukan"], ["dipinjam", "Masih dipinjam"], ["telat", "Terlambat kembali"], ["diberikan", "Diberikan"], ["kembali", "Sudah kembali"]];
const tgl = (s: string) => new Date(s + "T00:00:00Z").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const kosong = (): KirimanIsi => ({ tanggal: hariIniWib(), barang: [{ nama: "", jumlah: 1 }], penerima: "", alamat: "", diminta_oleh: "", cara_kirim: "", no_resi: "", keputusan: "belum", rencana_kembali: null, kembali: null, catatan: "" });
const isiDari = (k: Kiriman): KirimanIsi => { const { id, ...isi } = k; void id; return isi; };

export function KirimanPapan({ data }: { data: Kiriman[] }) {
  const [saring, setSaring] = useState<Saring>("semua"), [cari, setCari] = useState(""), [buka, setBuka] = useState<string | null>(null), [pinjam, setPinjam] = useState(false), hariIni = hariIniWib();
  const bukaKartu = (id: string, p = false) => { setPinjam(p); setBuka(id); };
  const q = cari.trim().toLowerCase();
  const tampil = data.filter((k) => cocok(k, saring, hariIni) && (!q || [k.penerima, k.alamat, k.diminta_oleh, k.no_resi, k.catatan, ...k.barang.map((b) => b.nama)].join(" ").toLowerCase().includes(q)));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-light md:text-3xl">Pengiriman</h1>
        {buka !== "baru" && <button type="button" className="btn-primary" onClick={() => setBuka("baru")}>+ Kiriman baru</button>}
      </div>
      {buka === "baru" && <Formulir id={null} awal={kosong()} tutup={() => setBuka(null)} />}
      {data.length > 0 && (
        <>
          <input type="search" className="input" aria-label="Cari kiriman" placeholder="Cari penerima, barang, atau resi" value={cari} onChange={(e) => setCari(e.target.value)} />
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
            {SARING.map(([k, label]) => {
              const n = data.filter((x) => cocok(x, k, hariIni)).length;
              return (n > 0 || k === saring) && <button key={k} type="button" aria-pressed={saring === k} onClick={() => setSaring(k)} className={`chip shrink-0 ${saring === k ? "border-ink bg-ink text-bg" : "hover:bg-bg"}`}>{label} <span className="tabular-nums">{n}</span></button>;
            })}
          </div>
        </>
      )}
      {tampil.length === 0 ? <p className="card p-8 text-center text-sm text-muted">{data.length ? "Tidak ada yang cocok." : "Belum ada kiriman."}</p> : (
        <ul className="space-y-3">
          {tampil.map((k) => <li key={k.id}>{buka === k.id ? <Formulir id={k.id} awal={{ ...isiDari(k), ...(pinjam && { keputusan: "dipinjam" as const }) }} tutup={() => setBuka(null)} /> : <Kartu k={k} hariIni={hariIni} ubah={() => bukaKartu(k.id)} pinjam={() => bukaKartu(k.id, true)} />}</li>)}
        </ul>
      )}
    </div>
  );
}

function Kartu({ k, hariIni, ubah, pinjam }: { k: Kiriman; hariIni: string; ubah: () => void; pinjam: () => void }) {
  const [sibuk, mulai] = useTransition(), [galat, setGalat] = useState(""), telat = terlambat(k, hariIni);
  const simpan = (x: Partial<KirimanIsi>) => mulai(async () => setGalat((await simpanKiriman(k.id, { ...isiDari(k), ...x })).error ?? ""));
  const status = k.kembali ? `Kembali ${tgl(k.kembali)}` : telat ? `Terlambat, rencana ${tgl(k.rencana_kembali!)}` : k.keputusan === "dipinjam" && k.rencana_kembali ? `Dipinjam sampai ${tgl(k.rencana_kembali)}` : KEPUTUSAN[k.keputusan];
  return (
    <article className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h2 className="min-w-0 font-bold break-words">{k.penerima}</h2>
        <span className={`badge ${telat ? "border-pending text-pending-ink" : k.keputusan === "belum" ? "border-gold-600 text-gold-700" : ""}`}>{status}</span>
      </div>
      <ul className="mt-2 text-sm">{k.barang.map((b, i) => <li key={i} className="break-words"><span className="tabular-nums">{b.jumlah}×</span> {b.nama}</li>)}</ul>
      <p className="mt-2 text-sm break-words text-muted">{[tgl(k.tanggal), k.diminta_oleh && `diminta ${k.diminta_oleh}`, k.cara_kirim, k.no_resi && `resi ${k.no_resi}`].filter(Boolean).join(" · ")}</p>
      {k.alamat && <p className="text-sm break-words text-muted">{k.alamat}</p>}
      {k.catatan && <p className="mt-1 text-sm break-words whitespace-pre-line">{k.catatan}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {k.keputusan === "belum" && <><button type="button" disabled={sibuk} className="btn-ghost" onClick={pinjam}>Dipinjam</button><button type="button" disabled={sibuk} className="btn-ghost" onClick={() => simpan({ keputusan: "diberikan" })}>Diberikan</button></>}
        {k.keputusan === "dipinjam" && !k.kembali && <button type="button" disabled={sibuk} className="btn-primary" onClick={() => { const h = hariIniWib(); simpan({ kembali: h < k.tanggal ? k.tanggal : h }); }}>Sudah kembali</button>}
        <button type="button" disabled={sibuk} className="btn-ghost" onClick={ubah}>Ubah</button>
      </div>
      {galat && <p role="alert" className="mt-2 text-sm text-pending-ink">{galat}</p>}
    </article>
  );
}

function Formulir({ id, awal, tutup }: { id: string | null; awal: KirimanIsi; tutup: () => void }) {
  const [f, setF] = useState(awal), [galat, setGalat] = useState(""), [yakin, setYakin] = useState(false), [sibuk, mulai] = useTransition(), u = useId();
  const isi = (x: Partial<KirimanIsi>) => setF((l) => ({ ...l, ...x }));
  const barang = (i: number, x: Partial<KirimanIsi["barang"][number]>) => isi({ barang: f.barang.map((b, n) => (n === i ? { ...b, ...x } : b)) });
  const jalankan = (kerja: () => Promise<{ error?: string }>) => mulai(async () => { const r = await kerja().catch(() => ({ error: "Tidak ada koneksi. Coba lagi." })); if (r.error) setGalat(r.error); else startTransition(tutup); }); // satu transisi dengan data baru: kartu lama tidak sempat muncul
  const kolom = (k: "penerima" | "alamat" | "diminta_oleh" | "cara_kirim" | "no_resi", label: string, max: number, wajib = false) => (
    <div><label className="label" htmlFor={u + k}>{label}</label><input id={u + k} className="input" maxLength={max} required={wajib} value={f[k]} onChange={(e) => isi({ [k]: e.target.value })} /></div>
  );
  return (
    <form className="card space-y-4 p-4 md:p-5" aria-label={id ? "Ubah kiriman" : "Kiriman baru"} onSubmit={(e) => { e.preventDefault(); jalankan(() => simpanKiriman(id, f)); }}>
      <fieldset className="space-y-2">
        <legend className="label">Barang</legend>
        {f.barang.map((b, i) => (
          <div key={i} className="flex gap-2">
            <input className="input" aria-label={`Nama barang ${i + 1}`} placeholder="Contoh: Katalog Sincol Vol 4" required maxLength={150} value={b.nama} onChange={(e) => barang(i, { nama: e.target.value })} />
            <input className="input w-20! shrink-0 text-center" aria-label={`Jumlah barang ${i + 1}`} type="number" inputMode="numeric" min={1} max={9999} required value={b.jumlah || ""} onChange={(e) => barang(i, { jumlah: Math.trunc(Number(e.target.value)) })} />
            {f.barang.length > 1 && <button type="button" className="btn-ghost shrink-0 px-3" aria-label={`Buang barang ${i + 1}`} onClick={() => isi({ barang: f.barang.filter((_, n) => n !== i) })}>×</button>}
          </div>
        ))}
        {f.barang.length < 30 && <button type="button" className="tap link text-sm" onClick={() => isi({ barang: [...f.barang, { nama: "", jumlah: 1 }] })}>+ Tambah barang</button>}
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        {kolom("penerima", "Penerima", 150, true)}
        <div><label className="label" htmlFor={u + "tgl"}>Tanggal kirim</label><input id={u + "tgl"} type="date" className="input" required value={f.tanggal} onChange={(e) => isi({ tanggal: e.target.value })} /></div>
        <div className="md:col-span-2">{kolom("alamat", "Alamat", 400)}</div>
        {kolom("diminta_oleh", "Diminta oleh", 80)}
        {kolom("cara_kirim", "Dikirim lewat", 80)}
        {kolom("no_resi", "No. resi", 80)}
        <div><label className="label" htmlFor={u + "kep"}>Status barang</label>
          <select id={u + "kep"} className="input" value={f.keputusan} onChange={(e) => isi({ keputusan: e.target.value as Keputusan })}>{Object.entries(KEPUTUSAN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {f.keputusan === "dipinjam" && <>
          <div><label className="label" htmlFor={u + "ren"}>Rencana kembali</label><input id={u + "ren"} type="date" className="input" value={f.rencana_kembali ?? ""} onChange={(e) => isi({ rencana_kembali: e.target.value || null })} /></div>
          <div><label className="label" htmlFor={u + "kem"}>Sudah kembali tanggal</label><input id={u + "kem"} type="date" className="input" min={f.tanggal} value={f.kembali ?? ""} onChange={(e) => isi({ kembali: e.target.value || null })} /></div>
        </>}
        <div className="md:col-span-2"><label className="label" htmlFor={u + "cat"}>Catatan</label><textarea id={u + "cat"} className="input" rows={2} maxLength={1000} value={f.catatan} onChange={(e) => isi({ catatan: e.target.value })} /></div>
      </div>
      {galat && <p role="alert" className="text-sm text-pending-ink">{galat}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={sibuk}>{sibuk ? "Menyimpan…" : "Simpan"}</button>
        <button type="button" className="btn-ghost" disabled={sibuk} onClick={tutup}>Batal</button>
        {id && <button type="button" className="btn-ghost ml-auto text-pending-ink" disabled={sibuk} onClick={() => (yakin ? jalankan(() => hapusKiriman(id)) : setYakin(true))}>{yakin ? "Ya, hapus" : "Hapus"}</button>}
      </div>
    </form>
  );
}
