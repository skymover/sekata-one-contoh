import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <p className="text-sm text-muted">Halaman atau project tidak ditemukan.</p>
      <Link href="/" className="btn-ghost mt-4">
        Kembali ke beranda
      </Link>
    </div>
  );
}
