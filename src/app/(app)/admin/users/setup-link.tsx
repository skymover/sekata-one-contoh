"use client";

import { useState, useTransition } from "react";
import { makeSetupLink } from "@/actions/users";

/** Kotak link sekali pakai; admin mengirimnya sendiri ke orangnya. */
export function LinkBox({ link }: { link: string }) {
  return (
    <div className="w-full space-y-1">
      <label className="label">Link buat password (sekali pakai, 24 jam)
        <input readOnly value={link} onFocus={(e) => e.target.select()} className="input mt-1" />
      </label>
      <p className="text-xs text-muted">Kirim hanya ke orangnya. Siapa pun yang membuka link ini lebih dulu bisa masuk.</p>
    </div>
  );
}

export function SetupLinkButton({ userId }: { userId: string }) {
  const [res, setRes] = useState<{ link?: string; error?: string }>();
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className="chip hover:bg-bg" disabled={pending} onClick={() => start(async () => setRes(await makeSetupLink(userId)))}>
        {pending ? "Membuat…" : "Link password baru"}
      </button>
      {res?.error && <span role="alert" className="text-red-700">{res.error}</span>}
      {res?.link && <LinkBox link={res.link} />}
    </>
  );
}
