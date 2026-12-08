<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## GitHub og pull requests

- Start hver endring på en egen arbeidsgren fra oppdatert `origin/main`. Bruk en separat arbeidsmappe dersom den eksisterende har pågående arbeid.
- Lever kode og dokumentasjon som en pull request på GitHub med `main` som målgren, med mindre brukeren uttrykkelig ber om en annen målgren. Direkte commits og push til `main` skal ikke brukes eller foreslås.
- Rett reviewkommentarer på PR-grenen. Før sammenslåing skal sjekkene for siste commit være grønne og reviewkommentarene avklart. Slå sammen via GitHub når brukeren har bedt om det.
- Rydd opp i ferdige arbeidsgrener etter sammenslåing. Kontroller først åpne PR-er, egne commits og aktive arbeidsmapper, slik at pågående arbeid bevares.

## Felles CMS for Bykirken og Kulturskolen

- Bruk Bykirken som referanse for innlogging, tofaktor, roller, brukeradministrasjon, redaksjonell flyt og agenttilgang. Endre felles kode og kontroller både `kirke` og `skole` når disse reglene berøres.
- Tildel tilgang per nettsted, person og klient. Bevar eksisterende tildelinger ved migrering. Test både tillatte og avviste handlinger og at en endring på ett nettsted ikke påvirker det andre.
- Behold nettstedsspesifikke funksjoner som kirkens taler, kalender og møterapporter, samt egne domener, administratorer og innhold. Begrunn nye avvik i PR-en og oppdater `docs/cms.md` og `docs/drift.md` når redaksjonell praksis eller driftsoppsett endres.
