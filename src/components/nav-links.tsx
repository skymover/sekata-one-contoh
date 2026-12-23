"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BoardIcon,
  ClipboardIcon,
  FolderIcon,
  GridIcon,
  HomeIcon,
  MapIcon,
  SwatchIcon,
  UploadIcon,
} from "./icons";

const ITEMS = [
  { href: "/hub", label: "Beranda", icon: HomeIcon, mobile: true },
  { href: "/peta", label: "Peta", icon: MapIcon, mobile: true },
  { href: "/upload", label: "Upload", icon: UploadIcon, mobile: true },
  { href: "/galeri", label: "Galeri", icon: GridIcon, mobile: true },
  { href: "/status", label: "Status", icon: BoardIcon, mobile: true },
  { href: "/survey", label: "Survey", icon: ClipboardIcon, mobile: false },
  { href: "/katalog", label: "Katalog", icon: SwatchIcon, mobile: false },
  { href: "/projects", label: "Project", icon: FolderIcon, mobile: false },
];

type Variant = "top" | "bottom";

/** Link tambahan dari server sesuai hak akses user (nav atas saja). */
export type ExtraLink = { href: string; label: string };

function isActive(pathname: string | null, href: string) {
  if (pathname === null) return false;
  if (href === "/pipeline") {
    return (
      pathname === "/pipeline" ||
      (pathname.startsWith("/pipeline/") && !pathname.startsWith("/pipeline/tempel"))
    );
  }
  return pathname.startsWith(href) || (href === "/hub" && pathname === "/");
}

/** Markup link navigasi (di atas latar charcoal); `pathname` null = belum diketahui (saat prerender). */
export function NavLinksView({
  variant,
  pathname,
  extra = [],
  readOnly = false,
}: {
  variant: Variant;
  pathname: string | null;
  extra?: ExtraLink[];
  /** Akun read-only (boss): tanpa link Upload. */
  readOnly?: boolean;
}) {
  const items = readOnly ? ITEMS.filter((i) => i.href !== "/upload") : ITEMS;
  if (variant === "top") {
    return [...items, ...extra].map((item) => {
      const active = isActive(pathname, item.href);
      return (
        <Link
          key={item.href}
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={`flex items-center border-y-2 border-t-transparent px-2.5 text-sm transition-colors duration-150 ease-out focus-visible:-outline-offset-4 lg:px-3 ${
            active ? "border-b-gold-400 text-white" : "border-b-transparent text-white/75 hover:text-white"
          }`}
        >
          {item.label}
        </Link>
      );
    });
  }
  return items.filter((i) => i.mobile).map((item) => {
    const Icon = item.icon;
    const active = isActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-14 flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-xs transition-colors duration-150 ease-out focus-visible:-outline-offset-4 ${
          active ? "text-white" : "text-white/70 hover:text-white"
        }`}
      >
        <Icon className={active ? "text-gold-300" : undefined} />
        <span className={`border-b-2 pb-0.5 ${active ? "border-gold-400" : "border-transparent"}`}>
          {item.label}
        </span>
      </Link>
    );
  });
}

export function NavLinks({ variant, extra, readOnly }: { variant: Variant; extra?: ExtraLink[]; readOnly?: boolean }) {
  return <NavLinksView variant={variant} pathname={usePathname()} extra={extra} readOnly={readOnly} />;
}
