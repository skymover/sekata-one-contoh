import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/page-header";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { SurveyActions } from "@/components/survey-actions";
import { SurveyPhotoViewer } from "@/components/survey-photo-viewer";
import { SurveyStatusBadge } from "@/components/survey-status-badge";
import { getCurrentUser } from "@/lib/auth";
import { getProjectOptions, getProjects, getSurvey } from "@/lib/data";
import { formatCm, formatM2, formatTanggal, surveyAccess } from "@/lib/survey";

export const metadata: Metadata = { title: "Detail survey" };

export default function SurveyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96" />
        </div>
      }
    >
      {params.then(({ id }) => (
        <SurveyDetailContent id={id} />
      ))}
    </Suspense>
  );
}

async function SurveyDetailContent({ id }: { id: string }) {
  const [user, detail] = await Promise.all([getCurrentUser(), getSurvey(id)]);
  if (!detail) notFound();

  const { survey, bidang } = detail;
  const access = surveyAccess(user, survey);
  const projectOptions = access.review ? await getProjectOptions(await getProjects()) : [];

  const tinggi3mCount = bidang.filter((b) => b.tinggi_lebih_3m).length;
  const totalPhotos = bidang.reduce((sum, b) => sum + b.photos.length, 0);
  const spvDisplay = survey.spv_nama || survey.spv?.full_name || "—";

  return (
    <div className="space-y-8">
      <RealtimeRefresh tables={["surveys", "survey_bidang", "survey_photos"]} />

      <div>
        <Link href="/survey" className="link tap mb-2 text-sm">
          ← Daftar survey
        </Link>
        <PageHeader
          title={survey.proyek}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              <SurveyStatusBadge status={survey.status} />
              <span className="tabular-nums">{formatTanggal(survey.tanggal)}</span>
              {survey.quo_no && (
                <span className="badge border-done/30 bg-done/10 font-bold text-ink tabular-nums">
                  {survey.quo_no}
                </span>
              )}
              {survey.project && (
                <Link href={`/projects/${survey.project.id}`} className="link">
                  Project: {survey.project.name}
                </Link>
              )}
            </span>
          }
          actions={
            access.edit && (
              <Link href={`/survey/${survey.id}/edit`} className="btn-primary">
                Edit survey
              </Link>
            )
          }
        />
      </div>

      {/* Ringkasan cepat untuk pembuatan QUO */}
      <section className="card p-4">
        <div className="eyebrow mb-3">Ringkasan untuk QUO</div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <div className="text-xs text-muted">Total luas</div>
            <div className="text-2xl font-light tabular-nums">{formatM2(survey.total_m2)} m²</div>
          </div>
          <div>
            <div className="text-xs text-muted">Jumlah bidang</div>
            <div className="text-2xl font-light tabular-nums">{survey.jumlah_bidang}</div>
          </div>
          <div>
            <div className="text-xs text-muted">Bidang tinggi &gt; 3 m</div>
            <div className="text-2xl font-light tabular-nums">{tinggi3mCount}</div>
            {tinggi3mCount > 0 && (
              <div className="text-xs text-pending-ink">Instalasi bidang tinggi</div>
            )}
          </div>
          <div>
            <div className="text-xs text-muted">No. QUO</div>
            <div className="text-base font-bold break-words tabular-nums">
              {survey.quo_no || <span className="font-normal text-muted">—</span>}
            </div>
            {survey.read_at && (
              <div className="mt-0.5 text-xs text-muted">
                Dibaca{survey.reader?.full_name ? ` oleh ${survey.reader.full_name}` : ""}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Info lokasi & akses */}
      <section className="card grid grid-cols-1 gap-4 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <Info label="Tanggal" value={formatTanggal(survey.tanggal)} tabular />
        <Info label="SPV lapangan" value={spvDisplay} />
        <Info label="Consultant" value={survey.consultant} />
        <Info label="Lokasi" value={survey.lokasi} />
        <Info label="Akses lantai" value={survey.akses_lantai} />
        <Info label="Akses lift" value={survey.akses_lift ?? "Belum dicek"} />
        <Info label="Jam kerja" value={survey.akses_jam_kerja} />
        <div>
          <div className="eyebrow mb-1">Project tertaut</div>
          {survey.project ? (
            <Link href={`/projects/${survey.project.id}`} className="link font-bold">
              {survey.project.name}
            </Link>
          ) : (
            <span className="text-muted">Belum ditautkan</span>
          )}
        </div>
        {survey.catatan_umum && (
          <div className="sm:col-span-2 lg:col-span-3">
            <Info label="Catatan umum" value={survey.catatan_umum} />
          </div>
        )}
      </section>

      {/* Daftar bidang */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title mb-0 tabular-nums">Daftar bidang ({bidang.length})</h2>
          <span className="text-sm font-bold tabular-nums">Total: {formatM2(survey.total_m2)} m²</span>
        </div>

        {bidang.length === 0 ? (
          <p className="card p-6 text-center text-sm text-muted">Belum ada bidang dicatat.</p>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {bidang.map((b) => (
                <div key={b.id} className="card space-y-2 p-4 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold">
                      <span className="text-muted tabular-nums">#{b.urut} </span>
                      {b.nama}
                    </div>
                    <div className="shrink-0 font-bold tabular-nums">{formatM2(b.m2_total)} m²</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-muted">Lapangan: </span>
                      {formatCm(b.lebar_cm)} × {formatCm(b.tinggi_cm)} cm
                    </div>
                    <div>
                      <span className="text-muted">Spare: </span>
                      {b.spare_lebar_cm} × {b.spare_tinggi_cm} cm
                    </div>
                    <div>
                      <span className="text-muted">m²/sisi: </span>
                      {formatM2(b.m2_per_sisi)}
                    </div>
                    <div>
                      <span className="text-muted">Sisi: </span>
                      {b.sisi}
                      {b.tinggi_lebih_3m && " · > 3 m"}
                    </div>
                  </div>
                  {b.spare_kurang && (
                    <div className="text-xs font-bold text-pending-ink">Spare salah satu sisi &lt; 6 cm</div>
                  )}
                  {(b.kondisi.length > 0 || b.kondisi_lain) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {b.kondisi.map((k) => (
                        <span key={k} className="badge border-line bg-bg text-ink">
                          {k === "Lainnya" && b.kondisi_lain ? `Lainnya: ${b.kondisi_lain}` : k}
                        </span>
                      ))}
                    </div>
                  )}
                  {b.catatan && <p className="text-xs text-muted">{b.catatan}</p>}
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="card hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-bg text-xs text-muted uppercase">
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Bidang</th>
                    <th className="px-3 py-2.5">Lapangan (cm)</th>
                    <th className="px-3 py-2.5">Spare (cm)</th>
                    <th className="px-3 py-2.5 text-right">m²/sisi</th>
                    <th className="px-3 py-2.5 text-right">Sisi</th>
                    <th className="px-3 py-2.5 text-right">m² total</th>
                    <th className="px-3 py-2.5">&gt;3 m</th>
                    <th className="px-3 py-2.5">Kondisi &amp; catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {bidang.map((b) => (
                    <tr key={b.id} className="align-top">
                      <td className="px-3 py-3 text-muted tabular-nums">{b.urut}</td>
                      <td className="px-3 py-3 font-bold">{b.nama}</td>
                      <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                        {formatCm(b.lebar_cm)} × {formatCm(b.tinggi_cm)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                        {b.spare_lebar_cm} × {b.spare_tinggi_cm}
                        {b.spare_kurang && (
                          <div className="text-xs font-bold text-pending-ink">Spare kurang</div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatM2(b.m2_per_sisi)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{b.sisi}</td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums">
                        {formatM2(b.m2_total)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {b.tinggi_lebih_3m ? (
                          <span className="badge border-pending/40 bg-pending/10 font-bold text-pending-ink">
                            Ya
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {b.kondisi.map((k) => (
                            <span key={k} className="badge border-line bg-bg text-ink">
                              {k === "Lainnya" && b.kondisi_lain ? `Lainnya: ${b.kondisi_lain}` : k}
                            </span>
                          ))}
                        </div>
                        {b.catatan && <p className="mt-1 text-xs text-muted">{b.catatan}</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-line bg-bg font-bold">
                    <td colSpan={6} className="px-3 py-2.5 text-right">
                      Total ({survey.jumlah_bidang} bidang)
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatM2(survey.total_m2)} m²</td>
                    <td colSpan={2} className="px-3 py-2.5 text-xs font-normal text-muted tabular-nums">
                      {tinggi3mCount > 0 ? `${tinggi3mCount} bidang > 3 m` : ""}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Foto per bidang */}
      <section className="space-y-3">
        <h2 className="section-title tabular-nums">Foto survey ({totalPhotos})</h2>
        <SurveyPhotoViewer
          groups={bidang.map((b) => ({
            bidangId: b.id,
            bidangNama: `${b.urut}. ${b.nama}`,
            photos: b.photos,
          }))}
        />
      </section>

      <SurveyActions
        surveyId={survey.id}
        proyek={survey.proyek}
        status={survey.status}
        initialQuoNo={survey.quo_no}
        initialProjectId={survey.project_id}
        access={access}
        projectOptions={projectOptions}
      />
    </div>
  );
}

function Info({
  label,
  value,
  tabular,
}: {
  label: string;
  value: string | null | undefined;
  tabular?: boolean;
}) {
  return (
    <div>
      <div className="eyebrow mb-1">{label}</div>
      <div className={`break-words ${tabular ? "tabular-nums" : ""}`}>
        {value || <span className="text-muted">—</span>}
      </div>
    </div>
  );
}
