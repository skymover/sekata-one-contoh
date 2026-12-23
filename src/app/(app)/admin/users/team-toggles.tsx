"use client";

import { useTransition } from "react";
import { setUserTeams } from "@/actions/users";
import { TEAMS, type Team } from "@/lib/roles";

export function TeamToggles({ userId, teams }: { userId: string; teams: Team[] }) {
  const [pending, start] = useTransition();
  return (
    <div className={`flex flex-wrap gap-2 ${pending ? "opacity-60" : ""}`}>
      {TEAMS.map((t) => {
        const on = teams.includes(t.key);
        return (
          <button
            key={t.key}
            type="button"
            disabled={pending}
            title={t.desc}
            aria-pressed={on}
            onClick={() =>
              start(() => setUserTeams(userId, on ? teams.filter((x) => x !== t.key) : [...teams, t.key]))
            }
            className={`chip ${on ? "border-accent bg-accent text-accent-ink" : "hover:bg-bg"}`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
