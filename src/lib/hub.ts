/**
 * Saklar Hub. Mati (default) = yang tampil cuma Analisis; semua halaman Hub tetap ada di kode, datanya tidak disentuh.
 * Hidupkan lagi: env HUB_ENABLED=true lalu deploy ulang.
 */
export const isHubEnabled = () => process.env.HUB_ENABLED === "true";

/** Selama Hub mati, akun bertanda app_metadata.hub (hanya bisa dipasang lewat service role) tetap bisa membukanya di /hub. */
export const bolehHub = (claims: { app_metadata?: Record<string, unknown> } | null | undefined) => claims?.app_metadata?.hub === true;
