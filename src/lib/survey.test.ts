import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Access } from "./roles.ts";
import {
  tinggi3mSetelahUbah,
  emptyBidang,
  emptySurvey,
  formatM2,
  formatTanggal,
  planBidangSync,
  pratinjauBidang,
  pratinjauTotal,
  sisiInt,
  statusFilter,
  surveyAccess,
  surveyPhotoPaths,
  toBidangRow,
  toSurveyForm,
  toSurveyRow,
  todayWIB,
  ukuranCm,
  ukuranInvalid,
  URUT_GESER,
  type BidangExisting,
  type BidangForm,
  type BidangSyncPlan,
} from "./survey.ts";
import { parseSurveyForm } from "./survey-schema.ts";

const bidang = (p: Partial<BidangForm>): BidangForm => ({ ...emptyBidang(), ...p });

describe("survey - konversi form → baris DB", () => {
  it("ukuran: koma, kosong, negatif, 2 desimal", () => {
    assert.equal(ukuranCm("380,5"), 380.5);
    assert.equal(ukuranCm(" 412 "), 412);
    assert.equal(ukuranCm(""), 0);
    assert.equal(ukuranCm("abc"), 0);
    assert.equal(ukuranCm("-5"), 0);
    assert.equal(ukuranCm("100.456"), 100.46);
    assert.equal(ukuranInvalid(""), false);
    assert.equal(ukuranInvalid("12,5"), false);
    assert.equal(ukuranInvalid("abc"), true);
    assert.equal(ukuranInvalid("-1"), true);
    assert.equal(ukuranInvalid("1000000"), true);
  });

  it("sisi 1–99", () => {
    assert.equal(sisiInt(""), 1);
    assert.equal(sisiInt("0"), 1);
    assert.equal(sisiInt("2"), 2);
    assert.equal(sisiInt("150"), 99);
  });

  it("survey: teks kosong → null, akses lift di luar pilihan → null", () => {
    const f = { ...emptySurvey("2026-11-18", " Budi "), proyek: "  Rumah Bpk Bramasta ", lokasi: "  ", aksesLift: "Lantai dasar" };
    assert.deepEqual(toSurveyRow(f), {
      tanggal: "2026-11-18",
      spv_nama: "Budi",
      proyek: "Rumah Bpk Bramasta",
      consultant: null,
      lokasi: null,
      akses_lantai: null,
      akses_lift: "Lantai dasar",
      akses_jam_kerja: null,
      catatan_umum: null,
    });
    assert.equal(toSurveyRow({ ...f, aksesLift: "" }).akses_lift, null);
    assert.equal(toSurveyRow({ ...f, aksesLift: "Lift rusak" }).akses_lift, null);
  });

  it("bidang: nama default, kondisi urut + tanpa duplikat, kondisi lain hanya kalau Lainnya", () => {
    const row = toBidangRow(
      bidang({ lebar: "412", tinggi: "285,5", sisi: "2", kondisi: ["Lembab", "Plester halus", "Lembab"], kondisiLain: "retak" }),
      3,
    );
    assert.deepEqual(row, {
      nama: "Bidang 3",
      lebar_cm: 412,
      tinggi_cm: 285.5,
      sisi: 2,
      kondisi: ["Plester halus", "Lembab"],
      kondisi_lain: null,
      tinggi_lebih_3m: false,
      catatan: null,
    });
    const lain = toBidangRow(bidang({ nama: " Dinding TV ", kondisi: ["Lainnya"], kondisiLain: " retak rambut " }), 1);
    assert.equal(lain.nama, "Dinding TV");
    assert.equal(lain.kondisi_lain, "retak rambut");
  });

  it("baris tidak membawa kolom hitungan (spare/m²/total diisi trigger)", () => {
    const row = toBidangRow(bidang({ lebar: "412", tinggi: "285" }), 1) as Record<string, unknown>;
    for (const k of ["spare_lebar_cm", "spare_tinggi_cm", "spare_kurang", "m2_per_sisi", "m2_total", "urut", "survey_id"])
      assert.equal(k in row, false, k);
    const s = toSurveyRow(emptySurvey("2026-11-18", "")) as Record<string, unknown>;
    for (const k of ["total_m2", "jumlah_bidang", "status", "quo_no", "read_at", "read_by", "created_by", "spv_id"])
      assert.equal(k in s, false, k);
  });

  it("DB → form → DB bolak-balik sama", () => {
    const survey = toSurveyRow({ ...emptySurvey("2026-11-17", "Ani"), proyek: "Kantor X", aksesLift: "Ada lift barang" });
    const rows = [
      { id: "b1", ...toBidangRow(bidang({ nama: "A", lebar: "412", tinggi: "285" }), 1) },
      { id: "b2", ...toBidangRow(bidang({ nama: "B", lebar: "0", tinggi: "", kondisi: ["Lainnya"], kondisiLain: "x" }), 2) },
    ];
    const form = toSurveyForm(survey, rows);
    assert.equal(form.bidang[1].lebar, "", "0 tampil kosong");
    assert.deepEqual(toSurveyRow(form), survey);
    assert.deepEqual(
      form.bidang.map((b, i) => ({ id: b.id, ...toBidangRow(b, i + 1) })),
      rows,
    );
  });
});

describe("survey - pratinjau (rumus bidang.ts)", () => {
  it("contoh artifact s-contoh-001", () => {
    const b1 = pratinjauBidang({ lebar: "412", tinggi: "285", sisi: "1" });
    assert.equal(b1.spareLebarCm, 420);
    assert.equal(b1.spareTinggiCm, 295);
    assert.equal(b1.m2PerSisi, 12.39);
    const b2 = pratinjauBidang({ lebar: "650", tinggi: "270", sisi: "2" });
    assert.equal(b2.m2Total, 36.96);
    assert.equal(pratinjauTotal([{ lebar: "412", tinggi: "285", sisi: "1" }, { lebar: "650", tinggi: "270", sisi: "2" }]), 49.35);
  });

  it("spare kurang & ukuran kosong", () => {
    assert.equal(pratinjauBidang({ lebar: "384,1", tinggi: "300", sisi: "1" }).spareKurang, true);
    const kosong = pratinjauBidang({ lebar: "", tinggi: "285", sisi: "1" });
    assert.equal(kosong.ok, false);
    assert.equal(kosong.m2Total, 0);
  });
});

describe("survey - rencana sinkron bidang", () => {
  const ex = (id: string, urut: number, nama = id): BidangExisting => ({
    id,
    urut,
    ...toBidangRow(bidang({ nama, lebar: "100", tinggi: "200" }), urut),
  });
  const want = (id: string | null, nama: string) => ({ id, ...toBidangRow(bidang({ nama, lebar: "100", tinggi: "200" }), 1) });
  let n = 0;
  const newId = () => `new-${++n}`;

  /** Jalankan rencana seperti server action (hapus → geser → ubah → tambah); unique (survey_id, urut) tidak boleh bentrok. */
  const simulasi = (plan: BidangSyncPlan, awal: [string, number][]) => {
    const urut = new Map(awal);
    const set = (id: string, v: number) => {
      urut.set(id, v);
      assert.equal(new Set(urut.values()).size, urut.size, "urut bentrok");
    };
    plan.remove.forEach((id) => urut.delete(id));
    plan.bump.forEach((b) => set(b.id, b.urut));
    plan.update.forEach((u) => set(u.id, u.row.urut));
    plan.insert.forEach((b) => set(b.id, b.urut));
    assert.deepEqual([...urut.entries()].sort((x, y) => x[1] - y[1]).map(([id]) => id), plan.ids);
  };

  it("tidak berubah → tidak ada tulis", () => {
    const plan = planBidangSync([ex("a", 1), ex("b", 2)], [want("a", "a"), want("b", "b")], newId);
    assert.ok(!("error" in plan));
    assert.deepEqual(plan, { remove: [], bump: [], update: [], insert: [], ids: ["a", "b"] });
  });

  it("tukar urutan → geser dulu (+1000), lalu urut final; foto tetap di id yang sama", () => {
    const plan = planBidangSync([ex("a", 1), ex("b", 2), ex("c", 3)], [want("c", "c"), want("a", "a"), want("b", "b")], newId);
    assert.ok(!("error" in plan));
    assert.deepEqual(plan.bump, [
      { id: "c", urut: 1 + URUT_GESER },
      { id: "a", urut: 2 + URUT_GESER },
      { id: "b", urut: 3 + URUT_GESER },
    ]);
    assert.deepEqual(
      plan.update.map((u) => [u.id, u.row.urut]),
      [
        ["c", 1],
        ["a", 2],
        ["b", 3],
      ],
    );
    assert.deepEqual(plan.ids, ["c", "a", "b"]);
    assert.deepEqual(plan.remove, []);
  });

  it("hapus tengah + tambah baru + ubah isi: urut final rapat 1..n, tanpa bentrok", () => {
    const plan = planBidangSync(
      [ex("a", 1), ex("b", 2), ex("c", 3)],
      [want("a", "a diubah"), want(null, "baru"), want("c", "c")],
      newId,
    );
    assert.ok(!("error" in plan));
    assert.deepEqual(plan.remove, ["b"]);
    assert.deepEqual(plan.bump, []); // c tetap urut 3, a tetap 1
    assert.deepEqual(
      plan.update.map((u) => [u.id, u.row.urut, u.row.nama]),
      [["a", 1, "a diubah"]],
    );
    assert.equal(plan.insert.length, 1);
    assert.equal(plan.insert[0].urut, 2);
    assert.deepEqual(plan.ids, ["a", plan.insert[0].id, "c"]);

    simulasi(plan, [["a", 1], ["b", 2], ["c", 3]]);
  });

  it("geser + tambah: simulasi tanpa bentrok di setiap langkah", () => {
    const plan = planBidangSync([ex("a", 1), ex("b", 2)], [want(null, "x"), want("b", "b"), want("a", "a")], newId);
    assert.ok(!("error" in plan));
    simulasi(plan, [["a", 1], ["b", 2]]);
  });

  it("id asing / ganda ditolak", () => {
    assert.ok("error" in planBidangSync([ex("a", 1)], [want("zzz", "z")], newId));
    assert.ok("error" in planBidangSync([ex("a", 1)], [want("a", "a"), want("a", "a")], newId));
  });

  it("semua dibuang", () => {
    const plan = planBidangSync([ex("a", 1), ex("b", 2)], [], newId);
    assert.ok(!("error" in plan));
    assert.deepEqual(plan.remove, ["a", "b"]);
    assert.deepEqual(plan.ids, []);
  });
});

describe("survey - hak akses per survey (cermin RLS)", () => {
  const u = (id: string, role: Access["role"], ...teams: Access["teams"]) => ({ id, role, teams });
  const s = (status: "baru" | "dibaca" | "quo", created_by: string | null, spv_id: string | null = null) => ({
    status,
    created_by,
    spv_id,
  });

  it("admin & sales: semua", () => {
    for (const user of [u("x", "admin"), u("x", "spv", "sales")])
      for (const st of ["baru", "dibaca", "quo"] as const)
        assert.deepEqual(surveyAccess(user, s(st, "lain")), { review: true, edit: true, remove: true });
  });

  it("SPV pemilik: edit selama belum quo, hapus hanya selama baru", () => {
    const spv = u("me", "spv", "spv");
    assert.deepEqual(surveyAccess(spv, s("baru", "me")), { review: false, edit: true, remove: true });
    assert.deepEqual(surveyAccess(spv, s("dibaca", "me")), { review: false, edit: true, remove: false });
    assert.deepEqual(surveyAccess(spv, s("quo", "me")), { review: false, edit: false, remove: false });
    // ditugaskan lewat spv_id (survey buatan admin / impor)
    assert.deepEqual(surveyAccess(spv, s("baru", "admin", "me")), { review: false, edit: true, remove: true });
  });

  it("SPV lain, design, boss: hanya baca", () => {
    const none = { review: false, edit: false, remove: false };
    assert.deepEqual(surveyAccess(u("me", "spv", "spv"), s("baru", "lain")), none);
    assert.deepEqual(surveyAccess(u("me", "spv", "design"), s("baru", "me")), none);
    assert.deepEqual(surveyAccess(u("me", "spv", "boss"), s("baru", "me")), none);
  });
});

describe("survey - validasi zod", () => {
  const ok = { ...emptySurvey("2026-11-18", "Budi"), proyek: "Rumah A" };

  it("form valid lolos, proyek di-trim", () => {
    const r = parseSurveyForm({ ...ok, proyek: "  Rumah A  " });
    assert.ok("data" in r);
    assert.equal(r.data.proyek, "Rumah A");
  });

  it("proyek wajib", () => {
    assert.deepEqual(parseSurveyForm({ ...ok, proyek: "   " }), { error: "Nama proyek wajib diisi." });
  });

  it("tanggal harus YYYY-MM-DD", () => {
    assert.deepEqual(parseSurveyForm({ ...ok, tanggal: "18/11/2026" }), { error: "Tanggal tidak valid." });
  });

  it("pesan bidang menyebut nomor bidang", () => {
    const r = parseSurveyForm({ ...ok, bidang: [emptyBidang(), { ...emptyBidang(), lebar: "abc" }] });
    assert.ok("error" in r);
    assert.match(r.error, /^Bidang 2: Lebar/);
    const sisi = parseSurveyForm({ ...ok, bidang: [{ ...emptyBidang(), sisi: "0" }] });
    assert.deepEqual(sisi, { error: "Bidang 1: Sisi harus 1–99." });
  });

  it("kondisi di luar 5 opsi & id bukan uuid ditolak", () => {
    assert.ok("error" in parseSurveyForm({ ...ok, bidang: [{ ...emptyBidang(), kondisi: ["Retak"] }] }));
    assert.ok("error" in parseSurveyForm({ ...ok, bidang: [{ ...emptyBidang(), id: "1; drop" }] }));
  });
});

describe("survey - tampilan", () => {
  it("format angka & tanggal Indonesia", () => {
    assert.equal(formatM2(49.35), "49,35");
    assert.equal(formatM2(12), "12,00");
    assert.equal(formatTanggal("2026-11-18"), "18 Nov 2026");
  });

  it("hari ini WIB (UTC+7)", () => {
    assert.equal(todayWIB(new Date("2026-11-18T16:59:00Z")), "2026-11-18");
    assert.equal(todayWIB(new Date("2026-11-18T17:00:00Z")), "2026-11-19");
  });

  it("filter status & path foto", () => {
    assert.equal(statusFilter("quo"), "quo");
    assert.equal(statusFilter("semua"), null);
    assert.equal(statusFilter(undefined), null);
    assert.deepEqual(surveyPhotoPaths("s1", "p1"), {
      path: "surveys/s1/p1.jpg",
      thumbPath: "surveys/s1/p1_thumb.jpg",
    });
  });
});

describe("survey - tanda tinggi > 3 m otomatis", () => {
  it("dicentang saat tinggi naik melewati 300 cm, dilepas saat turun", () => {
    assert.equal(tinggi3mSetelahUbah("285", "320", false), true);
    assert.equal(tinggi3mSetelahUbah("32", "320", false), true);
    assert.equal(tinggi3mSetelahUbah("320", "285", true), false);
    assert.equal(tinggi3mSetelahUbah("300", "300,5", false), true);
  });
  it("pilihan manual dipertahankan kalau tidak melewati batas", () => {
    assert.equal(tinggi3mSetelahUbah("250", "260", true), true);
    assert.equal(tinggi3mSetelahUbah("320", "330", false), false);
    assert.equal(tinggi3mSetelahUbah("", "300", false), false);
  });
});
