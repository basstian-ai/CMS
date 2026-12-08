# Bykirken og Bykirken Kulturskole

To selvstendige nettsteder og én redaksjonell løsning. Kirkens forside, kalender, nyheter og talearkiv ligger på de kjente adressene. Skolen har egne kurs, lærere, priser, nyheter og semesterpåmelding. Nettstedene bruker samme kodebase og kan lanseres hver for seg.

## Prøv løsningen

Bruk Node 22. Installer med `npm ci` og start med `npm run dev`. Kirken åpner på adressen terminalen viser. For å kjøre skolen parallelt, åpne en ny terminal i samme mappe og kjør `BK_SITE=skole npm run dev -- --port 3001`. Ingen eksterne kontoer kreves for å prøve publiseringsflyten lokalt. Kjøring og bygging av skolen lokalt peker `next-env.d.ts` mot `.next-skole`. Tilbakestill filen med `git checkout -- next-env.d.ts` før du lager en commit. To personlige prøveidentiteter kan opprettes med oppskriften i redaktørveiledningen.

| Oppgave | Hvor |
|---|---|
| Skriv en nyhet, se en kladd, godkjenn eller trekk tilbake | `/admin` |
| Legg til bilde eller MP3 med rettighetskontroll | `/admin/filer` |
| Endre tidspunkt eller avlys en samling | Google Calendar. Synken oppdaterer kalenderen og forsiden. |
| Finn taler, søk eller følg podcasten | `/taler`, `/sok`, `/images/stories/media/bykirken.xml` |
| Les en skjermet møterapport | `/login/moterapport` med tildelt lesergruppe |
| Se kurs og påmelding | Skolens `/kurstilbud` og `/pamelding` |

[Designsystem for nettstedene og CMS-et](docs/designsystem.md) · [Redaktørveiledning og AI-tilkobling](docs/cms.md) · [Import og lokal lydgjennomgang](docs/import.md) · [Drift og lansering](docs/drift.md) · [Opprinnelig byggeplan](docs/byggeplan.md)

## Teknisk oversikt

Next.js håndterer sidene og API-et på Vercel. Nettsted bestemmes av miljøinnstillingen `BK_SITE`. Publisert grunninnhold fra verifiserte kilder ligger i `data/`. Endringer, kladder, revisjoner, godkjenninger, tilgangssesjoner og publiseringsjobber lagres i Supabase i produksjon når `SUPABASE_URL` og `SUPABASE_SECRET_KEY` er satt. Uten Supabase brukes Upstash Redis, som også forhåndsvisningene bruker. Lokal utvikling uten database skriver til en fil i `.bk-local/`. Gamle lydadresser kan leveres fra lokal lesekopi, godkjent HTTPS-kilde eller Vercel Blob. Ny medieopplasting går direkte fra nettleseren til privat Blob-lager og må godkjennes før filen får offentlig adresse. Nettstedene laster egne bilder og fonter. Eksterne tjenester åpnes på leserens initiativ.

## Kontroller før utgivelse

```sh
npm test
python3 -B -m unittest discover -s tests -p 'import*_test.py'
npm run build
node scripts/check-site.mjs http://localhost:3000 kirke --all-audio
node scripts/check-site.mjs http://localhost:3001 skole
```

Siste to kommandoer prøver en kjørende utgave. De sjekker blant annet tilgangskrav, 404, søk, RSS-identiteter og byteområder. Sett `BK_LOCAL_AUDIO_DIR` til hovedarkivets lokale media-mappe for lokal avspilling. Kun godkjente filer kan hentes. Nettverkstesten mot Vercel må gjennomføres i en autorisert sesjon hvis Deployment Protection er aktiv.

Hovedgrenen i det eksisterende GitHub-repoet er koblet til Vercel-produksjon. Arkivtaggene `arkiv/cms-hovedgren-2026-11-30` og `arkiv/cms-utvikling-2026-11-30` bevarer de gamle Git-versjonene. Utgivelsesansvarlig godkjenner produksjonssetting separat fra kodegjennomgang.
