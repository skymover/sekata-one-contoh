"use client";

import { useActionState, useEffect, useRef } from "react";
import { createUser } from "@/actions/users";
import { TEAMS } from "@/lib/roles";

export function NewUserForm() {
  const [state, action, pending] = useActionState(createUser, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={action} className="card space-y-3 p-4">
      <div className="text-sm font-bold">Akun baru</div>
      {/* autoComplete off: ini akun orang lain, jangan diisi/disimpan password manager admin. */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="new_full_name">Nama</label>
          <input id="new_full_name" name="full_name" required autoComplete="off" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="new_email">Email</label>
          <input
            id="new_email"
            name="email"
            type="email"
            required
            autoComplete="off"
            spellCheck={false}
            className="input"
          />
        </div>
      </div>
      <div>
        <div className="label">Tim (boleh lebih dari satu)</div>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {TEAMS.map((t) => (
            <label key={t.key} className="check-row" title={t.desc}>
              <input type="checkbox" name="teams" value={t.key} defaultChecked={t.key === "spv"} />
              {t.label}
            </label>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>
          {pending ? "Membuat…" : "Buat akun"}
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
