"use client";

import { useActionState } from "react";
import { setFirstPassword } from "@/actions/first-password";

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(setFirstPassword, undefined);
  return (
    <form action={action} className="card space-y-4 p-6">
      <p className="text-sm text-muted">Untuk akun {email}</p>
      {/* Supaya password manager menyimpan pasangan email + password yang benar. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label className="label" htmlFor="password">Password baru (min. 10 karakter)</label>
        <input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="confirm">Ulangi password</label>
        <input id="confirm" name="confirm" type="password" required minLength={10} autoComplete="new-password" className="input" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan dan masuk"}</button>
    </form>
  );
}
