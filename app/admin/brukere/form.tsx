"use client";

import { useActionState, useId } from "react";
import { saveUserAccess } from "./actions";
import styles from "./users.module.css";

const roles = [
  { value: "publisher", label: "Redaktør" },
  { value: "disabled", label: "Sperret" },
];

type Account = { id: string; email: string; role: string; revision: string | null };

export function UserAccessForm({ account }: { account?: Account }) {
  const [state, action, pending] = useActionState(saveUserAccess, {});
  const roleLabel = useId();
  return (
    <form action={action} className={styles.form} aria-label={account ? "Tilgang for " + account.email : undefined}>
      {account ? (
        <>
          <input type="hidden" name="id" value={account.id} />
          <input type="hidden" name="revision" value={account.revision ?? ""} />
        </>
      ) : (
        <label>E-postadresse
          <input name="email" type="email" autoComplete="off" required maxLength={254} defaultValue={state.email} />
        </label>
      )}
      {account ? (
        <label>
          <span id={roleLabel}>Tilgang</span>
          <select key={account.role} name="role" aria-labelledby={roleLabel} defaultValue={account.role === "disabled" ? "disabled" : "publisher"}>
            {roles.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      ) : <input type="hidden" name="role" value="publisher" />}
      <button className={account ? "bk-secondary" : undefined} disabled={pending}>
        {pending ? "Lagrer …" : account ? "Lagre tilgang" : "Legg til bruker"}
      </button>
      {state.error && <p role="alert">{state.error}</p>}
      {state.success && <p role="status">{state.success}</p>}
    </form>
  );
}
