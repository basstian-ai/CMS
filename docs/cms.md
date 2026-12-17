# Bruk redaksjonen

| Nettsted | Redaktørveiledning | Opplæringsvideo |
| --- | --- | --- |
| Bykirken | [Last ned PDF](redaktorveiledninger/bykirken.pdf) | [Se video (MP4)](redaktorveiledninger/bykirken.mp4) |
| Bykirken Kulturskole | [Last ned PDF](redaktorveiledninger/kulturskolen.pdf) | [Se video (MP4)](redaktorveiledninger/kulturskolen.mp4) |

Åpne `/admin` på nettstedet du skal oppdatere. Når e-postinnlogging er aktivert, logger du inn med e-postlenke og sekssifret kode fra autentiseringsappen. Bruk den e-postadressen som har fått tilgang til nettstedet. Tilgang og rolle tildeles på hvert nettsted. Kontoer med passord bruker personlig brukernavn, passord og engangskode. Finn eksisterende innhold med søk, innholdstype og publiseringsstatus. Google Calendar er redigeringsstedet for kalenderen.

Åpne **Hjelp på denne siden** for korte steg tilpasset siden og tilgangen din. I innholdsredigeringen finner du **Hjelp med publisering** ved publiseringsknappene.

For deg som publiserer taler på Bykirken finnes en egen [veiledning for innlogging, opplasting og publisering av nye taler](taler.md).

## Fra utkast til publisert side

1. Velg **Ny nyhet**, **Ny side** eller **Ny tale**. Skriv tittel, ingress og tekst. Nettadressen foreslås fra tittelen. En nyhet får dato ved publisering, og du kan velge en annen nyhetsdato. Marker tekst for å sette inn en lenke. Bruk knappene i tekstfeltet for mellomtitler og punktlister. Velg bilde eller MP3 fra mediebiblioteket. Nye taler trenger dato og godkjent MP3. Arkivtalene beholder opprinnelig lydadresse og dato når du redigerer teksten.
2. Velg **Lagre kladd** når du vil fortsette senere eller forhåndsvise resultatet. Ved avbrudd tar fanen vare på påbegynt tekst når nettleseren tillater det. En lagret kladd kan åpnes av redaksjonen fra andre enheter. Forhåndsvisningen viser valgt revisjon på nettstedet. Du kan sammenligne med publisert versjon, forkaste kladden eller hente tilbake en tidligere versjon.
3. Som **Redaktør** kan du velge **Publiser nå** direkte fra redigeringen eller fra en lagret kladd på begge nettsteder. Bruk **Send til godkjenning** hvis saken skal ligge i kø for gjennomgang eller publiseres senere. Under **Til godkjenning** kan du publisere, returnere til kladd eller velge **Godkjenn og planlegg**. Du kan behandle egne saker, også forslag fra assistenttilkoblingen din. Velg et fremtidig tidspunkt i nettleserens lokale tid. Planlagt tidspunkt vises i Oslo-tid. Bruk **Stopp planlegging** for å ta en planlagt revisjon tilbake til kladd. Gjeldende versjon er synlig frem til endringen publiseres.
4. Bruk **Avpubliser** for å trekke innhold tilbake. For å gjenbruke en eldre versjon, velg **Bruk som ny kladd** i historikken. Gjennomgå kladden og velg **Publiser nå** når den er klar. Du kan også sende den til godkjenning for å planlegge publiseringen. Varsle driftsansvarlig ved tilbaketrekking av en lydfil eller et bilde som også er tilgjengelig via en direkte filadresse.
5. Ved konflikt, kopier egen tekst, last nyeste versjon og sammenlign. Nettverksfeil kan bety at lagringen allerede er gjennomført. Samme knapp med uendret innhold kan prøves igjen uten dobbelt publisering.

Under **Sideoppsett** kan du velge **Leseside** for sammenhengende tekst eller **Seksjonskort** for en oversikt over flere temaer. Hver mellomtittel og teksten som følger den, samles i et kort. Tekst før første mellomtittel vises over kortene. **Automatisk** bruker seksjonskort på Om oss og leseside på vanlige sider.

Med **Seksjonskort** starter **Nytt kort** (`##`) et kort. **Underoverskrift i kortet** (`###`) deler teksten inni kortet. På en leseside heter valgene **Mellomtittel** og **Underoverskrift**. Bruk H2–H6 i teksten, **Fet** eller **Kursiv** for utheving, `- ` for punktliste, `1. ` for nummerert liste, `> ` for sitat og `[tekst](adresse)` for lenke. Vanlige tekstlinjer beholder hvert sitt avsnitt. Skriv `1\. Korinterbrev` når tallet er en del av teksten. HTML og Markdown-tabeller vises som tekst med varsel.

Åpne **Forhåndsvis mens du skriver** og velg **Mobil** eller **Skrivebord** for å se ulagrede endringer i sidemalen. Publiseringspluginen har samme formatbeskrivelse i tekstfeltet. Kall `check_format` med utkastets tekst, sti, innholdstype og sideoppsett. Svaret inneholder overskriftene i hver seksjon og eventuelle varsler med linjenummer.

Feltet **Bilde** velger hovedbildet ved siden av tittelen og ingressen. For flere bilder setter du markøren på ønsket linje i tekstfeltet og velger **Bilde i teksten**. Velg et bilde og beskriv kort hva det viser i **Alternativ tekst**. Bildet legges på en egen linje. Bruk forhåndsvisningen av kladden for å se oppsettet slik leserne får det.

Bruk **Forside** til velkomsttekst og bilde, og **Hovedmeny** til lenker og rekkefølge. Begge forhåndsvises på forsiden. På kirkens nettsted åpner **Personer** personlisten på Om oss. Der kan du endre navn, rolle, gruppe og portrett. Kulturskolens side `/pamelding` samler semesterets påmeldingsinformasjon. På beskyttede `/login/moterapport` kan en person i rapportgruppen lese siste interne rapport. Bare gruppe­medlemmer med publiseringsrett kan lagre rapporttekst her. Begrens personopplysninger til det behandleransvarlig har godkjent. Avtalt slettefrist gjelder også historikk og sikkerhetskopier.

## Opplasting og tilbaketrekking

Opplasteren registrerer filnavn, type og forventet størrelse før filen går til privat Blob-lager. Etter opplasting bekrefter en innlogget nettleser at det reserverte objektet finnes med riktig sti, filtype og byteantall. «Kontroller mottatt fil på nytt» gjenopptar dette ved nettverksfeil. Beskyttet Preview kan dermed gjøre ferdig opplastingen selv når Blob sin servermelding blir stanset.

Redaktører kan kontrollere og godkjenne både bilder og MP3-filer de selv har lastet opp. Godkjenning gir filen en offentlig adresse. En ny episode kommer i podkastfeeden først når en tale med opptaket og publiseringsdatoen publiseres.

Ved bortfall av rettighet velger en publiseringsansvarlig **Trekk filen tilbake**, angir begrunnelse og bekrefter. Filen sperres i det samme registeret som håndhever publisering. Eksisterende offentlige sider utelater bildet, spilleren og lenkene til filen. Offentlig kopi og privat original slettes ved deres reserverte stier i riktig lager. Hvem, når og hvorfor bevares med medieposten. En pågående godkjenning eller midlertidig slettingsfeil kan vise **Tilbaketrekking pågår**. Fullfør fra mediebiblioteket eller via den tidsstyrte vedlikeholdsjobben. Verifiser direkteadressen etter Blob/CDN-invalideringen. Tidligere nedlastede kopier må håndteres separat ved behov.

## Administrer brukere i redaksjonen

1. Åpne **Brukere** i redaksjonsmenyen som administrator. Skriv inn e-postadressen og velg **Legg til bruker**. Nye brukere får rollen **Redaktør**. Eksisterende aktive skribenter, publiseringsansvarlige og taleredaktører får redaktørrettigheter på nettstedet der de har tilgang.
2. Be brukeren åpne `/admin`, be om en innloggingslenke og åpne den i samme nettleser. Første gang bekrefter brukeren e-postadressen og setter opp autentiseringsappen. Den første e-posten kan hete «Tilbakestill passord». Lenken fører til tofaktoroppsettet.
3. Velg **Sperret** og **Lagre tilgang** for å stenge tilgangen. Velg **Redaktør** for å åpne den igjen. Etter en tilgangsendring må brukeren logge inn på nytt.

Driftsansvarlig tildeler administratortilgang. Kontoer med brukernavn og passord opprettes med prosessen nedenfor.

## Opprett kontoer med passord

Kjør lokalt fra prosjektmappen med én kommando per **faktisk person**.

```sh
node scripts/cms-account.mjs skribent writer kirke
node scripts/cms-account.mjs ansvarlig publisher kirke,skole
node scripts/cms-account.mjs rapportleser reader kirke --reports
```

Kommandoen lager en tilfeldig passfrase, separat TOTP-nøkkel og en privat fil i `.bk-local/` for brukeren. Overlever opplysningene konfidensielt, registrer nøkkelen i autentiseringsappen og fjern klartekstfilen etter overleveringen. `--reports` kan også tildeles en publiseringsansvarlig som skal oppdatere rapporten. Ingen av kontoene er opprettet automatisk av programmet.

I utvikling leses kontolisten fra `.bk-local/users.json`. I produksjon settes innholdet i dette JSON-dokumentet som en hemmelig **BK_CMS_USERS** i det aktuelle Vercel-miljøet. Listen har scrypt-hasher med individuelt salt, TOTP-nøkler og tilgang per domene. Oppbevar den som en hemmelighet. Kontoendring eller fjerning slår inn når den nye miljøkonfigurasjonen er utrullet. Verifiser den aktive produksjonsutgivelsen og begrens tilgangen til tidligere utgivelser. Ved akutt tilbakekalling kan driftsansvarlig også fjerne personens aktive sesjoner i riktig database. Sesjonene ligger under navn som begynner med `session:`, og personens ID står i verdien. Ved glemt innlogging opprettes nye personlige legitimasjonsopplysninger i den beskyttede kontolisten og gammel tilgang tilbakekalles. Det finnes ingen delt administratorkonto.

## Lagring og miljø

- **BK_SITE** velger `kirke` eller `skole`. I produksjon lagrer CMS-et i Supabase når `SUPABASE_URL` og `SUPABASE_SECRET_KEY` er satt. `BK_DATABASE=supabase` velger Supabase i andre miljøer. Oppsettet står i [Drift og lansering](drift.md). Uten Supabase brukes Upstash, og da settes REST URL og token for hvert miljø. `BK_KIRKE_UPSTASH_REDIS_REST_URL/TOKEN` eller `BK_SKOLE_UPSTASH_REDIS_REST_URL/TOKEN` har prioritet. `UPSTASH_REDIS_REST_URL/TOKEN` og `KV_REST_API_URL/TOKEN` støttes også. «URL/TOKEN» betyr to separate variabler. Upstash-tokenet må støtte serverkallene GET, SET, hashes, lister, TTL og EVAL. Ingen hemmelighet har NEXT_PUBLIC-prefiks.
- Bruk separate databaser for Preview og Production. Nøkler inneholder i tillegg miljø og nettsted. Deaktiver eviction i Upstash. I utvikling uten database brukes en lokal fil i `.bk-local/` med atomisk navnebytte og lås per nettsted. Ved uventet avsluttet lokal prosess kan en `.lock`-mappe bli liggende. Stopp lokale skrivere og fjern den tomme låsmappen før du prøver igjen.
- En Vercel Preview uten Redis-tilkobling og uten `BK_DATABASE=supabase` viser automatisk bare klarert grunninnhold og avviser skriving. For eksplisitt skrivebeskyttet Vercel Preview settes `BK_READONLY_PREVIEW=1`. Denne viser klarert grunninnhold uten databasen og avviser endring. For å prøve hele redaksjonen i Preview brukes separat testdatabase, separate syntetiske kontoer og skrivebeskyttet modus av. Aktivér Vercel Deployment Protection.
- `CRON_SECRET` beskytter tidsstyringen. Kall `GET /api/editor/scheduled` med Bearer-header fra planlagt jobb. Jobben publiserer høyst 30 forfalte og fremdeles godkjente revisjoner per kjøring. Frekvens og Vercel-plan styrer forsinkelsen etter angitt tidspunkt. Ugyldig kilde eller tilbakekalt godkjenner gir 503 med antall saker som krever redaksjonell oppfølging.
- Eksport/restore av Upstash skal omfatte hele nettstedets nøkkelsett. `scripts/backup.mjs` dekker bare Upstash. Når produksjon lagrer i Supabase, sikres CMS-dataene med Supabase-prosjektets egne sikkerhetskopier, som må omfatte skjemaet `bk_cms_private`. Ta også med klarert versjon av grunninnholdet og eget medielager. Gjenopprett i tom, isolert testdatabase, fjern sesjoner, engangskodehistorikk og planlagte jobber som ikke lenger er gyldige, sett aktuelle tilbakekallinger i kraft og sammenlign sist publiserte revisjoner mot journalen før åpning. Før rå gjenopprettingskopier utenfor Git.

## Bruk Codex, ChatGPT og Claude

Verktøyadressen er `https://<nettsted>/api/assistant`. Serveren tilbyr MCP over HTTP med JSON-svar. Meldinger sendes med metode POST. En redaktørkonto må ha en egen assistenttildeling i **BK_CMS_USERS**. Tildelingen knytter tilgangen til personen, nettstedene på kontoen og klienten, for eksempel Claude. Med vanlig forslagstilgang kan klienten lese delte, publiserte innholdselementer, foreslå endringer i delt innhold og foreslå nytt innhold. På begge nettsteder kan egne rettigheter gi videre tilgang til publiserte sider, nyheter eller menyer som trengs til de aktuelle handlingene. Private rapporter, skjema, upubliserte kildetekster, brukerlister og journal kan ikke hentes via verktøyet.

**Personlig Bearer-token.** For klienter som støtter dette, opprett et eget token ved å kjøre eksempelvis `node scripts/cms-assistant.mjs skribent codex offentlig-innholds-id`. Installer tokenet gjennom klientens hemmelighetslager. Listen kan stå tom hvis brukeren bare skal foreslå nytt innhold. Samme prosess kan brukes med klientnavn `claude` eller `chatgpt` når tilkoblingsmåten støtter Bearer. Last opp den oppdaterte **BK_CMS_USERS**-listen og rull ut. Kopier aldri tokenet til chat eller et delt repo.

**Innebygd OAuth for ChatGPT, Claude og Codex.** Den samme personlige CMS-innloggingen og engangskoden kan brukes til klientens MCP-tilkobling. Først opprettes personen med kontokommandoen ovenfor. Ved e-postinnlogging må assistentkontoens ID i **BK_CMS_USERS** være den samme som brukerens Supabase-ID. Logg inn med e-postlenke og tofaktor fra samtykkesiden, og gå tilbake til den opprinnelige fanen for å godkjenne klienten. Personlig Bearer-token støttes også. I klientens oppsett velges OAuth med manuelt registrert klient. Kopier den eksakte HTTPS-returadressen klienten viser og kjør:

```sh
node scripts/cms-oauth-client.mjs skribent chatgpt 'https://<eksakt-returadresse-fra-klienten>' offentlig-innholds-id
```

Erstatt klientnavn og returadresse for Claude eller Codex. Sett **BK_ASSISTANT_RESOURCE** til nettstedets fullstendige HTTPS-adresse med stien `/api/assistant`. Sett **BK_ASSISTANT_CLIENTS** fra den private filen `.bk-local/oauth-clients.json` og oppdater **BK_CMS_USERS** fra `.bk-local/users.json` i riktig Vercel-miljø. Rull ut konfigurasjonen og sett klient-ID (f.eks. `bk-chatgpt`) og klienthemmelighet fra den lokale, private filen i klientens konfigurasjon. La **BK_ASSISTANT_ISSUER** være tom ved bruk av innebygd autorisering. Åpne tilkoblingen, logg inn i CMS og godkjenn klientens tilgang for riktig konto og nettsted. Serveren krever PKCE/S256 og eksakt forhåndsregistrert returadresse. Engangskoden varer tre minutter, tilgangstoken én time og roterende fornyelse maksimalt tolv timer per samtykke. Verktøyrettigheter kontrolleres på nytt ved hvert kall. Returadresser og personlige tildelinger kan oppdateres med samme kommando. Fjern en tildeling for å tilbakekalle tilgang. OAuth-koder og tokens er unntatt ordinær backup.

**Eksisterende identitetsleverandør.** Alternativt kan organisasjonen bruke sin godkjente OAuth-leverandør. Registrer den aktuelle klientens faktiske returadresse og bruk Authorization Code med PKCE. Sett **BK_ASSISTANT_ISSUER** til den eksakte utstederen, **BK_ASSISTANT_JWKS_URL** til leverandørens HTTPS-nøkkelsett og **BK_ASSISTANT_RESOURCE** til MCP-endepunktets offentlige HTTPS-adresse. Tilbyderens tilgangstoken må være signert med RS256 og ha riktig utsteder, audience, utløp, scope `bk:propose`, stabil brukeridentitet i `sub` og klientidentitet i `client_id` eller `azp`. På brukeroppføringen angis `oauthSub` og en oppføring i `assistants` med `client`, `oauthClientId` og `shareIds`. Sett egne klientregistreringer, ressursadresser og tilganger per nettsted/miljø. Discovery finnes på `/.well-known/oauth-protected-resource/api/assistant`. Klientens plan og administrator kan kreve særskilt aktivering av egne MCP-integrasjoner. [MCP-autorisasjon](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) · [HTTP-transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

### Besøksstatistikk i Claude og ChatGPT

Med lesetilgang til statistikk kan du for eksempel spørre «Hvilke fem sider hadde flest visninger de siste sju hele dagene, og hvordan endret besøkstallet seg fra uka før?» På Bykirkens nettsted kan du også spørre hvor mange ganger noen startet en tale i nettspilleren.

Verktøyet `get_analytics` gir samlede tall for hele nettstedet, også for sider utenfor `shareIds`. Det gir ingen ekstra tilgang til å lese sidetekster eller publisere. Tilgangen må [aktiveres for hver tilkobling](drift.md#besøksstatistikk-i-cms). Når du kobler til med innebygd OAuth, viser samtykkesiden om klienten kan lese statistikk.

Når `period` er utelatt eller satt til `null`, henter verktøyet de siste 30 hele UTC-døgnene. Du kan velge `7-dager`, `30-dager`, `i-dag`, `i-gar` eller en dato som `2026-11-15`. Enkeltdager følger norsk tid. Svaret inneholder besøkende, totalt antall sidevisninger og inntil fem sidestier med flest visninger. For 7 og 30 dager får du også dagstall og tall fra forrige periode når de finnes. Samme person kan telles på nytt hver dag. Verdien `null` i svaret betyr at målingen mangler, mens `0` er et målt nulltall.

### Direkte publisering av nyheter

Direkte publisering, menyendring og avpublisering krever rollen `publisher` på det aktuelle nettstedet under kontoens `sites` i **BK_CMS_USERS**. Angi nettstedene for de direkte rettighetene på den enkelte assistenttildelingen med for eksempel `"publishSites": ["skole"]` eller `"publishSites": ["kirke", "skole"]`. Utelates feltet, gjelder direkte rettigheter bare kirken, som i tidligere versjoner. Tilkoblingens verktøyliste viser hvilke rettigheter den har.

For å gi en personlig assistenttilkobling tilgang til å publisere nye nyheter, sett `"publishNews": true` på den aktuelle oppføringen i `assistants`. Oppdater produksjonskonfigurasjonen og rull ut. Ved innebygd OAuth må eieren koble til på nytt etter at kontokonfigurasjonen er endret. Oppdater verktøylisten i klienten etter utrulling.

`publish_news` brukes når brukeren ber om å publisere. Det publiserer en ny nyhet under `/nyheter/` eller et uendret forslag til en ny nyhet fra samme person og klient. Svaret gir revisjonsnummer og offentlig nettadresse. Bruk samme `requestId` ved gjentakelse av samme publisering. Redaksjonens journal viser hvem som publiserte og hvilken klient som gjorde det. Fjern `publishNews` fra klientoppføringen og rull ut for å trekke tilbake direkte publiseringstilgang.

### Rette publiserte nyheter

Med egen rettighet til å rette nyheter kan du for eksempel be «Rett både e-postadressen og lenken nederst i stillingsannonsen og publiser». Assistenten finner saken med `search_content`, leser `get_content` og sender ID, grunnrevisjon, kommentar, forespørsels-ID og bare de endrede feltene til `update_news`. Verktøyet tar imot hele felt for tittel, ingress og brødtekst. Det beholder dato, bilde, nettadresse og separate lenker. Ved tidsavbrudd gjentas samme kall med samme `requestId`.

Hvis noen allerede jobber med saken, må redaksjonen avklare endringen først. Ved en nyere publisering må assistenten lese saken på nytt og kontrollere rettelsen. Avpubliserte saker kan ikke rettes med dette verktøyet. Se [driftsveiledningen](drift.md) for tildeling.

### Direkte side- og menyredigering

Sett `"publishPages": true` og `"publishMenu": true` på den samme personlige klientoppføringen i `assistants` for å gi klienten disse rettighetene. Rull ut oppdatert konfigurasjon, koble til på nytt ved innebygd OAuth og last inn verktøylisten i klienten. Tilgangene kan tildeles og trekkes tilbake hver for seg.

`publish_page` kan publisere en ny side, endre en publisert side eller publisere et eget forslag. Bruk `search_content` og `get_content` for å finne den publiserte siden og grunnrevisjonen. Oppgi bare feltene som skal endres. Felter som utelates, beholdes. En kladd, et annet forslag til godkjenning eller en planlagt revisjon stanser direkte sidepublisering. Forsiden har egen redigering i CMS.

`get_menu` henter gjeldende toppmeny og hamburgermeny i publisert rekkefølge. `publish_menu` kan endre én eller begge listene. Den første listen styrer de opptil seks lenkene i toppmenyen. Tilpass hamburgermenyen ved å angi hele listen i ønsket rekkefølge. Før en side legges til i menyen, publiser siden og bruk nettadressen publiseringen returnerer. Endringene journalføres med bruker og klient.

### Avpublisering og fjerning av menypunkter

Sett `"withdrawContent": true` på den personlige klientoppføringen for å gi tilgang til `unpublish_content` på det valgte nettstedet. Rull ut oppdatert konfigurasjon, koble til på nytt ved innebygd OAuth og last inn verktøylisten i klienten. Bruk `search_content` og `get_content` for å finne en publisert nyhet eller vanlig side og grunnrevisjonen. Forsiden og hovedmenyen har egne redigeringsfunksjoner. Avpublisering fjerner innholdet fra nettstedet og beholder historikken i CMS. En kladd, et forslag til godkjenning eller en planlagt revisjon stanser avpublisering.

`remove_menu_item` bruker den eksisterende `publishMenu`-rettigheten. Hent menyen med `get_menu`, og oppgi den eksakte lenkeadressen og hvilken av menyene menypunktet skal fjernes fra. Øvrige punkter beholder rekkefølgen sin. Siden lenken peker til, håndteres med en egen publiseringshandling.

**Redaksjonell prøve.** Koble til med personlig tilgang og be om å korte ned ingressen på en frigitt nyhet. `search_content` finner den, `get_content` leverer publiserte felt og basisrevisjon, og `propose_change` sender foreslått dokument til godkjenningskøen. Bruk en stabil `requestId` ved gjentakelse. Svaret inneholder revisjonsnummer og adresse som åpnes etter personlig CMS-innlogging. `get_status` lar klienten følge sitt eget forslag. Åpne forslaget under **Til godkjenning** i CMS. Du kan forhåndsvise, redigere og publisere forslaget selv. For dette eksempelet, en endring av en eksisterende nyhet, skjer publiseringen i CMS. En ren tekstklient kan levere et ufølsomt utkast som redaktøren limer i editoren, med klientens navn i kommentaren. Før godkjent klient brukes med reelle data, gjennomfør hele prøven med syntetiske data og kontroller datavilkår og logginnstillinger.

## Kontroller i prosjektet

`npm test` kontrollerer konflikt ved samtidige endringer, rollegrenser, revisjon, godkjenning, avpublisering, AI, tidsplan, TOTP og nettadresser med isolert testlager. Personlig innlogging og tilkobling i den enkelte AI-konto prøves i det valgte miljøet med egne personlige tillatelser. En som bare skal lese møterapporter logger inn via `/login/moterapport`.
