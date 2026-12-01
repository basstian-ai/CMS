# Import av innhold og lyd

Importen kjører på en lesekopi på Mac-en. Den gjør ingen nettverksoppslag. WordPress-eksportene, SQL-uttrekket, alle MP3-er og arbeidsinventaret forblir lokale. Kun godkjent redaksjonelt innhold og publiserte filreferanser ligger i «data». Appen trenger disse JSON-filene ved bygging.

## Grunnlaget i denne versjonen

| Kilde | Tatt med |
|---|---|
| Hovedsidens WXR, 797 objekter | 11 sider og alle 26 offentlige innlegg fra og med 1. januar 2024 |
| Skolens WXR, 224 objekter | 9 sider og alle 6 offentlige innlegg i samme periode |
| Dagens offentlige podcastfeed | 75 episoder, samme GUID, enclosure, byteantall og publiseringstid |
| Gammelt WordPress-arkiv i SQL | 182 publiserte taler som WXR utelot. 178 har direkte lenke til en bestemt MP3 i hovedarkivet. Fire har gamle vedleggslenker med identisk lydinnhold i hovedarkivet. Tre kladder er skjermet. |
| Privat filkopi | Alle 588 MP3-stier er lest og SHA-256-beregnet. 579 ulike filinnhold. 545 taler er koblet til verifisert lokal lyd. Én ytterligere dokumentert tale har metadata og mangler lydfil. Fem ekstra kopier av kjent lyd er klassifisert etter hash. |

De to nettstedene har forskjellige nøkkelrom. Godkjente WXR-oppføringer er bundet til ID, sti og kildehash i «scripts/import-approvals.json». Importen leser WordPress-status, passordfelt og foreldre. For kirken kontrollerer den også Page Restrict-reglene i den lokale SQL-kopien. Innholdet var vurdert på denne kildeversjonen. Ved nye eksporter må nettstedsansvarlige kontrollere om tilganger, utvidelser eller aktive skjema/lenker er endret. En ukjent versjon blir ikke automatisk godkjent fordi posten fortsatt bruker samme ID.

De publiserte taleobjektene fra SQL må ha publisert status, ingen sperre/passord/beskyttet forelder og en entydig kobling til lydfilen. Tittelen kommer fra det gamle taleobjektet, med historisk publiseringsdato og tilhørende opptak. Episodene ligger i nettarkivet. Den eksisterende abonnentfeeden beholder sine 75 GUID-er.

## Historiske RSS-versjoner

Tidligere utgaver av Bykirkens offentlige feed er hentet fra [Internet Archives register over feedadressen](https://web.archive.org/web/*/http://www.bykirken.no/images/stories/media/bykirken.xml). Ved kjøringen 30. november 2026 ble 83 av registerets 88 versjoner verifisert mot CDX-digest før normalisering. Fem nyere versjoner kunne ikke verifiseres etter gjentatte oppslag. De 83 versjonene inneholdt 542 unike historiske kombinasjoner av GUID, enclosure og lengde. Filer som bare finnes i den lokale hotellkopien er holdt tilbake. De offentlig dokumenterte talene kommer fra dagens RSS (75), gamle WordPress-objekter (182) og tidligere feedversjoner (288 ytterligere taler med lyd og én til uten lyd).

«data/podcast-history.json» inneholder kun offentlig kanalhistorikk for episoder, gamle GUID-er, innholdsadresser, deklarerte lengder og kildeversjoner. Den brukes ved ny import og gjør omkjøring mulig uten nettilgang. «data/podcast.json» bevarer dagens abonnentutvalg. Tillatte MP3-adresser og faktiske lokale lengder ligger i «data/audio-aliases.json».

Fire avvik viser hvorfor en episode og en lydfil registreres hver for seg.

- Den arkiverte RSS-posten for «Å frelse seg selv og andre» fra 2013 har en annen deklarert lengde enn lokal MP3. Adresse, dato, taler, tittel og serienummer samsvarer. Importen godtar bare den kontrollerte lokale filens eksakte SHA-256 og fører begge lengder i arbeidsinventaret.
- «Sola Fide» del VII og VIII hadde ulike titler, datoer og GUID-er, men samme enclosure for del VIII. Riktig del VII finnes blant de lokale filene, med entydig dato, taler, delnummer og kapittel i filnavn og ID3. Begge oppføringer finnes i nettarkivet med hver sin verifiserte fil og original identitet i kilderegisteret.
- «Noe nytt» hadde en eldre enclosure med et uriktig siffer i filnavnet. Senere versjoner har samme GUID, tittel og byteantall og en eksisterende lokal fil. Den gamle stien er registrert som alias til riktig opptak.
- «Vi har evangeliet» fra 29. mai 2022 mangler lokal fil. Siden har historisk tittel og dato og viser tydelig at lydopptaket er utilgjengelig. Ved funn av en ny kildekopi må opptak og rettigheter avstemmes før lyden åpnes.

Ved utvidelse eller fornyelse av historikkgrunnlaget brukes «scripts/import-fetch-history.py» for å hente offentlige snapshots til privat arbeidsmappe. «scripts/import-content.py --rebuild-history --apply» oppdaterer den normaliserte historikken. Normal import bygger fra allerede verifisert katalog.

## Kjøring

Fra prosjektmappen, med Python 3.9 eller nyere:

```sh
python3 -B scripts/import-content.py
python3 -B scripts/import-content.py --apply
python3 -B -m unittest discover -s tests -p 'import*_test.py'
```

Tolv gjennomgåtte plakater og podcastens omslag ligger i de offentlige eiendelene. Bygg disse fra kildene med `node scripts/import-images.mjs` ved behov. Kildehash verifiseres før bildefilene eksporteres uten originalmetadata.

Første kommando er en prøvekjøring. Bruk `--trial <navn>` til egne prøvekjøringer med eksperimentelle godkjenninger. Rapport og gjennomgang lagres da i en separat mappe under «.private/migration-trials». Vanlige kjøringer produserer skjermet inventar, kildehasher, opptellinger og en gjennomgangsside under «.private/migration». Den andre erstatter de offentlige JSON-filene lokalt når alle kontroller har bestått. Kjøreprosessen bør være eneste skribent til disse filene. Lag en samlet Git-endring for resultatet etter vellykket kjøring og tester. En avbrutt filskriving kan kjøres på nytt. Publiser aldri en halvferdig import. Online-redaktørens senere revisjoner skal videreføres på sine stabile innholds-ID-er.

Standardkilder er de to WXR-filene, hovedsidens SQL-uttrekk og filkopien «Bykirken-webhotell-2026-11-30» i Downloads. Se `--help` for å angi andre lokale stier. Inndata med nye skjema eller ukjent tilgangsformat avvises. Skriptet leser strukturerte verdier som tekst og kjører aldri SQL eller PHP i eksportene.

## Hvordan resten av lydarkivet blir tilgjengelig

Åpne **.private/migration/lydgjennomgang.html** på den samme Mac-en som har sikkerhetskopien. Siden virker uten nett, og du kan lytte lokalt, endre tittel, taler og dato og klassifisere hvert opptak. Hver godkjenning krever ansvarlig og grunnlag. Ved en senere rettighetsbeslutning kan 8 albumopptak velges samlet. De ligger i hovedarkivet med tittel, artist og album på formen «Bykirken ÅÅÅÅ». Både ID3-år og den faktiske kalenderdatoen i filnavnet matcher albumet. Filene har unikt binærinnhold. Disse kjennetegnene identifiserer opptakene, men dokumenterer ikke i seg selv avtalt publisering. De øvrige 26 unike lydfunnene krever individuell vurdering.

1. Velg relevante opptak i den lokale oversikten. Inspiser eventuelle avvik og lytt ved tvil. Ingen rader er forhåndsgodkjent.
2. Last ned avgjørelsene som JSON og lagre beslutningsfilen beskyttet. Bruk alltid alle vedtatte avgjørelser som gjelder denne kildeversjonen ved ny import.
3. Kjør `python3 -B scripts/import-content.py --trial gjennomgang --review /sti/til/bykirken-lydavgjorelser.json` og se på tallene. Gjenta med `--apply` i stedet for `--trial gjennomgang` etter gjennomgang. Innholds-ID og lydadresse er stabile ved omkjøring.
4. Verifiser målvert, historiske lydadresser og byteområder i det nye miljøet. Kopier kun klarerte filer til godkjent objektlager dersom gammelt webhotell ikke kan levere dem via HTTPS. Gamle episoder som får ny klarering, legges i nettarkivet. De dyttes ikke automatisk inn i eksisterende abonnentfeed.

Beslutningsfilen binder utvalget til hele manifestet og til SHA-256 for hvert valgt opptak. Hvis en fil erstattes eller kildegrunnlaget endres må ansvarlig ta stilling til en ny gjennomgang. Et gammelt valg kan ikke publisere nye filer som bare tilfeldigvis har samme navn.

**Begrensninger.** Selve importen sjekker hele filens byteinnhold og RSS-lengde. `python3 -B scripts/import-check-audio.py --decoder /sti/til/ffmpeg` dekoder hele det offentlige lydutvalget lokalt og lager resultat per sjekksum i «.private/migration/decode-complete.json». Alle 545 tilgjengelige opptak er fullstendig dekodet lokalt i denne leveransen. Avspilling fra den valgte produksjonskilden må kontrolleres i en ekstern podcastklient. Sider og skjema med usikkert formål ligger i det private inventaret. Bilder, prisinformasjon, semesterlenker og kontaktmottak må vedlikeholdes av eier. Kalenderen importeres separat fra Google Calendar.
