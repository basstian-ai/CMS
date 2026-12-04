# Drift og lansering

Stian forvalter Vercel-prosjektet `cms` og databasen. En Vercel Preview kan brukes uten domenebytte. Beskytt miljøet med Vercel Authentication. Hvert nettsted får en fast `BK_SITE` og egne produksjonsressurser. Skolens produksjonsutgivelse besluttes separat. Lokale prøvepassord gjelder bare lokalt.

Begge nettstedene bygges og testes i hver pull request til `main`. Ved manuell skoleutgivelse velger utgivelsesansvarlig en versjon fra `main` som har bestått kontrollene. Bygg fra en ren utsjekk av denne versjonen og registrer hele commit-ID-en i Vercel med `--meta sourceCommit="$(git rev-parse HEAD)"`. Kontroller at Vercel viser samme ID og prosjektet `bykirken-kulturskole` før utgaven får skolens domene.

## Klargjøringen 30. november 2026

Begge forhåndsvisningene i Vercel-prosjektet `cms` har Vercel-innlogging og bruker den separate Upstash-databasen `bykirken-cms-preview` i Frankfurt. Kirke og skole bruker hvert sitt nøkkelrom. Automatisk oppgradering og utkastelse av data er slått av på testdatabasen. Prøveidentitetene er knyttet til utviklingsgrenen og skal utløpe ved avsluttet akseptansetest. Fjern prøvevariablene og redaktørtilgangen når miljøet avvikles.

| Kontrollert i testmiljø | Resultat |
|---|---|
| Basisinnhold installert og kontrollert ved ny kjøring | 583 oppføringer for kirken og 15 for skolen |
| Publisering gjennom begge nettsteder | Personlige engangskoder, to ulike redaksjonsroller, forhåndsvisning, publisering og tilbaketrekking er prøvd. Den andre siden fikk aldri artikkelen. |
| Kalender | Publisisten hentet den offentlige Google-kalenderen fra CMS-et i Vercel. |
| Sikkerhetskopi | Begge nettstedene i den faktiske Upstash-testdatabasen ble eksportert, kryptert og lest tilbake med integritetskontroll. Gjenoppbygging av en tom database er i tillegg prøvd isolert med testdata. |
| Podkast | Offentlig kildegrunnlag gir 546 talesider. Alle 75 GUID-er i abonnentfeeden er kontrollert i Vercel. 545 lokale lydfiler på til sammen 14,59 GB er dekodet og sjekksummene verifisert på Mac-en. Ett arkivopptak mangler. Den historiske lydverten svarte HTTP 401. |

For å prøve redigering, åpne `/admin` på ønsket Vercel-forhåndsvisning. Logg først inn hos Vercel med tilgang til prosjektet. Prøveskribenten og prøveredaktøren har separate innloggingsark på prosjektets Mac under `.private/preview-accounts/`. Bruk hvert sitt nettleserprofilvindu. Skjermet kildeinventar og de 34 unike opptakene som trenger avklaring, ligger lokalt under `.private/migration/`.

## Oppsett per nettsted og miljø

| Område | Konfigurasjon og prøve |
|---|---|
| Redaksjon | Sett `SUPABASE_URL` og `SUPABASE_SECRET_KEY` bare i produksjonsmiljøet for det aktuelle nettstedet. E-postinnlogging bruker også `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. De eldre variablene `SUPABASE_SERVICE_ROLE_KEY` og `NEXT_PUBLIC_SUPABASE_ANON_KEY` støttes under nøkkelbyttet. Bruk egne testressurser ved testing med `BK_DATABASE=supabase`. I en lesevisning med `BK_READONLY_PREVIEW=1` kommer data fra de klarerte filene i repoet. Sett `BK_CMS_USERS` med personlige MFA-kontoer. Test redigering med to personer, tilbakekalling og gjenoppretting. |
| Kalender | Legg til `GOOGLE_CALENDAR_ICS_URL` fra Bykirkens offentlige Google-kalender og `CRON_SECRET`. Beskrivelsesfeltet i kalenderen vises på arrangementssiden. Sist innleste, rensede kalender ligger i data/calendar.json og er tilgjengelig ved første oppstart. Den automatiske synken erstatter uttrekket atomisk ved vellykket import. Deltakerfelt og private avtaler utelates. |
| Tidsstyring | Vercel-prosjektet bruker Pro. Kalenderen oppdateres hvert kvarter og publiseringskøen hvert minutt i produksjon. Et godkjent tidspunkt er tidligste publisering. Funksjonene kjøres i Frankfurt. Begge endepunktene krever Authorization: Bearer med CRON_SECRET. Hvis skolen bruker samme oppsett, fjern kirkens kalendersynk fra skolens prosjekt. |
| Arkivlyd | Bekreft en fungerende offentlig HTTPS-opprinnelse som overlever DNS-bytte. Sett `BK_AUDIO_BASE_URL` til en katalog med de eksakte filnavnene. Alternativt kopieres kun klarerte filer til Blob med verktøyet under. Sett `BK_ARCHIVE_BLOB_ORIGIN` til det offentlige Blob-lagerets HTTPS-origin. Avprøv alle historiske adresser på nytt. |
| Nye medier | Koble ett privat og ett offentlig Vercel Blob-lager. Testmiljøet bruker Vercels prosjektkoblinger med `BK_PRIVATE_BLOB_READ_WRITE_TOKEN` og `BLOB_READ_WRITE_TOKEN`. Ved manuell konfigurasjon støttes også `BK_PRIVATE_BLOB_TOKEN` for privatlageret. Bruk separate lagre for test/produksjon. Prøv en kort, ikke-personlig MP3. Skribenten laster opp privat, en annen publisist åpner/kontrollerer fil og rettighet, godkjenner og bruker offentlig adresse i CMS. Verifiser tilbaketrekking og direkte URL-sletting i Blob ved rettighetsbortfall. |
| Kontakt og påmelding | Velg godkjent avsender, mottaker og databehandler. Konfigurer `RESEND_API_KEY`, `BK_CONTACT_FROM`, `BK_CONTACT_TO` og `BK_CONTACT_SALT`. Senderdomenet må være bekreftet av eier. Bruk testpostkasse i Preview. Skoleleder angir åpen Checkin-påmelding i `BK_CHECKIN_URL` og siste dato i `BK_CHECKIN_UNTIL`, eller publiserer skolens egen påmeldingsside. |
| Skjermet informasjon | Gi eksplisitt rapportgruppe og legg inn klarert rapport via den skjermede flaten. Redaksjonen må avklare eventuelle gamle behov for innsending og mottak. Tidligere skjema-/rapportdata følger ikke med i Git. |

**Installer datalageret i Supabase.** Kjør migreringen i `supabase/migrations/` i Supabase-prosjektet som er koblet til produksjon. Produksjon starter med basisinnholdet fra Git og lagrer redaksjonelle endringer i `bk_cms_private`. Supabase-sikkerhetskopiene må inkludere skjemaet `bk_cms_private`.

**Bruk eksisterende Supabase-kontoer i kirkens redaksjon.** Sett `BK_SUPABASE_EDITOR_IDS` til en kommaseparert liste over godkjente bruker-ID-er, og `BK_SUPABASE_EDITOR_ORIGIN` til produksjonsadressen. Supabase må tillate samme adresse med `/auth/callback` som returadresse. Brukeren logger inn med en e-postlenke i samme nettleser og en kode fra autentiseringsappen. Første innlogging krever oppsett av autentiseringsappen. Supabase-profilens rolle avgjør om kontoen kan skrive eller publisere. Tilgang til skjermet møterapport tildeles separat.

**Aktiver brukeradministrasjon for kirken.** Kjør migreringen `202612020002_cms_editor_access.sql` i riktig Supabase-prosjekt. Behold minst én bekreftet konto med rollen `admin` i `public.profiles` og bruker-ID i `BK_SUPABASE_EDITOR_IDS`. Sett så `BK_CMS_MANAGE_USERS=1` på kirkens Vercel-prosjekt og rull ut. Kontoen får **Brukere** i redaksjonsmenyen og kan tildele skribent-, publiserings- og taleredaktørtilgang. Redaksjonsrollen for øvrige e-postkontoer hentes først fra CMS-et og deretter fra den eldre konfigurasjonen. Behold funksjonen aktivert etter at tilganger er endret, slik at eldre oppføringer i miljøvariablene ikke åpner sperret tilgang igjen. E-postmalen for passordgjenoppretting brukes ved første innlogging for ubekreftede kontoer. Behold `{{ .ConfirmationURL }}` i malen og tillat nettstedets `/auth/callback` som returadresse i Supabase. Bruk separate Supabase-prosjekter til prøver og produksjon, siden oppretting av en ny Auth-konto gjelder hele prosjektet.

**Aktiver e-postinnlogging og brukeradministrasjon for Kulturskolen.**

1. Bekreft hvilket datalager skoleprosjektet bruker, og ta en sikkerhetskopi. Bruk skolens eksisterende Supabase-prosjekt dersom CMS-et allerede lagrer innhold der. Ved overgang fra Redis må skolens CMS-data flyttes og kontrolleres før datalageret byttes. Kjør migreringene til og med `202612040001_cms_school_editor_access.sql` i skolens Supabase-prosjekt.
2. Opprett eller identifiser minst én bekreftet Auth-konto for skolens administrator. Sett kontoens bruker-ID i `BK_SUPABASE_SCHOOL_ADMIN_IDS` på skolens Vercel-prosjekt. Flere administratorer kan oppgis med komma. Skoleadministratorer tildeles her og øvrige roller i **Brukere**.
3. Sett `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` fra samme Supabase-prosjekt og `BK_SUPABASE_EDITOR_ORIGIN=https://www.bykirkenkulturskole.no`. Tillat `https://www.bykirkenkulturskole.no/auth/callback` som returadresse i Supabase. Kontroller levering av både innloggingslenke og første innlogging via e-postmalen for passordgjenoppretting. Behold `{{ .ConfirmationURL }}` i malene. Ved prøve i Preview brukes en fast HTTPS-adresse, et eget Supabase-prosjekt og `BK_DATABASE=supabase`.
4. Før aktivering kartlegger du skolekontoenes e-postadresser og roller. Sjekk publiseringskøen og avtal ny godkjenning av planlagte saker som har gammel godkjenner-ID. Sett `BK_CMS_MANAGE_USERS=1` og rull ut. Når både funksjonen og skoleadministratorene er konfigurert, ber skole-CMS-et om e-postlenke og tofaktor, og tidligere passordsesjoner for redaktører avsluttes.
5. Logg inn som skoleadministrator og tildel de kartlagte rollene i **Brukere**. Prøv første og senere innlogging med autentiseringsapp, rolleendring og sperring. Prøv at en konto med tilgang til begge nettsteder bare mister skoletilgangen når den sperres i skolens redaksjon. For en planlagt sak fra en tidligere konto velger en publiseringsansvarlig **Stopp planlegging**, får saken sendt inn igjen og godkjenner den på nytt med e-postkontoen. Sjekk eventuelle separate assistenttilganger i `BK_CMS_USERS` før gamle skoleoppføringer fjernes.

**Installer basisinnhold i Redis-forhåndsvisningen.** Med riktige miljønøkler, valgt `BK_SITE` og `BK_IMPORT_ENV=preview`, kjør `node scripts/publish-base.mjs` for å sammenligne mot databasen. `--apply` installerer den rensede basisutgaven og bytter aktivt fingeravtrykk atomisk. En omkjøring med samme innhold gjør ingen endring. Rettelser til en publisert rad går via CMS og bevarer revisjonshistorikken.

**Flytt lyd i kontrollerte puljer.** Med `BK_LOCAL_AUDIO_DIR` satt gjør `node scripts/stage-audio.mjs` en lokal hash- og størrelseskontroll. Etter godkjenning av kostnad og rettighet bruker `node scripts/stage-audio.mjs --upload-approved` den offentlige Blob-nøkkelen. Verktøyet gjenbruker uforanderlige objektstier og tester Range. Kjør det igjen etter avbrudd. Kildelisten kommer fra den gjeldende klarerte importen. Ingen FTP-tjeneste eller konto åpnes. En HTTP 401 fra en gammel lydadresse krever avklart alternativ levering før domenebyttet.

## Besøksstatistikk i CMS

Aktiver Web Analytics i Vercel-prosjektet for det aktuelle nettstedet. Sett `BK_ANALYTICS_ENABLED=1` og `BK_ANALYTICS_TOKEN` i prosjektets produksjonsmiljø. Bruk et Vercel-tilgangstoken med tilgang til prosjektets team, og sett `BK_ANALYTICS_TEAM_ID` for et teamprosjekt. Prosjektet må eksponere Vercels systemvariabler, slik at applikasjonen får `VERCEL_PROJECT_ID` og `VERCEL_ENV`. Rull ut på nytt. [Aktivering](https://vercel.com/docs/analytics/quickstart) · [Vercel Web Analytics API](https://vercel.com/docs/analytics/web-analytics-api)

Redaksjonsoversikten viser unike besøkende, en dagsgraf og stolper for de fem mest besøkte sidene målt i sidevisninger. På kirkens nettsted vises også antall ganger en tale har startet i nettspilleren. Oversikten dekker de siste 30 hele dagene etter Vercels dagsskille i UTC. Trendtall sammenligner besøkende og taleavspillinger med de foregående 30 dagene når det er registrert aktivitet i uka før sammenligningsperioden. Pauser og buffering underveis teller som del av samme avspilling. Når en tale spilles på nytt etter slutt, telles en ny avspilling. RSS, podkastapper og direkte lydlenker er utenfor målingen. Vercel nullstiller besøksidentifikatoren daglig, så gjenbesøk på ulike dager kan telles på nytt. [Besøksmåling](https://vercel.com/docs/analytics)

Vercel krever Pro eller Enterprise for talehendelsen og priser hendelser etter bruk på Pro. [Priser for Web Analytics](https://vercel.com/docs/analytics/limits-and-pricing)

Kontroller en offentlig sidevisning og en avspilling i Vercel Web Analytics etter utrulling. Sjekk at tallene deretter vises under «Besøksstatistikk» i CMS-et. Statistikk samles inn fra aktivering, kun på de offentlige sidene i produksjon.

### Forny Vercel-tokenet

1. Åpne **Tokens** under kontoinnstillingene i Vercel og velg **Create Token**. Gi tokenet et unikt navn med fornyelsesdatoen, for eksempel `Bykirken CMS Web Analytics 2027-02-23`. Under **Scope**, åpne **Stian's projects** og velg prosjektet **cms**. Sett **Expiration** til **90 Days** og trykk **Create Token** for å opprette tokenet. Fullfør identitetskontrollen hvis Vercel ber om den, og kopier tokenet når det vises. [Tokens i Vercel](https://vercel.com/account/settings/tokens)
2. Åpne **Environment Variables** i prosjektet **cms**. Rediger `BK_ANALYTICS_TOKEN` for **Production**, lim inn det nye tokenet og lagre det som **Secret**. [Miljøvariabler for cms](https://vercel.com/stians-projects-1629e229/cms/settings/environment-variables)
3. Åpne **Deployments** i **cms**. Finn den aktive **Production**-utrullingen fra `main` som ligger på bykirken.no, åpne menyen og velg **Redeploy**. [Deployments for cms](https://vercel.com/stians-projects-1629e229/cms/deployments)
4. Når Vercel viser **Ready**, åpne CMS-forsiden og sjekk at **Besøksstatistikk** viser unike besøkende, mest besøkte sider og taleavspillinger. [CMS-forsiden](https://www.bykirken.no/admin)

## Backup og tilbakeføring

Aktiver daglig leverandørbackup og ta egen umiddelbar backup før endringer i produksjon. Oppbevar en uavhengig kopi av godkjente lyd-/bildefiler, basisdatasett og Git-commit. Hemmelige konto- og miljøinnstillinger må kunne gjenopprettes av betrodd driftsansvarlig. [Upstash backup/restore](https://upstash.com/docs/redis/features/backup)

Under kort redaksjonell skrivefrys settes `BK_BACKUP_ENV`, `BK_SITE`, `UPSTASH_REDIS_REST_URL/TOKEN` og `BK_BACKUP_KEY` fra godkjent hemmelighetslager. Nøkkelen er 32 tilfeldige byte i base64. Kjør `node scripts/backup.mjs export /beskyttet/kopi.bk` og deretter samme kommando med `verify`. Eksporten er kryptert og sjekker at to avlesninger er identiske. Tilbakefør med `restore`, separat `BK_RESTORE_UPSTASH_REDIS_REST_URL/TOKEN` og `BK_RESTORE_EMPTY_DB=yes`. Målet må være en helt tom, isolert database. Verktøyet sammenligner det ferdige resultatet med eksporten. Ved feil velges en ny tom database til neste forsøk.

Gjennomfør kvartalsvis øvelse med RPO 24 t og RTO 4 t som mål. Verifiser gjeldende tilgang, mediefiler, skjermet rapport, slettinger, journal og innhold før en gjenopprettet database gjøres aktiv. Rens ut forfalte jobber som ikke lenger er godkjent. Redaksjonen kan gjenopprette enkeltinnhold ved ny revisjon. Feil i applikasjonen håndteres med en tidligere kompatibel Vercel-utgivelse. Et databaserestore eller domenebytte er en separat driftsbeslutning.

## Siste gjennomgang

1. Velg eksakt Git-commit og nettsted. Oppdater importen lokalt etter redaksjonell frys, gjennomgå det private avviksregisteret og kontroller at alle fremlagte personer, bilder, gaver, priser og skjema er godkjent.
2. Prøv minst én skrive–godkjenne–publisere–trekke tilbake med reelle kontoer i isolert test. Godkjenn hver AI-klient med syntetisk materiale. Prøv medieopplasting og bekreftet mottak av skjemapost. Sammenlign kommende åtte uker med Google Calendar.
3. Test en abonnementsoppdatering og avspilling fra en faktisk podcastklient. Sjekk RSS, alle mediealiaser, statuskoder, engelske sider, nettstedskart og mobilmeny. Bruk `scripts/check-site.mjs` og kontroller innlogging separat.
4. Bekreft budsjett, varsler for feil og driftseier. Test gjenoppretting og beredskapsside. Avklar Domeneshops sperre med leverandøren. Endre domener først når brukerne av begge de gamle og nye adressene kan få rett tjeneste. Verifiser på nytt etter DNS-omslag. Ikke pek tilbake til et sperret hotell.
