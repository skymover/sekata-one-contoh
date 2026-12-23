"use client";

import { useActionState } from "react";
import { startWithLink } from "@/actions/first-password";

export function StartForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(startWithLink, undefined);
  return (
    <form action={action} className="card space-y-4 p-6">
      <input type="hidden" name="token" value={token} />
      <p className="text-sm">Buat password sendiri dulu. Link ini hanya bisa dipakai sekali.</p>
      {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Membuka…" : "Buat password"}</button>
    </form>
  );
}
