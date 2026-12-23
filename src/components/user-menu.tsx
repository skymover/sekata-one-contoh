import Link from "next/link";
import { signOut } from "@/actions/auth";
import { getCurrentUser } from "@/lib/auth";
import {
  canBatchUpdate,
  canReadPipeline,
  canSeeAnalisis,
  canSeeLaporan,
  canUsePipeline,
  isSuperuser,
  TEAM_LABEL,
} from "@/lib/roles";

const ITEM = "flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm hover:bg-bg";

export async function UserMenu() {
  const user = await getCurrentUser();
  const initial = (user.full_name || "?").slice(0, 1).toUpperCase();

  return (
    <details className="relative">
      <summary
        aria-label={`Menu akun ${user.full_name}`}
        className="flex h-11 w-11 list-none items-center justify-center rounded-full [&::-webkit-details-marker]:hidden"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gold-400 text-sm font-bold text-charcoal">
          {initial}
        </span>
      </summary>
      <div className="card absolute right-0 mt-1.5 w-60 p-1.5 text-ink shadow-lg shadow-charcoal/10">
        <div className="px-3 py-2">
          <div className="text-sm font-bold">{user.full_name}</div>
          <div className="text-xs text-muted">
            {[isSuperuser(user) && "Superuser", ...user.teams.map((t) => TEAM_LABEL[t])]
              .filter(Boolean)
              .join(" · ") || "Belum ada tim"}
          </div>
        </div>
        <hr className="my-1 border-line" />
        {/* Halaman Analisis = route handler HTML, jadi harus navigasi penuh. */}
        {canSeeAnalisis(user) && (
          <a href="/analisis" className={ITEM}>
            Analisis penjualan
          </a>
        )}
        <Link href="/akun" className={ITEM}>
          Akun & password
        </Link>
        <Link href="/projects" className={ITEM}>
          Daftar project
        </Link>
        <Link href="/survey" className={ITEM}>
          Survey lapangan
        </Link>
        <Link href="/katalog" className={ITEM}>
          Katalog material
        </Link>
        {canBatchUpdate(user) && (
          <Link href="/barang" className={ITEM}>
            Update barang & tagihan
          </Link>
        )}
        {canReadPipeline(user) && (
          <Link href="/pipeline" className={ITEM}>
            Pipeline sales
          </Link>
        )}
        {canSeeLaporan(user) && (
          <Link href="/laporan" className={ITEM}>
            Laporan pipeline
          </Link>
        )}
        {canUsePipeline(user) && (
          <Link href="/pipeline/tempel" className={ITEM}>
            Tempel chat WA → calon klien
          </Link>
        )}
        {user.role === "admin" && (
          <>
            <Link href="/review" className={ITEM}>
              Review tag foto
            </Link>
            <Link href="/admin/users" className={ITEM}>
              Kelola pengguna
            </Link>
            <Link href="/admin/aktivitas" className={ITEM}>
              Log aktivitas
            </Link>
          </>
        )}
        <hr className="my-1 border-line" />
        <form action={signOut}>
          <button className={`${ITEM} text-red-700`}>Keluar</button>
        </form>
      </div>
    </details>
  );
}
