import { notFound } from "next/navigation";
import { getSite } from "../../../lib/site";
import { requireEditor } from "../../../lib/cms/auth";
import { listEditorAccounts } from "../../../lib/cms/editor-accounts";
import { PageHelp } from "../page-help";
import { UserAccessForm } from "./form";
import styles from "./users.module.css";

export default async function Users() {
  const site = getSite();
  const actor = await requireEditor(site);
  if (!actor.manageUsers) notFound();
  const accounts = await listEditorAccounts(site, actor);

  return (
    <div className={styles.users}>
      <h1>Brukere</h1>
      <PageHelp>
        <ul>
          <li><strong>Skribent</strong> redigerer innhold og sender det til godkjenning.</li>
          <li><strong>Publiseringsansvarlig</strong> kan publisere egne sider og nyheter direkte og godkjenne innhold fra andre.</li>
          {site === "kirke" && <li><strong>Taleredaktør</strong> kan laste opp lyd og publisere egne, nye taler.</li>}
          <li>Velg <strong>Sperret</strong> og lagre for å stenge brukerens tilgang til redaksjonen.</li>
        </ul>
      </PageHelp>
      <section className="bk-panel" aria-labelledby="add-user">
        <h2 id="add-user">Legg til bruker</h2>
        <UserAccessForm site={site} />
      </section>
      <section className="bk-library" aria-labelledby="users-list">
        <h2 id="users-list">Brukeroversikt</h2>
        <ul className="bk-docs">
          {accounts.map(({ id, email, confirmed, banned, role, revision }) => (
            <li className={styles.user} key={id}>
              <div className="bk-doc-info">
                <strong>{email}</strong>
                <small>{accountStatus({ banned, role, confirmed })}</small>
              </div>
              {role === "administrator"
                ? <span>Administrator</span>
                : <UserAccessForm site={site} account={{ id, email, role, revision }} />}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function accountStatus({ banned, role, confirmed }: { banned: boolean; role: string; confirmed: boolean }) {
  if (banned) return "Sperret i Supabase";
  if (role === "disabled") return "Sperret";
  return confirmed ? "Aktiv" : "Venter på bekreftelse av e-post";
}
