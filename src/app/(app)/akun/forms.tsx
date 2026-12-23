"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePassword, updateName } from "@/actions/auth";

export function NameForm({ fullName }: { fullName: string }) {
  const [state, action, pending] = useActionState(updateName, undefined);
  return (
    <form action={action} className="card space-y-3 p-4">
      <div>
        <label className="label" htmlFor="full_name">Nama</label>
        <input id="full_name" name="full_name" defaultValue={fullName} required autoComplete="name" className="input" />
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>Simpan</button>
        {state?.error && (
          <span role="alert" className="text-sm text-red-700">
            {state.error}
          </span>
        )}
        {state?.ok && <span className="text-sm text-done">{state.ok}</span>}
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={action} className="card space-y-3 p-4">
      <div className="text-sm font-bold">Ganti password</div>
      <div>
        <label className="label" htmlFor="password">Password baru (min. 8)</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor="confirm">Ulangi password baru</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="input" />
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>
          {pending ? "Menyimpan…" : "Ganti password"}
        </button>
        {state?.error && (
          <span role="alert" className="text-sm text-red-700">
            {state.error}
          </span>
        )}
        {state?.ok && <span className="text-sm text-done">{state.ok}</span>}
      </div>
    </form>
  );
}
