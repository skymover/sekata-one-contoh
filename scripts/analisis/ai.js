/* Tombol "Ask AI" + panel tanya jawab di halaman Analisis. Disisipkan oleh publish.mjs. AI hanya membaca; akun developer juga bisa melampirkan gambar dan menyimpan draft QUO/SO/RO lewat tombol di kartu. */
(async () => {
  const ada = await fetch("/analisis/api/ai").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // Akun yang boleh membuka Hub (project lapangan): tombol di sebelah Log out.
  if (ada && ada.hub) for (const f of document.querySelectorAll('form[action="/keluar"]')) {
    const a = document.createElement("a");
    a.className = "btn btn-sm ke-hub"; a.href = "/hub"; a.textContent = "Projects"; a.style.marginRight = "8px"; a.style.textDecoration = "none";
    f.prepend(a);
  }
  // Halaman Pengiriman (Operational).
  if (ada && ada.ops) for (const f of document.querySelectorAll('form[action="/keluar"]')) {
    const a = document.createElement("a");
    a.className = "btn btn-sm ke-ops"; a.href = "/operasional"; a.textContent = "Shipments"; a.style.marginRight = "8px"; a.style.textDecoration = "none";
    f.prepend(a);
  }
  // Akun demo: pilihan peran di sebelah tombol Log out (topbar dan baris status HP).
  if (ada && ada.demo) for (const f of document.querySelectorAll('form[action="/keluar"]')) {
    const s = document.createElement("select");
    s.className = "btn btn-sm demo-peran"; s.setAttribute("aria-label", "Role"); s.style.cssText = `margin-right:8px;appearance:none;padding-right:30px;background-repeat:no-repeat;background-position:right 11px center;background-image:url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" fill="none" stroke="#8A6D3B" stroke-width="1.8"><path d="M1.5 3.5 5 7l3.5-3.5"/></svg>')}")`;
    for (const [k, v] of ada.demo.pilihan) s.add(new Option(v, k, false, k === ada.demo.peran));
    s.onchange = async () => {
      s.disabled = true;
      const r = await fetch("/analisis/api/peran", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ peran: s.value }) }).catch(() => null);
      if (r && r.ok) return location.reload();
      s.value = ada.demo.peran; s.disabled = false; s.title = "Could not switch the role. Try again.";
    };
    f.prepend(s);
  }
  if (!ada || !ada.aktif) return;

  const gaya = document.createElement("style");
  gaya.textContent = `
.ai-btn{position:fixed;right:max(20px,env(safe-area-inset-right,0px));bottom:max(20px,env(safe-area-inset-bottom,0px));z-index:96;min-height:46px;padding:0 18px;border-radius:999px;border:1px solid #C1A576;background:#3A3A3C;color:#fff;font:700 14px/1 inherit;font-family:inherit;display:inline-flex;align-items:center;gap:8px;cursor:pointer;box-shadow:var(--shadow-popover)}
.ai-btn svg{color:#D9BC90}.ai-btn:hover{background:#4a4a4d}
.ai-btn:focus-visible,.ai-panel button:focus-visible,.ai-panel textarea:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.ai-panel{position:fixed;right:20px;bottom:20px;z-index:98;width:min(460px,calc(100vw - 40px));height:min(680px,calc(100dvh - 100px));display:flex;flex-direction:column;background:var(--card);color:var(--ink);border:1px solid var(--line-strong);border-radius:8px;box-shadow:var(--shadow-popover);overflow:hidden}
.ai-panel[hidden],.ai-btn[hidden],.app.is-present ~ .ai-btn,.app.is-present ~ .ai-panel{display:none}
.ai-top{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 16px;border-bottom:1px solid var(--line)}
.ai-top strong{flex:1;font-size:15px}
.ai-top button{min-height:40px;min-width:40px;padding:0 10px;border:0;border-radius:8px;background:none;color:var(--muted);font:inherit;font-size:13px;cursor:pointer}.ai-top button:hover{background:var(--bg-alt);color:var(--ink)}
.ai-isi{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px;display:flex;flex-direction:column;gap:14px;font-size:14.5px;line-height:1.5}
.ai-tanya{align-self:flex-end;max-width:85%;padding:8px 12px;border-radius:8px;background:var(--accent-soft);white-space:pre-wrap;overflow-wrap:anywhere}
.ai-jawab{overflow-wrap:anywhere;min-width:0}.ai-jawab p{margin:0 0 8px}.ai-jawab ul,.ai-jawab ol{margin:0 0 8px;padding-left:20px}.ai-jawab>:last-child{margin-bottom:0}
.ai-jawab .ai-tab{overflow-x:auto;margin:0 0 10px}.ai-jawab table{border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;min-width:100%}
.ai-jawab th,.ai-jawab td{padding:6px 10px 6px 0;text-align:left;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:normal}.ai-jawab th{color:var(--muted);font-weight:700}.ai-jawab .num{text-align:right;white-space:nowrap}
.ai-dok{padding:0;border:0;background:none;color:var(--accent);font:inherit;text-align:left;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
.ai-status{color:var(--muted)}.ai-galat{color:var(--down)}
.ai-saran{display:flex;flex-direction:column;align-items:flex-start;gap:8px}.ai-saran button{min-height:40px;padding:8px 14px;border:1px solid var(--line-strong);border-radius:8px;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}.ai-saran button:hover{background:var(--bg-alt)}
.ai-form{display:flex;gap:8px;align-items:flex-end;padding:12px 12px 6px;border-top:1px solid var(--line)}
.ai-form textarea{flex:1;min-height:44px;max-height:140px;padding:10px 12px;border:1px solid var(--line-strong);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit;font-size:16px;line-height:1.4;resize:none}
.ai-form button{min-height:44px}
.ai-lampir{display:flex;gap:8px;flex-wrap:wrap;padding:10px 12px 0}.ai-lampir:empty{display:none}
.ai-lampir button{position:relative;width:56px;height:56px;padding:0;border:1px solid var(--line-strong);border-radius:8px;overflow:hidden;background:var(--bg-alt);cursor:pointer}.ai-lampir img{width:100%;height:100%;object-fit:cover;display:block}
.ai-lampir span{position:absolute;top:2px;right:2px;width:20px;height:20px;border-radius:50%;background:var(--ink);color:var(--bg);font-size:14px;line-height:20px;text-align:center}
.ai-form .ai-klip{min-width:44px;padding:0;border:1px solid var(--line-strong);border-radius:8px;background:none;color:var(--ink);cursor:pointer;display:grid;place-items:center}.ai-form .ai-klip:hover{background:var(--bg-alt)}
.ai-foto{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;margin-top:6px}.ai-foto img{max-width:140px;max-height:140px;border-radius:6px;display:block}
.ai-kartu{border:1px solid var(--line-strong);border-radius:8px;padding:12px 14px;margin:0 0 10px;font-size:13.5px}.ai-kartu h4{margin:0 0 2px;font-size:15px}.ai-kartu .ai-sub{margin:0 0 8px;color:var(--muted)}
.ai-kartu ol{list-style:none;margin:0;padding:0}.ai-kartu li{padding:8px 0;border-top:1px solid var(--line)}.ai-kartu li b{display:block}.ai-kartu li p{margin:2px 0 0;color:var(--muted);white-space:pre-line}
.ai-kartu .ai-duo{display:flex;justify-content:space-between;gap:12px;font-variant-numeric:tabular-nums}.ai-kartu .ai-duo span:last-child{text-align:right;white-space:nowrap}
.ai-kartu .ai-total{border-top:1px solid var(--line-strong);padding-top:8px;margin-top:2px}.ai-kartu .ai-besar{font-weight:700;font-size:15px}
.ai-aksi{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.ai-aksi .btn{min-height:44px}.ai-kabar{margin:8px 0 0}.ai-merah{border-color:var(--down);color:var(--down)}
.ai-kaki{margin:0;padding:0 14px 10px;color:var(--muted);font-size:12px}
@media (max-width:768px){.ai-btn{right:auto;left:max(16px,env(safe-area-inset-left,0px));bottom:max(16px,env(safe-area-inset-bottom,0px));min-height:44px;padding:0 14px;font-size:13px}.ai-panel{inset:0;width:auto;height:auto;border:0;border-radius:0;padding-bottom:env(safe-area-inset-bottom,0px)}}`;
  document.head.append(gaya);

  const el = (tag, cls, isi) => { const e = document.createElement(tag); if (cls) e.className = cls; if (isi != null) e.textContent = isi; return e; };
  const tombol = el("button", "ai-btn"); tombol.type = "button"; tombol.setAttribute("aria-expanded", "false");
  tombol.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/></svg><span>Ask AI</span>';
  const panel = el("section", "ai-panel"); panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Ask AI");
  const atas = el("div", "ai-top"), baru = el("button", "", "New chat"), tutup = el("button", "", "Close"); baru.type = tutup.type = "button";
  atas.append(el("strong", "", "Ask AI"), baru, tutup);
  const isi = el("div", "ai-isi"); isi.setAttribute("aria-live", "polite"); isi.tabIndex = 0;
  const form = el("form", "ai-form"), kotak = el("textarea"), kirim = el("button", "btn btn-primary", "Send"), lampir = el("div", "ai-lampir");
  kotak.rows = 1; kotak.maxLength = ada.maks || 600; kotak.placeholder = "Ask about sales, quotations, ROs…"; kotak.setAttribute("aria-label", "Your question"); kirim.type = "submit";
  if (ada.tulis) {
    kotak.placeholder = "Ask, or paste a picture…";
    const klip = el("button", "ai-klip"), berkas = el("input"); klip.type = "button"; klip.setAttribute("aria-label", "Attach pictures"); berkas.type = "file"; berkas.accept = "image/*"; berkas.multiple = true; berkas.hidden = true;
    klip.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 5h16v14H4z"/><path d="m4 16 5-5 4 4 2-2 5 5"/><circle cx="15.5" cy="9.5" r="1.3"/></svg>';
    klip.onclick = () => berkas.click(); berkas.onchange = () => { tambahGambar([...berkas.files]); berkas.value = ""; };
    form.append(klip, berkas);
    const ambilGambar = (e, d) => { const f = [...((d && d.files) || [])].filter((x) => x.type.startsWith("image/")); if (f.length) { e.preventDefault(); tambahGambar(f); } };
    panel.addEventListener("paste", (e) => ambilGambar(e, e.clipboardData)); panel.addEventListener("dragover", (e) => e.preventDefault()); panel.addEventListener("drop", (e) => ambilGambar(e, e.dataTransfer));
  }
  form.append(kotak, kirim);
  const kaki = el("p", "ai-kaki", ada.tulis ? "Nothing is saved to Accurate until you press the button · " : "Read only · questions are logged");
  if (ada.tulis) { const a = el("a", "", "Usage and cost"); a.href = "/admin/ai"; kaki.append(a); }
  panel.append(atas, isi, lampir, form, kaki);
  document.body.append(tombol, panel);

  // ---- Teks jawaban -> elemen (bukan innerHTML: isinya dari luar). Nomor dokumen yang ada di data jadi tombol.
  const DOK = /(?:QUO|RO)\/[A-Z]+-[A-Z]+\/\d{4}-\d{3}/;
  const dikenal = (no) => { const s = window.ANALISA && window.ANALISA.getState(); return !!s && (!!(s.DERIVED.quoAllByNo && s.DERIVED.quoAllByNo.has(no)) || s.RAW.ro.some((r) => r.no === no)); };
  function baris(ke, teks) {
    for (const b of teks.split(new RegExp("(\\*\\*[^*]+\\*\\*|" + DOK.source + ")"))) {
      if (!b) continue;
      if (/^\*\*.+\*\*$/.test(b)) { const s = el("strong"); baris(s, b.slice(2, -2)); ke.append(s); }
      else if (DOK.test(b) && b.match(DOK)[0] === b && dikenal(b)) { const t = el("button", "ai-dok", b); t.type = "button"; t.onclick = () => window.ANALISA.openDocByNo(b); ke.append(t); }
      else ke.append(b.replace(/`/g, ""));
    }
    return ke;
  }
  const angka = (s) => /^[*\s]*[-+−]?(Rp\s*)?[-+−]?[\d.,]+\s*(%|jt|M|m²|m2|rb)?[*\s]*$/i.test(s);
  function rapikan(teks) {
    const out = document.createDocumentFragment(), l = teks.split("\n");
    const sel = (s) => s.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
    for (let i = 0; i < l.length; i++) {
      const s = l[i].trim();
      if (!s || /^-{3,}$/.test(s)) continue;
      if (s.startsWith("|") && /^\|?[\s:|-]+$/.test((l[i + 1] || "").trim()) && (l[i + 1] || "").includes("-")) {
        const kepala = sel(s), isiTabel = []; i += 2;
        while (i < l.length && l[i].trim().startsWith("|")) isiTabel.push(sel(l[i++])); i--;
        const kanan = kepala.map((_, k) => isiTabel.length > 0 && isiTabel.every((r) => !r[k] || /^[—–-]$/.test(r[k]) || angka(r[k])));
        const t = el("table"), th = el("tr"); kepala.forEach((x, k) => th.append(baris(el("th", kanan[k] ? "num" : ""), x))); t.append(el("thead")); t.tHead.append(th);
        const tb = el("tbody"); for (const r of isiTabel) { const tr = el("tr"); kepala.forEach((_, k) => tr.append(baris(el("td", kanan[k] ? "num" : ""), r[k] || ""))); tb.append(tr); } t.append(tb);
        const w = el("div", "ai-tab"); w.append(t); out.append(w); continue;
      }
      const m = /^([-*•]|\d+[.)])\s+(.*)$/.exec(s);
      if (m) {
        const tag = /\d/.test(m[1]) ? "OL" : "UL"; let d = out.lastChild;
        if (!d || d.nodeName !== tag) { d = el(tag); if (tag === "OL") d.start = parseInt(m[1], 10); out.append(d); }
        d.append(baris(el("li"), m[2])); continue;
      }
      const h = /^#{1,4}\s+(.*)$/.exec(s), p = el("p"); if (h) { const b = el("strong"); baris(b, h[1]); p.append(b); } else baris(p, s); out.append(p);
    }
    return out;
  }

  // ---- Percakapan: hanya di memori tab ini, hilang saat halaman ditutup.
  let obrolan = [], jalan = null, foto = [], draf = null;

  // ---- Gambar: dikecilkan di browser (sisi terpanjang 1600 px), paling banyak 4 per percakapan.
  const MAKS_FOTO = 4, jumlahFoto = () => foto.length + obrolan.reduce((n, p) => n + (p.gambar ? p.gambar.length : 0), 0);
  const kabarLampir = (t) => { const k = el("p", "ai-galat", t); k.style.margin = "0"; lampir.append(k); setTimeout(() => k.remove(), 5000); };
  function susunLampir() {
    lampir.replaceChildren(...foto.map((u, i) => { const b = el("button"), g = el("img"); b.type = "button"; b.setAttribute("aria-label", `Remove picture ${i + 1}`); g.src = u; g.alt = ""; b.append(g, el("span", "", "×")); b.onclick = () => { foto.splice(i, 1); susunLampir(); kotak.focus(); }; return b; }));
  }
  async function tambahGambar(berkas) {
    for (const b of berkas) {
      if (jumlahFoto() >= MAKS_FOTO) { susunLampir(); kabarLampir(`At most ${MAKS_FOTO} pictures per chat. Start a new chat for more.`); return; }
      try {
        const m = await createImageBitmap(b), k = Math.min(1, 1600 / Math.max(m.width, m.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k));
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(m, 0, 0, c.width, c.height);
        let u = c.toDataURL("image/jpeg", 0.85); if (u.length > 950000) u = c.toDataURL("image/jpeg", 0.6);
        foto.push(u); susunLampir();
      } catch { susunLampir(); kabarLampir("This picture could not be read. Use a JPG or PNG."); }
    }
  }

  // ---- Kartu draft dan dokumen. Isinya teks dari server, dipasang sebagai teks (bukan HTML).
  const rp = (n) => "Rp " + Number(n).toLocaleString("id-ID"), jml = (n) => Number(n).toLocaleString("id-ID", { maximumFractionDigits: 2 });
  const tgl = (s) => new Date(s + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const duo = (a, b, cls) => { const d = el("div", "ai-duo" + (cls ? " " + cls : "")); d.append(el("span", "", a), el("span", "", b)); return d; };
  const minta = async (u, body) => { const r = await fetch("/analisis/api/ai/" + u, body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || "It did not work. Try again."); return j; };
  /** Menunggu PC kantor. Kertas dan PDF lewat antrean yang sama. */
  async function tunggu(id, kabar) {
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, i < 20 ? 2500 : 5000));
      const s = await minta("cetak?id=" + id).catch(() => null); if (!s) continue;
      if (s.status === "selesai" || s.status === "gagal") {
        kabar.className = "ai-kabar " + (s.status === "gagal" ? "ai-galat" : "ai-status"); kabar.textContent = s.status === "gagal" ? s.pesan : (s.kertas ? "Printed at the office." : "PDF ready.") + (s.pesan ? " " + s.pesan : "");
        if (s.pdf) { const a = el("a", "", "Open PDF"); a.href = "/analisis/api/ai/cetak?file=1&id=" + id; a.target = "_blank"; a.rel = "noopener"; kabar.append(" ", a); }
        return;
      }
      if (i === 14) kabar.textContent = "Still waiting for the office PC. If it is off, this continues once it is on.";
    }
    kabar.textContent = "The office PC has not answered. Check that it is on.";
  }
  function aksiDok(nomor, langsung) {
    const w = el("div"), a = el("div", "ai-aksi"), k = el("p", "ai-kabar ai-status"), pdf = el("button", "btn", "Make PDF"), cetak = el("button", "btn", "Print at office"); k.setAttribute("role", "status"); pdf.type = cetak.type = "button";
    const kerja = async (b, kertas) => { pdf.disabled = cetak.disabled = true; k.className = "ai-kabar ai-status"; k.textContent = kertas ? "Printing…" : "Making the PDF…"; try { await tunggu((await minta("cetak", { nomor, kertas })).id, k); } catch (e) { k.className = "ai-kabar ai-galat"; k.textContent = e.message; } pdf.disabled = cetak.disabled = false; };
    pdf.onclick = () => kerja(pdf, false); cetak.onclick = () => kerja(cetak, true); a.append(pdf, cetak); w.append(a, k); if (langsung) kerja(pdf, false); return w;
  }
  function kartuDok(nomor, langsung) { const w = el("div", "ai-kartu"); w.append(el("h4", "", nomor), aksiDok(nomor, langsung)); return w; }
  function kartuHapus(id, d) {
    const w = el("div", "ai-kartu"), o = el("ol"), NAMA = { quo: "quotation", so: "sales order", ro: "RO" }[d.target];
    w.append(el("h4", "", `Delete ${NAMA} ${d.number}`), el("p", "ai-sub", [d.customer, d.description, tgl(d.date)].filter(Boolean).join(" · ")));
    for (const l of d.lines) { const li = el("li"); li.append(duo(l.item, jml(l.qty) + " " + l.unit)); o.append(li); } w.append(o);
    if (d.total != null) { const t = el("div", "ai-total"); t.append(duo("Total", rp(d.total), "ai-besar")); w.append(t); }
    const a = el("div", "ai-aksi"), b = el("button", "btn ai-merah", "Delete from Accurate"), k = el("p", "ai-kabar ai-status"); b.type = "button"; k.setAttribute("role", "status"); a.append(b); w.append(a, k);
    let yakin = false;
    b.onclick = async () => {
      if (!yakin) { yakin = true; b.textContent = `Yes, delete this ${NAMA}`; const batal = el("button", "btn", "Keep it"); batal.type = "button"; batal.onclick = () => { yakin = false; b.textContent = "Delete from Accurate"; batal.remove(); }; a.append(batal); return; }
      for (const x of a.children) x.disabled = true; k.className = "ai-kabar ai-status"; k.textContent = "Deleting…";
      try { const h = await minta("dokumen", { id }); a.remove(); k.textContent = `${h.nomor} is deleted from Accurate.`; }
      catch (e) { k.className = "ai-kabar ai-galat"; k.textContent = e.message || "No connection. Check in Accurate before trying again."; for (const x of a.children) x.disabled = false; }
    };
    return w;
  }
  function kartuDraf(id, d) {
    if (d.jenis === "hapus") return kartuHapus(id, d);
    const w = el("div", "ai-kartu"), NAMA = { quo: "quotation", so: "sales order", ro: "RO" }[d.jenis], o = el("ol");
    w.append(el("h4", "", d.ganti ? "New customer for " + d.number : d.ubah && d.ubah.nomor && d.ubah.nomor !== d.number ? `${d.ubah.nomor} becomes ${d.number}` : d.ubah ? "Revision of " + d.number : "New " + NAMA + (d.as_draft ? " draft" : d.jenis === "so" ? "" : " · " + d.number)));
    w.append(el("p", "ai-sub", [d.jenis === "so" ? d.number : "", d.customer, d.jenis === "ro" ? d.title : d.description, d.jenis === "ro" ? [d.quotation, d.jo].filter(Boolean).join(" · ") || "No QUO & JO yet" : "", d.po_number && "PO " + d.po_number, tgl(d.date), d.salesperson].filter(Boolean).join(" · ")));
    if (d.ganti) w.append(el("p", "ai-sub", `Was: ${d.ganti.dari}. The old quotation is replaced and the number stays the same.`));
    for (const l of d.lines) {
      const li = el("li"); if (l.area) li.append(el("b", "", l.area));
      li.append(duo(l.item, d.jenis === "ro" ? jml(l.qty) + " " + l.unit : rp(l.total)));
      if (d.jenis !== "ro") li.append(el("p", "", `${jml(l.qty)} ${l.unit} × ${rp(l.price)}${l.discount_percent ? ` − ${jml(l.discount_percent)}%` : l.discount_rp ? ` − ${rp(l.discount_rp)}` : ""}`));
      if (l.notes) li.append(el("p", "", l.notes)); if (d.ubah && !l.asal) li.append(el("p", "", "New line")); o.append(li);
    }
    w.append(o);
    if (d.ubah && d.ubah.hapus.length) w.append(el("p", "ai-galat", `${d.ubah.hapus.length} existing line${d.ubah.hapus.length > 1 ? "s" : ""} will be removed.`));
    const t = el("div", "ai-total");
    if (d.jenis === "quo") t.append(duo("Subtotal", rp(d.subtotal)), duo("PPN 11%", rp(d.ppn)));
    if (d.total != null) t.append(duo("Total", rp(d.total), "ai-besar")); if (d.total_lama != null) t.append(duo("Before", rp(d.total_lama)));
    if (t.childElementCount) w.append(t);
    if (d.jenis === "quo") w.append(el("p", "ai-sub", [d.consultant, d.project_type, d.location, d.lead_time, d.installation, d.payment_terms].filter(Boolean).join(" · ")));
    const a = el("div", "ai-aksi"), b = el("button", "btn btn-primary", d.as_draft ? "Save as draft" : d.jenis === "ro" ? "Save & print" : "Save to Accurate"), k = el("p", "ai-kabar ai-status"); b.type = "button"; k.setAttribute("role", "status"); a.append(b); w.append(a, k);
    b.onclick = async () => {
      b.disabled = true; k.className = "ai-kabar ai-status"; k.textContent = "Saving to Accurate…";
      try {
        const h = await minta("dokumen", { id }); a.remove(); k.textContent = `Saved as ${h.nomor}. It shows in this web after the next Pull latest.`;
        if (h.beda) w.append(el("p", "ai-galat", h.beda));
        if (h.cetak) { const c = el("p", "ai-kabar ai-status", "Printing…"); c.setAttribute("role", "status"); w.append(c); tunggu(h.cetak, c); } else if (h.jenis === "quo") w.append(aksiDok(h.nomor));
      } catch (e) { k.className = "ai-kabar ai-galat"; k.textContent = e.message || "No connection. Check in Accurate before trying again."; b.disabled = false; }
    };
    return w;
  }
  const dekatBawah = () => isi.scrollHeight - isi.scrollTop - isi.clientHeight < 90;
  const bawah = () => { isi.scrollTop = isi.scrollHeight; };
  function kosongkan() {
    if (jalan) jalan.abort();
    obrolan = []; foto = []; draf = null; susunLampir(); isi.replaceChildren();
    const s = el("div", "ai-saran"); 
    for (const q of ["Penjualan bulan ini dibanding bulan lalu?", "Penawaran terbuka yang belum di-follow up 14 hari", "5 klien terbesar tahun ini", "SO mana yang belum ada RO?"]) {
      const b = el("button", "", q); b.type = "button"; b.onclick = () => tanya(q); s.append(b);
    }
    isi.append(s);
  }
  async function tanya(q) {
    if (jalan || !q) return;
    const kirimFoto = foto; foto = []; susunLampir();
    const saran = isi.querySelector(".ai-saran"); if (saran) saran.remove();
    const ctl = (jalan = new AbortController()); kirim.textContent = "Stop";
    const soal = el("div", "ai-tanya", q); if (kirimFoto.length) { const f = el("div", "ai-foto"); for (const u of kirimFoto) { const g = el("img"); g.src = u; g.alt = "Attached picture"; f.append(g); } soal.append(f); } isi.append(soal); const kartu = el("div"); const wadah = el("div", "ai-jawab"), status = el("p", "ai-status", "Thinking…"); wadah.append(status); isi.append(kartu, wadah); bawah();
    obrolan.push({ role: "user", content: q, ...(kirimFoto.length && { gambar: kirimFoto }) });
    let teks = "", selesai = false, antre = 0;
    const gambar = () => { antre = 0; const ikut = dekatBawah(); wadah.replaceChildren(rapikan(teks)); if (ikut) bawah(); };
    const gagal = (v) => { cancelAnimationFrame(antre); wadah.replaceChildren(el("p", "ai-galat", v)); obrolan.pop(); if (kirimFoto.length && !foto.length) { foto = kirimFoto; susunLampir(); } if (!kotak.value && !/^(I can only|This question was blocked)/.test(v)) kotak.value = q; };
    try {
      const pesan = obrolan.slice(-11); while (pesan[0].role !== "user") pesan.shift();
      const r = await fetch("/analisis/api/ai", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pesan, ...(draf && { draf }) }) });
      if (r.status === 401) { location.reload(); return; }
      if (!r.ok || !r.body) { gagal((await r.json().catch(() => ({}))).message || "The AI did not answer. Try again."); return; }
      const baca = r.body.pipeThrough(new TextDecoderStream()).getReader(); let sisa = "";
      for (;;) {
        const { done, value } = await baca.read(); if (done) break;
        const l = (sisa + value).split("\n"); sisa = l.pop();
        for (const x of l) {
          if (!x) continue; const k = JSON.parse(x);
          if (k.t === "langkah") { status.textContent = k.v + "…"; wadah.replaceChildren(status); }
          else if (k.t === "teks") { teks += k.v; antre = antre || requestAnimationFrame(gambar); }
          else if (k.t === "ulang") { cancelAnimationFrame(antre); antre = 0; teks = ""; }
          else if (k.t === "draf") { draf = k.id; kartu.replaceChildren(kartuDraf(k.id, k.v)); bawah(); }
          else if (k.t === "dok") { kartu.append(kartuDok(k.v, k.pdf)); bawah(); }
          else if (k.t === "gagal") { gagal(k.v); return; }
          else if (k.t === "selesai") selesai = k.s || "-";
        }
      }
      if (!selesai) { gagal("The answer was cut off. Try again."); return; }
      cancelAnimationFrame(antre); gambar(); obrolan.push({ role: "assistant", content: teks, s: selesai });
    } catch {
      if (ctl.signal.aborted) { if (wadah.isConnected) gagal("Stopped."); } else gagal("No connection. Check your internet and try again.");
    } finally { if (jalan === ctl) { jalan = null; kirim.textContent = "Send"; } }
  }
  const tinggi = () => { kotak.style.height = "auto"; kotak.style.height = Math.min(140, kotak.scrollHeight + 2) + "px"; };
  const buka = (ya) => { panel.hidden = !ya; tombol.hidden = ya; tombol.setAttribute("aria-expanded", String(ya)); (ya ? kotak : tombol).focus(); };
  tombol.onclick = () => buka(true); tutup.onclick = () => buka(false); baru.onclick = () => { kosongkan(); kotak.focus(); };
  form.onsubmit = (e) => { e.preventDefault(); if (jalan) { jalan.abort(); return; } const q = kotak.value.trim() || (foto.length ? "Tolong baca gambar ini." : ""); if (!q) return; kotak.value = ""; tinggi(); tanya(q); };
  kotak.oninput = tinggi;
  // Pintasan halaman ("/", "P", panah) tidak boleh ikut jalan saat mengetik di panel.
  panel.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") buka(false);
    else if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.target === kotak) { e.preventDefault(); if (!jalan) form.requestSubmit(); }
  });
  kosongkan();
})();
