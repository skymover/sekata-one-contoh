import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CEK_FIELDS,
  JENIS_MATERIAL,
  RIWAYAT_HASIL,
  RIWAYAT_HASIL_LABEL,
  RIWAYAT_TIPE,
  emptyMaterialForm,
  emptyRiwayatForm,
  emptySellPriceForm,
  formatDiskon,
  formatRupiah,
  formatTanggalRiwayat,
  hashToken,
  isValidKatalogToken,
  isValidSlug,
  jenisFilter,
  katalogPhotoPaths,
  katalogThumbPath,
  parseNilaiTeks,
  parseTanggalRiwayat,
  suggestSlug,
  toMaterialForm,
  toMaterialRow,
  toRiwayatForm,
  toRiwayatRow,
  toTanggalInput,
} from "./katalog.ts";
import {
  parseMaterialForm,
  parseMaterialPriceForm,
  parseRiwayatForm,
  parseSellPriceForm,
} from "./katalog-schema.ts";

describe("katalog - konstanta & filter", () => {
  it("jumlah nilai CHECK cocok dengan DB", () => {
    assert.equal(JENIS_MATERIAL.length, 7);
    assert.equal(CEK_FIELDS.length, 4);
    assert.equal(RIWAYAT_TIPE.length, 4);
    assert.equal(RIWAYAT_HASIL.length, 5);
    for (const h of RIWAYAT_HASIL) {
      assert.ok(RIWAYAT_HASIL_LABEL[h].length > 0);
    }
  });

  it("jenisFilter positif & negatif", () => {
    assert.equal(jenisFilter("Vinyl print"), "Vinyl print");
    assert.equal(jenisFilter("Spun Pearl"), "Spun Pearl");
    assert.equal(jenisFilter("Bukan jenis"), null);
    assert.equal(jenisFilter(undefined), null);
  });
});

describe("katalog - tanggal riwayat (parse, format, input)", () => {
  it("positif: YYYY-MM → YYYY-MM-01 + presisi bulan, YYYY-MM-DD → hari, kosong → null", () => {
    assert.deepEqual(parseTanggalRiwayat("2026-07"), { tanggal: "2026-07-01", tanggal_presisi: "bulan" });
    assert.deepEqual(parseTanggalRiwayat(" 2026-11-18 "), { tanggal: "2026-11-18", tanggal_presisi: "hari" });
    assert.deepEqual(parseTanggalRiwayat(""), { tanggal: null, tanggal_presisi: "hari" });
    assert.deepEqual(parseTanggalRiwayat("2024-02-29"), { tanggal: "2024-02-29", tanggal_presisi: "hari" });
  });

  it("negatif: bulan/hari mustahil atau format salah ditolak", () => {
    for (const bad of ["2026-13", "2026-00", "2026-02-30", "2025-02-29", "2026-04-31", "18/11/2026", "abc", "2026-7"]) {
      const r = parseTanggalRiwayat(bad);
      assert.ok("error" in r, `seharusnya gagal: ${bad}`);
    }
  });

  it("formatTanggalRiwayat: bulan vs hari & nilai kosong", () => {
    assert.equal(formatTanggalRiwayat("2026-07-01", "bulan"), "Jul 2026");
    assert.equal(formatTanggalRiwayat("2026-07", "bulan"), "Jul 2026");
    assert.equal(formatTanggalRiwayat("2026-11-18", "hari"), "18 Nov 2026");
    assert.equal(formatTanggalRiwayat(null, "hari"), "—");
    assert.equal(formatTanggalRiwayat("", "bulan"), "—");
  });

  it("toTanggalInput mengembalikan YYYY-MM untuk presisi bulan", () => {
    assert.equal(toTanggalInput("2026-07-01", "bulan"), "2026-07");
    assert.equal(toTanggalInput("2026-11-18", "hari"), "2026-11-18");
    assert.equal(toTanggalInput(null, "hari"), "");
  });
});

describe("katalog - parse nilai_teks harga modal & format rupiah", () => {
  it("positif: Rp, titik ribuan, koma desimal, berbagai satuan", () => {
    assert.deepEqual(parseNilaiTeks("Rp 2.300.000/m²"), { nilai: 2300000, satuan: "m2" });
    assert.deepEqual(parseNilaiTeks("Rp2.300.000 / m2"), { nilai: 2300000, satuan: "m2" });
    assert.deepEqual(parseNilaiTeks("Rp 1.250.500,50/roll"), { nilai: 1250500.5, satuan: "roll" });
    assert.deepEqual(parseNilaiTeks("450.000/panel"), { nilai: 450000, satuan: "panel" });
    assert.deepEqual(parseNilaiTeks("Rp 150.000 / lembar"), { nilai: 150000, satuan: "lembar" });
    assert.deepEqual(parseNilaiTeks("Rp 85.000/meter"), { nilai: 85000, satuan: "meter" });
    assert.deepEqual(parseNilaiTeks("Rp 120.000/m"), { nilai: 120000, satuan: "meter" });
    assert.deepEqual(parseNilaiTeks("Rp 850.000"), { nilai: 850000, satuan: null });
    assert.deepEqual(parseNilaiTeks("250000 per m2"), { nilai: 250000, satuan: "m2" });
  });

  it("negatif: teks bebas, mata uang asing, rentang harga, kosong → null", () => {
    for (const bad of ["", "   ", "Hubungi supplier", "USD 25/m²", "Rp 100.000 - 200.000/m²", "-5000", "Rp 1.2.3/m2"]) {
      assert.deepEqual(parseNilaiTeks(bad), { nilai: null, satuan: null }, `seharusnya null: ${bad}`);
    }
  });

  it("formatRupiah & formatDiskon", () => {
    assert.equal(formatRupiah(895000), "Rp 895.000");
    assert.equal(formatRupiah(1250.5), "Rp 1.250,50");
    assert.equal(formatRupiah(null), "—");
    assert.equal(formatDiskon(10), "10%");
    assert.equal(formatDiskon(12.5), "12,5%");
  });
});

describe("katalog - slug & path foto", () => {
  it("suggestSlug dari kode", () => {
    assert.equal(suggestSlug("M03"), "m03");
    assert.equal(suggestSlug("XQ 4097 / Matte"), "xq-4097-matte");
    assert.equal(suggestSlug("  ---Vinyl_01--- "), "vinyl-01");
    assert.equal(suggestSlug("..."), "");
  });

  it("isValidSlug positif & negatif (termasuk slug cadangan rute)", () => {
    assert.equal(isValidSlug("m03"), true);
    assert.equal(isValidSlug("vinyl-fabric-1"), true);
    assert.equal(isValidSlug("-bad"), false);
    assert.equal(isValidSlug("Bad"), false);
    assert.equal(isValidSlug("a_b"), false);
    assert.equal(isValidSlug("baru"), false);
    assert.equal(isValidSlug("harga"), false);
    assert.equal(isValidSlug("link"), false);
  });

  it("path foto & turunan thumb", () => {
    assert.deepEqual(katalogPhotoPaths("m03", "uuid-1"), {
      path: "katalog/m03/uuid-1.jpg",
      thumbPath: "katalog/m03/uuid-1_thumb.jpg",
    });
    assert.equal(katalogThumbPath("katalog/m03/uuid-1.jpg"), "katalog/m03/uuid-1_thumb.jpg");
    assert.equal(katalogThumbPath("katalog/m03/uuid-1_thumb.jpg"), "katalog/m03/uuid-1_thumb.jpg");
    assert.equal(katalogThumbPath(null), null);
    assert.equal(katalogThumbPath(""), null);
  });
});

describe("katalog - hash token & validasi token", () => {
  it("hashToken menghasilkan sha256 hex 64 karakter yang sesuai standar", async () => {
    const abc = await hashToken("abc");
    assert.equal(abc, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.match(abc, /^[0-9a-f]{64}$/);
    const other = await hashToken("abcd");
    assert.notEqual(abc, other);
  });

  it("isValidKatalogToken positif & negatif", () => {
    const valid = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef0123456789-_";
    assert.equal(isValidKatalogToken(valid), true);
    assert.equal(isValidKatalogToken("terlalu-pendek"), false);
    assert.equal(isValidKatalogToken("a".repeat(31)), false);
    assert.equal(isValidKatalogToken("a".repeat(32)), true);
    assert.equal(isValidKatalogToken(`${"a".repeat(32)}!`), false);
    assert.equal(isValidKatalogToken(null), false);
  });
});

describe("katalog - konversi & validasi zod", () => {
  it("material form → row → form & validasi slug cadangan ditolak", () => {
    const f = {
      ...emptyMaterialForm(),
      slug: "m03",
      kode: " M03 ",
      nama: " Vinyl Matte ",
      jenis: "Vinyl print",
      cek: ["cocok", "jenis"] as ("cocok" | "jenis")[],
      urut: "5",
    };
    const parsed = parseMaterialForm(f);
    assert.ok("data" in parsed);
    const row = toMaterialRow(parsed.data);
    assert.equal(row.kode, "M03");
    assert.deepEqual(row.cek, ["jenis", "cocok"]);
    assert.equal(row.urut, 5);
    assert.equal(toMaterialForm({ ...row, slug: "m03" }).kode, "M03");

    assert.ok("error" in parseMaterialForm({ ...f, slug: "baru" }));
    assert.ok("error" in parseMaterialForm({ ...f, slug: "Bad" }));
    assert.ok("error" in parseMaterialForm({ ...f, kode: "  " }));
    assert.ok("error" in parseMaterialForm({ ...f, fotoPath: "surveys/abc.jpg" }));
  });

  it("riwayat: tidak mengirim project_id, created_by, legacy_id & validasi tanggal", () => {
    const f = { ...emptyRiwayatForm(), tanggal: "2026-07", roNo: " ro/kmp/1 ", proyek: " Proyek A " };
    const parsed = parseRiwayatForm(f);
    assert.ok("data" in parsed);
    const row = toRiwayatRow(parsed.data, parsed.parsedDate);
    assert.equal(row.tanggal, "2026-07-01");
    assert.equal(row.tanggal_presisi, "bulan");
    assert.equal(row.ro_no, "RO/KMP/1");
    for (const forbidden of ["project_id", "created_by", "legacy_id"]) {
      assert.equal(forbidden in (row as Record<string, unknown>), false);
    }
    const back = toRiwayatForm(row);
    assert.equal(back.tanggal, "2026-07");

    assert.ok("error" in parseRiwayatForm({ ...f, tanggal: "2026-99" }));
  });

  it("harga modal & harga jual validasi zod", () => {
    assert.ok("data" in parseMaterialPriceForm({ label: "Supplier A", nilaiTeks: "Rp 100.000/m2", sumber: "", urut: "1" }));
    assert.ok("error" in parseMaterialPriceForm({ label: " ", nilaiTeks: "Rp 100.000", sumber: "", urut: "1" }));

    const sp = parseSellPriceForm({
      ...emptySellPriceForm("instalasi"),
      label: "Luar kota",
      harga: "135000",
      diskonPersen: "10",
      minCharge: "850000",
    });
    assert.ok("data" in sp);
    assert.equal(sp.data.harga, 135000);
    assert.equal(sp.data.min_charge, 850000);

    assert.ok("error" in parseSellPriceForm({ ...emptySellPriceForm("material"), label: "Vinyl", harga: "-10" }));
    assert.ok(
      "error" in parseSellPriceForm({ ...emptySellPriceForm("material"), label: "Vinyl", harga: "100", diskonPersen: "101" }),
    );
  });
});
