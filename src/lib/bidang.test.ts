import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SPARE_ATURAN,
  ceil2,
  hitungBidang,
  hitungQuote,
  parseNum,
  round2,
  spareCm,
  totalM2,
} from "./bidang.ts";

describe("bidang - rumus Kalkulator Bidang & Form Survey", () => {
  it("A. Form Survey s-contoh-001", () => {
    const b1 = hitungBidang({ lebarCm: 412, tinggiCm: 285, sisi: 1 });
    assert.deepEqual(b1, {
      ok: true,
      spareLebarCm: 420,
      spareTinggiCm: 295,
      spareKurang: false,
      spareKurangLebar: false,
      spareKurangTinggi: false,
      m2PerSisi: 12.39,
      sisi: 1,
      m2Total: 12.39,
    });

    const b2 = hitungBidang({ lebarCm: 650, tinggiCm: 270, sisi: 2 });
    assert.deepEqual(b2, {
      ok: true,
      spareLebarCm: 660,
      spareTinggiCm: 280,
      spareKurang: false,
      spareKurangLebar: false,
      spareKurangTinggi: false,
      m2PerSisi: 18.48,
      sisi: 2,
      m2Total: 36.96,
    });

    const b3Num = hitungBidang({ lebarCm: 380.5, tinggiCm: 412, sisi: 1 });
    assert.deepEqual(b3Num, {
      ok: true,
      spareLebarCm: 390,
      spareTinggiCm: 420,
      spareKurang: false,
      spareKurangLebar: false,
      spareKurangTinggi: false,
      m2PerSisi: 16.38,
      sisi: 1,
      m2Total: 16.38,
    });

    const b3Koma = hitungBidang({ lebarCm: "380,5", tinggiCm: "412", sisi: 1 });
    assert.deepEqual(b3Koma, b3Num);

    const total = totalM2([
      { lebarCm: 412, tinggiCm: 285, sisi: 1 },
      { lebarCm: 650, tinggiCm: 270, sisi: 2 },
      { lebarCm: "380,5", tinggiCm: 412, sisi: 1 },
    ]);
    assert.equal(total, 65.73);
  });

  it("B. Kalkulator Bidang default (SAMPLE)", () => {
    // Hitungan tangan:
    // 1) 760 x 390 -> spare: ceil(766/5)*5 = 770 (+10), ceil(396/5)*5 = 400 (+10)
    //    q1 = ceil2(770 * 400 / 10000) = ceil2(30.8) = 30.8
    //    amt1 = 30.8 * 895000 * 0.9 = 27,566,000 * 0.9 = 24,809,400
    // 2) 650 x 390 -> spare: 660 (+10) x 400 (+10)
    //    q2 = ceil2(660 * 400 / 10000) = ceil2(26.4) = 26.4
    //    amt2 = 26.4 * 895000 * 0.9 = 23,628,000 * 0.9 = 21,265,200
    // 3) 300 x 370 -> spare: 310 (+10) x 380 (+10)
    //    q3 = ceil2(310 * 380 / 10000) = ceil2(11.78) = 11.78
    //    amt3 = 11.78 * 895000 * 0.9 = 10,543,100 * 0.9 = 9,488,790
    // 4) 390 x 370 -> spare: 400 (+10) x 380 (+10)
    //    q4 = ceil2(400 * 380 / 10000) = ceil2(15.2) = 15.2
    //    amt4 = 15.2 * 895000 * 0.9 = 13,604,000 * 0.9 = 12,243,600
    //
    // totalM2 = 30.8 + 26.4 + 11.78 + 15.2 = 84.18
    // material = 24,809,400 + 21,265,200 + 9,488,790 + 12,243,600 = 67,806,990
    // instalasi = 84.18 * 135,000 = 11,364,300 (>= minCharge 850,000 -> minChargeApplied = false)
    // dpp = 67,806,990 + 11,364,300 = 79,171,290
    // ppn = Math.round(79,171,290 * 0.11) = Math.round(8,708,841.9) = 8,708,842
    // grandTotal = 79,171,290 + 8,708,842 = 87,880,132
    const res = hitungQuote({
      bidang: [
        { lebarCm: 760, tinggiCm: 390 },
        { lebarCm: 650, tinggiCm: 390 },
        { lebarCm: 300, tinggiCm: 370 },
        { lebarCm: 390, tinggiCm: 370 },
      ],
      hargaPerM2: 895000,
      diskonPersen: 10,
      instalasiPerM2: 135000,
      minCharge: 850000,
      ppn: true,
    });

    assert.deepEqual(res.lines, [
      { m2: 30.8, jumlah: 24809400 },
      { m2: 26.4, jumlah: 21265200 },
      { m2: 11.78, jumlah: 9488790 },
      { m2: 15.2, jumlah: 12243600 },
    ]);
    assert.equal(res.totalM2, 84.18);
    assert.equal(res.material, 67806990);
    assert.equal(res.instalasi, 11364300);
    assert.equal(res.minChargeApplied, false);
    assert.equal(res.dpp, 79171290);
    assert.equal(res.ppn, 8708842);
    assert.equal(res.grandTotal, 87880132);
  });

  it("C. Edge cases spareCm, parseNum, input kosong, dan sisi", () => {
    assert.deepEqual(spareCm(0), { v: 0, flag: false });
    assert.deepEqual(spareCm(-5), { v: 0, flag: false });
    assert.deepEqual(spareCm(NaN), { v: 0, flag: false });

    // Kelipatan 5 persis: 400 -> ceil(406/5)*5 = 410, selisih 10 -> OK, flag false
    assert.deepEqual(spareCm(400), { v: 410, flag: false });

    // 384.1 -> ceil(390.1/5)*5 = 395, selisih 10.9 > 10 -> turun ke 390, flag true
    assert.deepEqual(spareCm(384.1), { v: 390, flag: true });

    // 381 -> ceil(387/5)*5 = 390, selisih 9 <= 10 -> flag false
    assert.deepEqual(spareCm(381), { v: 390, flag: false });

    // Lebar kosong -> ok false, m2 0
    const kosong = hitungBidang({ lebarCm: "", tinggiCm: 300 });
    assert.equal(kosong.ok, false);
    assert.equal(kosong.spareLebarCm, 0);
    assert.equal(kosong.spareTinggiCm, 310);
    assert.equal(kosong.m2PerSisi, 0);
    assert.equal(kosong.m2Total, 0);

    // sisi "0", "abc", dan tanpa sisi -> default 1
    assert.equal(hitungBidang({ lebarCm: 100, tinggiCm: 100, sisi: "0" }).sisi, 1);
    assert.equal(hitungBidang({ lebarCm: 100, tinggiCm: 100, sisi: "abc" }).sisi, 1);
    assert.equal(hitungBidang({ lebarCm: 100, tinggiCm: 100 }).sisi, 1);
    assert.equal(hitungBidang({ lebarCm: 100, tinggiCm: 100, sisi: -3 }).sisi, 1);

    // parseNum
    assert.equal(parseNum("380,5"), 380.5);
    assert.equal(parseNum(42.5), 42.5);
    assert.equal(Number.isNaN(parseNum("")), true);
    assert.equal(Number.isNaN(parseNum("abc")), true);
    assert.equal(Number.isNaN(parseNum(null)), true);
  });

  it("D. minCharge, instalasiPerM2 null, dan ppn false", () => {
    // 100 x 100 -> spare 110 x 110 = 1.21 m²
    // instalasi = 1.21 * 135000 = 163350 < 850000 -> minCharge 850000
    const resMin = hitungQuote({
      bidang: [{ lebarCm: 100, tinggiCm: 100 }],
      hargaPerM2: 895000,
      diskonPersen: 0,
      instalasiPerM2: 135000,
      minCharge: 850000,
      ppn: true,
    });
    // material = 1.21 * 895000 = 1,082,950
    // dpp = 1,082,950 + 850,000 = 1,932,950
    // ppn = round(1,932,950 * 0.11) = round(212,624.5) = 212,625
    // grandTotal = 2,145,575
    assert.equal(resMin.totalM2, 1.21);
    assert.equal(resMin.material, 1082950);
    assert.equal(resMin.instalasi, 850000);
    assert.equal(resMin.minChargeApplied, true);
    assert.equal(resMin.dpp, 1932950);
    assert.equal(resMin.ppn, 212625);
    assert.equal(resMin.grandTotal, 2145575);

    // instalasiPerM2 null -> instalasi 0, minChargeApplied false
    const resNoInst = hitungQuote({
      bidang: [{ lebarCm: 100, tinggiCm: 100 }],
      hargaPerM2: 895000,
      diskonPersen: 0,
      instalasiPerM2: null,
      minCharge: 850000,
      ppn: true,
    });
    assert.equal(resNoInst.instalasi, 0);
    assert.equal(resNoInst.minChargeApplied, false);
    assert.equal(resNoInst.dpp, 1082950);
    assert.equal(resNoInst.ppn, 119125); // round(1082950 * 0.11 = 119124.5)
    assert.equal(resNoInst.grandTotal, 1202075);

    // ppn false -> ppn 0
    const resNoPpn = hitungQuote({
      bidang: [{ lebarCm: 100, tinggiCm: 100 }],
      hargaPerM2: 895000,
      diskonPersen: 0,
      instalasiPerM2: 135000,
      minCharge: 850000,
      ppn: false,
    });
    assert.equal(resNoPpn.ppn, 0);
    assert.equal(resNoPpn.grandTotal, resNoPpn.dpp);

    // totalM2 === 0 -> instalasi 0 walau instalasiPerM2 & minCharge > 0
    const resKosong = hitungQuote({
      bidang: [{ lebarCm: "", tinggiCm: 100 }],
      hargaPerM2: 895000,
      diskonPersen: 0,
      instalasiPerM2: 135000,
      minCharge: 850000,
      ppn: true,
    });
    assert.equal(resKosong.totalM2, 0);
    assert.equal(resKosong.instalasi, 0);
    assert.equal(resKosong.minChargeApplied, false);
    assert.equal(resKosong.grandTotal, 0);
  });

  it("E. Floating point noise pada ceil2, round2, dan konstanta SPARE_ATURAN", () => {
    assert.equal(ceil2(12.39), 12.39);
    // 4.2 * 2.95 === 12.390000000000002 di IEEE-754, tetap 12.39
    assert.equal(ceil2(4.2 * 2.95), 12.39);
    // 1.1 * 1.1 === 1.2100000000000002 di IEEE-754, tetap 1.21
    assert.equal(ceil2(1.1 * 1.1), 1.21);
    assert.equal(ceil2(12.391), 12.4);
    assert.equal(round2(12.394), 12.39);
    assert.equal(round2(12.395), 12.4);
    // 1.005 * 100 = 100.49999999999999 di IEEE-754 -> Math.round(v*100)/100 = 1 (identik rumus asli)
    assert.equal(round2(1.005), 1);
    assert.equal(
      SPARE_ATURAN,
      "Lebar dan tinggi masing-masing +6–10 cm, dibulatkan ke kelipatan 5 cm (maks. +10). Luas m² dibulatkan ke atas 2 desimal.",
    );
  });
  it("F. Identik dengan rumus JS asli artifact (verbatim) untuk 20.000 ukuran acak", () => {
    // Disalin verbatim dari artifact Form Survey (17 Nov 2026), jangan diubah.
    /* eslint-disable */
    function spare(x: any){if(!(x>0))return{v:0,flag:false};let c=Math.ceil((x+6)/5)*5,flag=false;if(c-x>10){c-=5;flag=true}return{v:c,flag}}
    const ceil2o=(v: number)=>Math.ceil(Math.round(v*1e6)/1e4)/100;
    const round2o=(v: number)=>Math.round(v*100)/100;
    const num=(s: any)=>{const v=parseFloat(String(s??"").replace(",","."));return isFinite(v)?v:NaN};
    function calc(b: any){
      const l=num(b.lebarCm),t=num(b.tinggiCm),sisi=Math.max(1,parseInt(b.sisi)||1);
      const L=spare(l),T=spare(t);
      const m2=L.v&&T.v?ceil2o(L.v*T.v/10000):0;
      return{ok:!!m2,L:L.v,T:T.v,flag:L.flag||T.flag,flagL:L.flag,flagT:T.flag,m2PerSisi:m2,sisi,m2Total:round2o(m2*sisi)};
    }
    /* eslint-enable */
    let seed = 20261118;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let i = 0; i < 20000; i++) {
      // ukuran 0–1200 cm, kadang 1 desimal (input lapangan), kadang bulat
      const l = i % 3 === 0 ? Math.round(rnd() * 12000) / 10 : Math.round(rnd() * 1200);
      const t = i % 5 === 0 ? Math.round(rnd() * 12000) / 10 : Math.round(rnd() * 1200);
      const sisi = 1 + Math.floor(rnd() * 4);
      const o = calc({ lebarCm: l, tinggiCm: t, sisi });
      const n = hitungBidang({ lebarCm: l, tinggiCm: t, sisi });
      assert.deepEqual(
        [n.ok, n.spareLebarCm, n.spareTinggiCm, n.spareKurang, n.spareKurangLebar, n.spareKurangTinggi, n.m2PerSisi, n.sisi, n.m2Total],
        [o.ok, o.L, o.T, o.flag, o.flagL, o.flagT, o.m2PerSisi, o.sisi, o.m2Total],
        `beda di ${l} x ${t} x ${sisi}`,
      );
    }
  });
});
