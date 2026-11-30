# Drift og lansering

Stian forvalter Vercel-prosjektet `cms` og databasen. En Vercel Preview kan brukes uten domenebytte. Beskytt miljøet med Vercel Authentication. Hvert nettsted får en fast `BK_SITE` og egne produksjonsressurser. Skolens produksjonsutgivelse besluttes separat. Lokale prøvepassord gjelder bare lokalt.

## Oppsett per nettsted og miljø

| Område | Konfigurasjon og prøve |
|---|---|
| Redaksjon | Sett URL/token for en egen Upstash Redis-database uten eviction, og hemmelig `BK_CMS_USERS` med personlige MFA-kontoer. Se redaktørveiledningen. Test redigering med to personer, tilbakekalling og gjenoppretting. I en lesevisning med `BK_READONLY_PREVIEW=1` kommer data fra de klarerte filene i repoet. |
| Kalender | Legg til `GOOGLE_CALENDAR_ICS_URL` fra Bykirkens bekreftede Google-kalender og `CRON_SECRET`. Sist innleste, rensede kalender ligger i data/calendar.json og er tilgjengelig ved første oppstart. Den automatiske synken erstatter uttrekket atomisk ved vellykket import. Interne merknader, deltakere og private avtaler utelates. |
| Tidsstyring | Vercel-prosjektet bruker Pro. Kalenderen oppdateres hvert kvarter og publiseringskøen hvert minutt i produksjon. Et godkjent tidspunkt er tidligste publisering. Funksjonene kjøres i Frankfurt. Begge endepunktene krever Authorization: Bearer med CRON_SECRET. Hvis skolen bruker samme oppsett, fjern kirkens kalendersynk fra skolens prosjekt. |
| Arkivlyd | Bekreft en fungerende offentlig HTTPS-opprinnelse som overlever DNS-bytte. Sett `BK_AUDIO_BASE_URL` til en katalog med de eksakte filnavnene. Alternativt kopieres kun klarerte filer til Blob med verktøyet under. Sett `BK_ARCHIVE_BLOB_ORIGIN` til det offentlige Blob-lagerets HTTPS-origin. Avprøv alle historiske adresser på nytt. |
| Nye medier | Koble ett privat og ett offentlig Vercel Blob-lager med `BK_PRIVATE_BLOB_TOKEN` og `BLOB_READ_WRITE_TOKEN`. Bruk separate lagre for test/produksjon. Prøv en kort, ikke-personlig MP3. Skribenten laster opp privat, en annen publisist åpner/kontrollerer fil og rettighet, godkjenner og bruker offentlig adresse i CMS. Verifiser tilbaketrekking og direkte URL-sletting i Blob ved rettighetsbortfall. |
| Kontakt og påmelding | Velg godkjent avsender, mottaker og databehandler. Konfigurer `RESEND_API_KEY`, `BK_CONTACT_FROM`, `BK_CONTACT_TO` og `BK_CONTACT_SALT`. Senderdomenet må være bekreftet av eier. Bruk testpostkasse i Preview. Skoleleder angir åpen Checkin-påmelding i `BK_CHECKIN_URL` og siste dato i `BK_CHECKIN_UNTIL`, eller publiserer skolens egen påmeldingsside. |
| Skjermet informasjon | Gi eksplisitt rapportgruppe og legg inn klarert rapport via den skjermede flaten. Redaksjonen må avklare eventuelle gamle behov for innsending og mottak. Tidligere skjema-/rapportdata følger ikke med i Git. |

**Installer innholdet i Upstash.** Med riktige miljønøkler, valgt `BK_SITE` og `BK_IMPORT_ENV=preview` eller `production`, kjør `node scripts/publish-base.mjs` for å sammenligne mot databasen. `--apply` installerer den rensede basisutgaven og bytter aktivt fingeravtrykk atomisk. En omkjøring med samme innhold gjør ingen endring. Tidligere installerte rader er stabile. Rettelser til en publisert rad går via CMS og bevarer revisjonshistorikken. Ta med basisutgaven i sikkerhetskopien. En skrivebeskyttet forhåndsvisning bruker det rensede uttrekket fra Git.

**Flytt lyd i kontrollerte puljer.** Med `BK_LOCAL_AUDIO_DIR` satt gjør `node scripts/stage-audio.mjs` en lokal hash- og størrelseskontroll. Etter godkjenning av kostnad og rettighet bruker `node scripts/stage-audio.mjs --upload-approved` den offentlige Blob-nøkkelen. Verktøyet gjenbruker uforanderlige objektstier og tester Range. Kjør det igjen etter avbrudd. Kildelisten kommer fra den gjeldende klarerte importen. Ingen FTP-tjeneste eller konto åpnes. En HTTP 401 fra en gammel lydadresse krever avklart alternativ levering før domenebyttet.

## Backup og tilbakeføring

Aktiver daglig leverandørbackup og ta egen umiddelbar backup før endringer i produksjon. Oppbevar en uavhengig kopi av godkjente lyd-/bildefiler, basisdatasett og Git-commit. Hemmelige konto- og miljøinnstillinger må kunne gjenopprettes av betrodd driftsansvarlig. [Upstash backup/restore](https://upstash.com/docs/redis/features/backup)

Under kort redaksjonell skrivefrys settes `BK_BACKUP_ENV`, `BK_SITE`, `UPSTASH_REDIS_REST_URL/TOKEN` og `BK_BACKUP_KEY` fra godkjent hemmelighetslager. Nøkkelen er 32 tilfeldige byte i base64. Kjør `node scripts/backup.mjs export /beskyttet/kopi.bk` og deretter samme kommando med `verify`. Eksporten er kryptert og sjekker at to avlesninger er identiske. Tilbakefør med `restore`, separat `BK_RESTORE_UPSTASH_REDIS_REST_URL/TOKEN` og `BK_RESTORE_EMPTY_DB=yes`. Målet må være en helt tom, isolert database. Verktøyet sammenligner det ferdige resultatet med eksporten. Ved feil velges en ny tom database til neste forsøk.

Gjennomfør kvartalsvis øvelse med RPO 24 t og RTO 4 t som mål. Verifiser gjeldende tilgang, mediefiler, skjermet rapport, slettinger, journal og innhold før en gjenopprettet database gjøres aktiv. Rens ut forfalte jobber som ikke lenger er godkjent. Redaksjonen kan gjenopprette enkeltinnhold ved ny revisjon. Feil i applikasjonen håndteres med en tidligere kompatibel Vercel-utgivelse. Et databaserestore eller domenebytte er en separat driftsbeslutning.

## Siste gjennomgang

1. Velg eksakt Git-commit og nettsted. Oppdater importen lokalt etter redaksjonell frys, gjennomgå det private avviksregisteret og kontroller at alle fremlagte personer, bilder, gaver, priser og skjema er godkjent.
2. Prøv minst én skrive–godkjenne–publisere–trekke tilbake med reelle kontoer i isolert test. Godkjenn hver AI-klient med syntetisk materiale. Prøv medieopplasting og bekreftet mottak av skjemapost. Sammenlign kommende åtte uker med Google Calendar.
3. Test en abonnementsoppdatering og avspilling fra en faktisk podcastklient. Sjekk RSS, alle mediealiaser, statuskoder, engelske sider, nettstedskart og mobilmeny. Bruk `scripts/check-site.mjs` og kontroller innlogging separat.
4. Bekreft budsjett, varsler for feil og driftseier. Test gjenoppretting og beredskapsside. Avklar Domeneshops sperre med leverandøren. Endre domener først når brukerne av begge de gamle og nye adressene kan få rett tjeneste. Verifiser på nytt etter DNS-omslag. Ikke pek tilbake til et sperret hotell.
