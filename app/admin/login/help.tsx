import { PageHelp } from "../page-help";

export function PasswordLoginHelp() {
  return (
    <PageHelp>
      <ol>
        <li>Skriv inn <strong>Brukernavn</strong> og <strong>Passord</strong> for kontoen din.</li>
        <li>Hvis kontoen bruker tofaktor, skriv de seks sifrene fra autentiseringsappen i <strong>Engangskode</strong> før du velger <strong>Logg inn</strong>.</li>
      </ol>
    </PageHelp>
  );
}
