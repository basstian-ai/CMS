import type { Role, Stage } from "../../../lib/cms/model";
import type { ContentItem } from "../../../lib/types";
import { PageHelp } from "../page-help";

export function ContentHelp({ kind, section, archive, isPeople, hasAudio }: {
  kind: ContentItem["kind"];
  section?: string;
  archive: boolean;
  isPeople: boolean;
  hasAudio: boolean;
}) {
  if (section === "forside") return (
    <PageHelp>
      <ol>
        <li>Oppdater <strong>Tittel</strong> og <strong>Ingress</strong> for velkomsten på forsiden.</li>
        <li>Velg bildet under <strong>Bilde</strong>. Lagre kladden og forhåndsvis forsiden.</li>
      </ol>
    </PageHelp>
  );
  if (section === "hovedmeny") return (
    <PageHelp>
      <ol>
        <li>Åpne <strong>Menypunkter i toppmenyen</strong> eller <strong>Menypunkter i hamburgermenyen</strong>. Bruk <strong>Legg til lenke</strong> og fyll inn <strong>Lenketekst</strong> og <strong>Adresse</strong>.</li>
        <li>Bruk <strong>Flytt opp</strong> for å endre rekkefølgen. Lagre kladden og sjekk menyen i forhåndsvisningen.</li>
      </ol>
    </PageHelp>
  );
  if (kind === "sermon") return (
    <PageHelp>
      <ol>
        {archive ? (
          <li>Oppdater <strong>Tittel</strong>, <strong>Taler</strong> eller <strong>Ingress</strong>. Arkivopptaket beholder opprinnelig dato og lydadresse.</li>
        ) : (
          <>
            <li>Fyll inn <strong>Tittel</strong>, datoen da talen ble holdt i <strong>Dato</strong> og navnet på taleren i <strong>Taler</strong>.</li>
            <li>Under <strong>Lyd</strong>, bruk <strong>{hasAudio ? "Bytt lydfil" : "Velg lydfil"}</strong> for å velge et godkjent MP3-opptak.</li>
          </>
        )}
        <li>Velg <strong>Lagre kladd</strong> og deretter <strong>Forhåndsvis versjon</strong>. Sjekk datoen og prøv å spille av opptaket.</li>
      </ol>
    </PageHelp>
  );
  return (
    <PageHelp>
      <ol>
        <li>Fyll inn <strong>Tittel</strong>, en kort <strong>Ingress</strong> og teksten på siden.</li>
        {kind === "page" && (
          <li>Under <strong>Sideoppsett</strong>, velg <strong>Leseside</strong> for sammenhengende tekst eller <strong>Seksjonskort</strong> for å dele opp teksten i kort. <strong>Underoverskrift i kortet</strong> deler teksten inni samme kort.</li>
        )}
        {isPeople && <li>Åpne en person under <strong>Personer</strong> for å oppdatere navn, rolle, gruppe eller portrett.</li>}
        {kind === "post" && <li>Bruk <strong>Nyhetsdato</strong> hvis nyheten skal vises med en annen dato enn publiseringsdatoen.</li>}
        <li>Åpne <strong>Forhåndsvis mens du skriver</strong> for å sjekke mobil- og skrivebordsvisningen.</li>
      </ol>
    </PageHelp>
  );
}

export function PublishingHelp({ role, stage, dirty, direct }: {
  role: Role;
  stage: Stage;
  dirty: boolean;
  direct: boolean;
}) {
  return (
    <PageHelp label="Hjelp med publisering">
      {direct ? (
        <ul>
          <li>Lagre kladden for å åpne forhåndsvisningen av denne revisjonen.</li>
          <li>Velg <strong>Publiser nå</strong> for å legge endringene ut på nettstedet med en gang.</li>
        </ul>
      ) : stage === "review" && !dirty ? (
        <ul>
          <li>Åpne <strong>Forhåndsvis versjon</strong> og sjekk innholdet før publisering.</li>
          {role === "writer" ? (
            <li>En annen publiseringsansvarlig må godkjenne denne versjonen.</li>
          ) : (
            <li>Velg <strong>Godkjenn og publiser</strong> for å publisere med en gang.</li>
          )}
          {role === "publisher" && (
            <li>Velg dato og klokkeslett i <strong>Publiser senere</strong> og trykk <strong>Godkjenn og planlegg</strong>.</li>
          )}
          {role === "publisher" && (
            <li>Skriv en <strong>Kommentar</strong> og velg <strong>Returner til skribent</strong> hvis saken trenger endringer.</li>
          )}
        </ul>
      ) : stage === "scheduled" && !dirty ? (
        <ul>
          <li>Se planlagt publiseringstid under <strong>Publisering</strong>. Klokkeslettet vises i Oslo-tid.</li>
          {role === "publisher" && <li>Bruk <strong>Stopp planlegging</strong> hvis tidspunktet må endres.</li>}
        </ul>
      ) : (
        <ol>
          <li>Velg <strong>Lagre kladd</strong> for å sjekke endringene i <strong>Forhåndsvis versjon</strong>.</li>
          <li>Velg <strong>Send til godkjenning</strong> når du er ferdig. {role === "sermon-publisher" ? "Da kan du godkjenne og publisere talen selv." : "Da blir saken synlig under Til godkjenning."}</li>
          {role === "publisher" && stage === "published" && !dirty && (
            <li>Bruk <strong>Avpubliser</strong> hvis du må fjerne saken fra nettstedet.</li>
          )}
        </ol>
      )}
    </PageHelp>
  );
}
