import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  availableLaporanYears,
  availableQuoYears,
  bulanFilter,
  computeLaporan1,
  computeLaporan3,
  computeLaporan3b,
  currentYearJakarta,
  filterPipelineRows,
  formatPeriode,
  formatPersen,
  formatRp,
  formatTanggalId,
  formatTimestampWIB,
  idleVisual,
  normalizeLaporan1b,
  picFilter,
  pipelineTabFilter,
  salesBucketFilter,
  sortPipelineRows,
  summarizePipeline,
  TAHAP_LABEL,
  tahunFilter,
} from "./pipeline.ts";
import type { Laporan1bRow, PipelineCalcRow } from "./types.ts";

function makeRow(overrides: Partial<PipelineCalcRow> = {}): PipelineCalcRow {
  const tgl = overrides.tgl ?? "2026-11-01";
  const quoDate = overrides.quo_date === undefined ? "2026-11-02" : overrides.quo_date;
  const soDate = overrides.so_date === undefined ? null : overrides.so_date;
  const tglSoEff = overrides.tgl_so_eff === undefined ? soDate ?? quoDate : overrides.tgl_so_eff;
  const toPeriode = (d: string | null) =>
    d ? Number(d.slice(0, 4)) * 100 + Number(d.slice(5, 7)) : null;

  return {
    id: overrides.id ?? "00000000-0000-0000-0000-000000000001",
    tahap: overrides.tahap ?? "penawaran_terkirim",
    tgl,
    pic: overrides.pic ?? "RY",
    sales: overrides.sales ?? "Raka",
    klien: overrides.klien ?? "Bpk Budi",
    client_id: overrides.client_id ?? "c-1",
    source: overrides.source ?? "WA",
    interest: overrides.interest ?? "Custom Design",
    project_name: overrides.project_name ?? "Villa Kemang",
    last_fu: overrides.last_fu === undefined ? null : overrides.last_fu,
    catatan: overrides.catatan === undefined ? null : overrides.catatan,
    quo_no: overrides.quo_no === undefined ? "QUO/KMP-RY/2611-001" : overrides.quo_no,
    quo_date: quoDate,
    quo_value: overrides.quo_value === undefined ? 10_000_000 : overrides.quo_value,
    company: overrides.company === undefined ? "KMP" : overrides.company,
    legacy_id: overrides.legacy_id === undefined ? null : overrides.legacy_id,
    revisi_dari: overrides.revisi_dari === undefined ? null : overrides.revisi_dari,
    so_date: soDate,
    project_id: overrides.project_id === undefined ? null : overrides.project_id,
    owner_id: overrides.owner_id === undefined ? null : overrides.owner_id,
    import_batch_id: overrides.import_batch_id === undefined ? null : overrides.import_batch_id,
    sheet_row: overrides.sheet_row === undefined ? 2 : overrides.sheet_row,
    needs_review: overrides.needs_review ?? false,
    hari_diam: overrides.hari_diam === undefined ? 5 : overrides.hari_diam,
    direvisi: overrides.direvisi ?? false,
    tahap_efektif: overrides.tahap_efektif ?? "penawaran_terkirim",
    status: overrides.status ?? "Aktif",
    idle: overrides.idle === undefined ? null : overrides.idle,
    perlu_fu: overrides.perlu_fu ?? false,
    client_status_eff: overrides.client_status_eff === undefined ? "New" : overrides.client_status_eff,
    client_type_eff: overrides.client_type_eff === undefined ? "End User" : overrides.client_type_eff,
    consultant_eff: overrides.consultant_eff === undefined ? null : overrides.consultant_eff,
    project_type_eff: overrides.project_type_eff === undefined ? "Residential" : overrides.project_type_eff,
    termin_eff: overrides.termin_eff === undefined ? 2 : overrides.termin_eff,
    tgl_so_eff: tglSoEff,
    periode_tgl: overrides.periode_tgl === undefined ? toPeriode(tgl) : overrides.periode_tgl,
    periode_quo: overrides.periode_quo === undefined ? toPeriode(quoDate) : overrides.periode_quo,
    periode_so: overrides.periode_so === undefined ? toPeriode(tglSoEff) : overrides.periode_so,
    cek: overrides.cek ?? [],
  };
}

describe("pipeline - label, idle, parser filter, dan format", () => {
  it("label tahap & warna idle positif dan negatif", () => {
    assert.equal(TAHAP_LABEL.calon_klien, "Calon klien");
    assert.equal(TAHAP_LABEL.batal_lost_auto, "Batal/Lost (>45h)");
    assert.equal(TAHAP_LABEL.direvisi, "Direvisi");

    assert.equal(idleVisual(null, null), null);
    assert.equal(idleVisual(10, null)?.label, "≤ 15 hari");
    assert.equal(idleVisual(20, "kuning")?.label, "16–30 hari");
    assert.equal(idleVisual(35, "merah")?.label, "31–45 hari");
    assert.equal(idleVisual(50, "abu")?.label, "> 45 hari (auto)");
  });

  it("parser query string filter menolak nilai asing", () => {
    assert.equal(pipelineTabFilter(undefined), "aktif");
    assert.equal(pipelineTabFilter("perlu_fu"), "perlu_fu");
    assert.equal(pipelineTabFilter("Batal/Lost"), "batal_lost");
    assert.equal(pipelineTabFilter("ngawur"), "aktif");

    assert.equal(salesBucketFilter("Joint (ES)"), "Joint (ES)");
    assert.equal(salesBucketFilter("RES"), "");
    assert.equal(salesBucketFilter("VLES"), "");

    assert.equal(picFilter("res"), "RES");
    assert.equal(picFilter("XX"), "");

    assert.equal(bulanFilter("2026-11"), "2026-11");
    assert.equal(bulanFilter("2026"), "2026");
    assert.equal(bulanFilter("2026-13"), "");
    assert.equal(bulanFilter("2026-1"), "");
    assert.equal(bulanFilter("abc"), "");

    assert.equal(tahunFilter("2025", 2026), 2025);
    assert.equal(tahunFilter("1899", 2026), 2026);
    assert.equal(tahunFilter(undefined, 2026), 2026);
  });

  it("format Rp, persen, tanggal, periode, WIB", () => {
    assert.equal(formatRp(7_666_666_666), "Rp 7.666.666.666");
    assert.equal(formatRp(0), "Rp 0");
    assert.equal(formatRp(null), "—");
    assert.equal(formatPersen(92.4), "92%");
    assert.equal(formatPersen(null), "—");
    assert.equal(formatTanggalId("2026-11-18"), "18 Nov 2026");
    assert.equal(formatTanggalId(null), "—");
    assert.equal(formatPeriode(202611), "Nov 2026");
    assert.equal(formatPeriode(null), "—");
    assert.match(formatTimestampWIB("2026-11-18T16:10:00Z"), /18 Nov 2026.*23:10 WIB/);
    assert.equal(currentYearJakarta(new Date("2026-12-31T18:00:00Z")), 2027);
  });
});

describe("pipeline - filter, urut, dan ringkasan", () => {
  const rows: PipelineCalcRow[] = [
    makeRow({
      id: "1",
      klien: "PT Alpha",
      project_name: "Lobby Menteng",
      quo_no: "QUO/KMP-RY/2610-001",
      quo_date: "2026-10-01",
      tgl: "2026-09-28",
      consultant_eff: "Studio Satu",
      pic: "RY",
      sales: "Raka",
      status: "Aktif",
      hari_diam: 25,
      idle: "kuning",
      perlu_fu: true,
      quo_value: 50_000_000,
    }),
    makeRow({
      id: "2",
      klien: "Ibu Sari",
      project_name: "Apartemen Senopati",
      quo_no: null,
      quo_date: null,
      tgl: "2026-11-12",
      pic: "RES",
      sales: "Joint (ES)",
      tahap: "calon_klien",
      tahap_efektif: "calon_klien",
      status: "Aktif",
      hari_diam: 6,
      idle: null,
      perlu_fu: false,
      quo_value: null,
    }),
    makeRow({
      id: "3",
      klien: "PT Beta",
      project_name: "Kantor Sudirman",
      quo_no: "QUO/SKT-ES/2611-010",
      quo_date: "2026-11-05",
      so_date: "2026-11-10",
      tgl: "2026-11-01",
      pic: "VLES",
      sales: "Joint (ES)",
      tahap: "diproses",
      tahap_efektif: "diproses",
      status: "Diproses",
      hari_diam: null,
      quo_value: 120_000_000,
    }),
    makeRow({
      id: "4",
      klien: "Bpk Doni",
      project_name: "Rumah Pondok Indah",
      quo_no: "QUO/KMP-VL/2608-002",
      quo_date: "2026-08-01",
      tgl: "2026-07-25",
      pic: "VAL",
      sales: "Dimas",
      tahap: "penawaran_terkirim",
      tahap_efektif: "batal_lost_auto",
      status: "Batal/Lost",
      hari_diam: 60,
      idle: "abu",
      quo_value: 30_000_000,
    }),
    makeRow({
      id: "5",
      klien: "PT Alpha",
      project_name: "Lobby Menteng R0",
      quo_no: "QUO/KMP-RY/2609-001",
      quo_date: "2026-09-15",
      tgl: "2026-09-10",
      pic: "RY",
      sales: "Raka",
      status: "Direvisi",
      direvisi: true,
      tahap_efektif: "direvisi",
      hari_diam: null,
      quo_value: 45_000_000,
    }),
  ];

  it("filter tab, sales, pic, bulan Quo Date, dan pencarian klien/project/Quo No/consultant", () => {
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "aktif" }).map((r) => r.id),
      ["1", "2"],
    );
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "perlu_fu" }).map((r) => r.id),
      ["1"],
    );
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "diproses" }).map((r) => r.id),
      ["3"],
    );
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "batal_lost" }).map((r) => r.id),
      ["4"],
    );
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "direvisi" }).map((r) => r.id),
      ["5"],
    );

    // Joint (ES) mencakup RES dan VLES, bukan hanya salah satu
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "semua", sales: "Joint (ES)" }).map((r) => r.id),
      ["2", "3"],
    );
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "semua", pic: "VLES" }).map((r) => r.id),
      ["3"],
    );
    // Filter bulan & tahun Quo Date
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "semua", bulan: "2026-10" }).map((r) => r.id),
      ["1"],
    );
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "semua", bulan: "2026" }).map((r) => r.id),
      ["1", "3", "4", "5"],
    );
    // Pencarian consultant, quo_no, project, klien
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "semua", q: "studio" }).map((r) => r.id),
      ["1"],
    );
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "semua", q: "skt-es" }).map((r) => r.id),
      ["3"],
    );
    assert.deepEqual(
      filterPipelineRows(rows, { tab: "semua", q: "tidak ada" }),
      [],
    );
  });

  it("urut Aktif/Perlu FU hari diam desc; tab lain Quo Date/Tgl desc", () => {
    const aktifSorted = sortPipelineRows(
      filterPipelineRows(rows, { tab: "aktif" }),
      "aktif",
    );
    assert.deepEqual(
      aktifSorted.map((r) => r.id),
      ["1", "2"],
    );

    const semuaSorted = sortPipelineRows(rows, "semua");
    assert.deepEqual(
      semuaSorted.map((r) => r.id),
      ["2", "3", "1", "5", "4"],
    );
  });

  it("ringkasan di atas dan daftar tahun", () => {
    const s = summarizePipeline(rows, 2026);
    assert.equal(s.terbukaJml, 2);
    assert.equal(s.terbukaNilai, 50_000_000);
    assert.equal(s.perluFuJml, 1);
    assert.equal(s.diprosesTahunIniJml, 1);
    assert.equal(s.diprosesTahunIniNilai, 120_000_000);
    assert.deepEqual(s.tabCounts, {
      aktif: 2,
      perlu_fu: 1,
      diproses: 1,
      batal_lost: 1,
      direvisi: 1,
      semua: 5,
    });
    assert.deepEqual(availableQuoYears(rows, 2026), [2026]);
    assert.deepEqual(availableLaporanYears(rows, 2026), [2026]);
  });
});

describe("pipeline - agregat laporan 1, 1b, 3, 3b & aturan Joint ES", () => {
  it("aturan Joint ES: RES dan VLES masuk Joint (ES), tidak pernah ke Raka atau Dimas", () => {
    const rows: PipelineCalcRow[] = [
      makeRow({
        id: "r1",
        pic: "RES",
        sales: "Joint (ES)",
        tahap: "diproses",
        status: "Diproses",
        quo_date: "2026-03-01",
        so_date: "2026-03-05",
        quo_value: 100_000_000,
      }),
      makeRow({
        id: "r2",
        pic: "VLES",
        sales: "Joint (ES)",
        tahap: "diproses",
        status: "Diproses",
        quo_date: "2026-03-02",
        so_date: null, // fallback Quo Date untuk periode_so
        quo_value: 250_000_000,
      }),
      makeRow({
        id: "r3",
        pic: "RY",
        sales: "Raka",
        tahap: "diproses",
        status: "Diproses",
        quo_date: "2026-03-10",
        so_date: "2026-04-02", // masuk bulan April di tabel 3 (periode_so), Maret di tabel 3b (periode_quo)
        quo_value: 80_000_000,
      }),
      makeRow({
        id: "r4",
        pic: "RES",
        sales: "Joint (ES)",
        status: "Direvisi",
        direvisi: true,
        tahap_efektif: "direvisi",
        quo_date: "2026-03-01",
        quo_value: 90_000_000,
      }),
    ];

    const l3 = computeLaporan3(rows, 2026);
    const mar = l3.months[2];
    const apr = l3.months[3];
    assert.equal(mar.bySales.Raka.jml, 0);
    assert.equal(mar.bySales.Dimas.jml, 0);
    assert.equal(mar.bySales["Joint (ES)"].jml, 2);
    assert.equal(mar.bySales["Joint (ES)"].nilai, 350_000_000);
    assert.equal(apr.bySales.Raka.jml, 1);
    assert.equal(apr.bySales.Raka.nilai, 80_000_000);
    assert.equal(l3.total.total.jml, 3);
    assert.equal(l3.total.total.nilai, 430_000_000);

    // 3b: revisi tidak dihitung dobel
    const l3b = computeLaporan3b(rows, 2026);
    const joint3b = l3b.rows.find((x) => x.sales === "Joint (ES)")!;
    assert.equal(joint3b.penawaran, 2);
    assert.equal(joint3b.diproses, 2);
    assert.equal(l3b.total.penawaran, 3);
  });

  it("kecocokan angka acuan sheet per 18 Nov 2026 (272 penawaran, 234 Diproses / Rp 7.666.666.666, Raka 55, Dimas 75, Joint 104)", () => {
    const fixture: PipelineCalcRow[] = [];
    const pushMany = (
      count: number,
      totalNilai: number,
      pic: string,
      sales: PipelineCalcRow["sales"],
      status: PipelineCalcRow["status"],
      month: number,
    ) => {
      const mm = String(month).padStart(2, "0");
      for (let i = 0; i < count; i += 1) {
        // Beri nilai persis sehingga sum = totalNilai
        const val = i === 0 ? totalNilai : 0;
        fixture.push(
          makeRow({
            id: `${pic}-${status}-${i}`,
            pic,
            sales,
            tahap: status === "Diproses" ? "diproses" : status === "Batal/Lost" ? "batal_lost" : "penawaran_terkirim",
            tahap_efektif: status === "Diproses" ? "diproses" : status === "Batal/Lost" ? "batal_lost" : "penawaran_terkirim",
            status,
            tgl: `2026-${mm}-01`,
            quo_no: `QUO/KMP-${pic}/26${mm}-${String(i + 1).padStart(3, "0")}`,
            quo_date: `2026-${mm}-05`,
            so_date: status === "Diproses" ? `2026-${mm}-10` : null,
            quo_value: val,
          }),
        );
      }
    };

    pushMany(55, 1_111_111_111, "RY", "Raka", "Diproses", 5);
    pushMany(75, 2_222_222_222, "VAL", "Dimas", "Diproses", 6);
    pushMany(50, 3_000_000_000, "RES", "Joint (ES)", "Diproses", 7);
    pushMany(54, 1_333_333_333, "VLES", "Joint (ES)", "Diproses", 8);
    pushMany(20, 400_000_000, "RY", "Raka", "Batal/Lost", 9);
    pushMany(18, 300_000_000, "VAL", "Dimas", "Aktif", 11);
    // Tambah 4 baris direvisi + 2 calon klien tanpa Quo No (tidak masuk penawaran 1b/3b)
    pushMany(4, 100_000_000, "RY", "Raka", "Direvisi", 4);
    for (let i = 0; i < 2; i += 1) {
      fixture.push(
        makeRow({
          id: `calon-${i}`,
          tahap: "calon_klien",
          tahap_efektif: "calon_klien",
          status: "Aktif",
          tgl: "2026-11-15",
          quo_no: null,
          quo_date: null,
          quo_value: null,
        }),
      );
    }

    // Rumus sheet Laporan!C8/D8: baris Direvisi tidak dihitung di calon klien & penawaran.
    const nRevisi = fixture.filter((r) => r.status === "Direvisi").length;
    assert.ok(nRevisi > 0);
    const l1 = computeLaporan1(fixture, 2026, 400_000_000, "2026-11-18");
    assert.equal(l1.total.calonKlien, 278 - nRevisi);
    assert.equal(l1.total.penawaran, 272); // sama dengan 1b/3b sheet (revisi tidak dobel)
    assert.equal(l1.total.diproses, 234);
    assert.equal(l1.total.nilaiDiproses, 7_666_666_666);
    // Laporan!G20: target total = target bulanan x bulan berjalan (18 Nov → 11 bulan)
    assert.equal(l1.total.target, 400_000_000 * 11);
    assert.equal(l1.total.pctTarget, Math.round((7_666_666_666 / (400_000_000 * 11)) * 100));
    assert.equal(l1.total.pctKonversi, Math.round((234 / 272) * 100));
    assert.equal(computeLaporan1(fixture, 2025, 400_000_000, "2026-11-18").total.target, 400_000_000 * 12);
    assert.equal(computeLaporan1(fixture, 2027, 400_000_000, "2026-11-18").total.target, 0);

    const l3 = computeLaporan3(fixture, 2026);
    assert.equal(l3.total.bySales.Raka.jml, 55);
    assert.equal(l3.total.bySales.Raka.nilai, 1_111_111_111);
    assert.equal(l3.total.bySales.Dimas.jml, 75);
    assert.equal(l3.total.bySales.Dimas.nilai, 2_222_222_222);
    assert.equal(l3.total.bySales["Joint (ES)"].jml, 104);
    assert.equal(l3.total.bySales["Joint (ES)"].nilai, 4_333_333_333);
    assert.equal(l3.total.total.jml, 234);
    assert.equal(l3.total.total.nilai, 7_666_666_666);

    const l3b = computeLaporan3b(fixture, 2026);
    assert.equal(l3b.total.penawaran, 272);
    assert.equal(l3b.total.diproses, 234);
    assert.equal(l3b.total.batalLost, 20);
    assert.equal(l3b.total.terbuka, 18);
    assert.equal(l3b.total.pctBerhasil, Math.round((234 / (234 + 20)) * 100));
    assert.equal(l3b.total.nilaiBatalLost, 400_000_000);
  });

  it("normalizeLaporan1b mengisi 12 bulan dan menghitung total % berhasil", () => {
    const rpcRows: Laporan1bRow[] = [
      {
        periode: 202605,
        penawaran: 10,
        diproses: 8,
        batal_lost: 2,
        terbuka: 0,
        pct_berhasil: 80,
        nilai_batal_lost: 50_000_000,
        nilai_terbuka: 0,
      },
      {
        periode: 202611,
        penawaran: 5,
        diproses: 1,
        batal_lost: 1,
        terbuka: 3,
        pct_berhasil: 50,
        nilai_batal_lost: 10_000_000,
        nilai_terbuka: 75_000_000,
      },
    ];
    const norm = normalizeLaporan1b(rpcRows, 2026);
    assert.equal(norm.months.length, 12);
    assert.equal(norm.months[0].penawaran, 0);
    assert.equal(norm.months[4].diproses, 8);
    assert.equal(norm.total.penawaran, 15);
    assert.equal(norm.total.diproses, 9);
    assert.equal(norm.total.batal_lost, 3);
    assert.equal(norm.total.terbuka, 3);
    assert.equal(norm.total.pct_berhasil, 75); // 9 / (9 + 3) = 75%
    assert.equal(norm.total.nilai_batal_lost, 60_000_000);
    assert.equal(norm.total.nilai_terbuka, 75_000_000);
  });
});
