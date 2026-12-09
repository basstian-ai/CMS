# UU-gjennomgang av Bykirken og Bykirken Kulturskole

9. desember 2026. Gjennomgangen gjelder de offentlige nettstedene. Funnene bygger på stikkprøver i publisert innhold og kontroll av de felles komponentene ved commit `67b2c72`. Prioritet beskriver konsekvensen for den som forsøker å løse oppgaven.

| Prioritet og sted | Observasjon og konsekvens | Tiltak og etterprøve |
| --- | --- | --- |
| Høy · Bykirken, [På dreieskiven](https://www.bykirken.no/taler/rss-adc2c5b63ea266d58d44317d) | Ved lydspilleren finnes navn og bibelhenvisninger. Siden mangler en tekstversjon eller lenke til en slik versjon. En besøkende som ikke kan høre opptaket, får ikke tilgang til talens innhold. | Publiser en likeverdig tekst ved spilleren. Kontroller at hele budskapet er tilgjengelig med lyden avslått. Undersøk deretter øvrige opptak. WCAG 1.2.1. |
| Middels · Bykirken, [talelisten](https://www.bykirken.no/taler/) | Når «Spill av» aktiveres med Enter, fjernes knappen og nettleserfokus havner på dokumentets body. Brukeren mister det synlige fokuspunktet idet avspillingskontrollene vises. | Flytt fokus til den åpne spilleren. Gjenta med tastatur og kontroller at pause og videre navigasjon kan nås fra samme sted. Relevant for WCAG 2.4.3. |
| Middels · Begge, engelsk visning | Rotlayouten setter alltid dokumentets språk til bokmål. Innholdet får en engelsk omsluttende beholder, men dokumentets standardspråk er fortsatt norsk. I bunnteksten arver «Redaktørinnlogging» engelsk. | Åpne forsiden med `?lang=en` og kontroller at dokument og bunnlenke har riktig språk, også etter bytte tilbake. WCAG 3.1.1 og 3.1.2. |
| Middels · Kulturskolen, [engelsk forside](https://www.bykirkenkulturskole.no/?lang=en) | Under «Study music» arver «Instrument/Sang Individuell» og de andre norske kurstitlene engelsk uttale. Nyhetstitlene lenger ned er allerede merket med bokmål. | Oversett kurstitlene eller merk dem med innholdets språk. Kontroller lenkenes språk i tilgjengelighetstreet og lytt med en skjermleser som støtter språkbytte. WCAG 3.1.2. |
| Middels · Begge, kontaktskjema | Navn, e-post og melding har HTML-attributtet `required`, mens emne er valgfritt. De synlige etikettene gjør ikke dette skillet tydelig før innsending. | Merk de obligatoriske feltene eller opplys at bare emne er valgfritt. Kontroller skillet visuelt og med skjermleser før første felt fylles ut. WCAG 3.3.2. |

### Mønstre å bevare

Begge forsidene har en hoppelenke til et fokuserbart hovedområde og et navngitt søkeikon. Felles søke- og kontaktfelt har tilknyttede etiketter. Kontaktskjemaet har en statusregion for leveringsresultat og beholder teksten ved feil. Skolens påmeldingsside navngir Checkin i hovedhandlingen og har en egen lenke til skolens kontaktinformasjon.

### Testgrunnlag og avgrensning

- I Chromium ved 320 × 720 CSS-piksler hadde følgende sider dokumentbredde 320 uten vannrett siderulling. For kirken var utvalget forsiden, Taler, Kalender, Om oss og Søk. For skolen var det forsiden, Kurstilbud, Påmelding, Kontakt oss og Søk.
- På begge forsider gikk første Tab til «Hopp til innhold», Enter flyttet fokus til hovedområdet, og den åpne mobilmenyen lot brukeren tabbe til henholdsvis «Om oss» og «Kurstilbud».
- Kontrast beregnet fra designverdiene i `app/theme.css` og bruken i `app/globals.css`: Hvit tekst på mørk primærknapp ga 11,18:1 i kirken og 11,26:1 på skolen. Felles brødtekst og feltkant mot hvitt ga henholdsvis 14,67:1 og 3,77:1. Målingene gjelder disse fargeparene.
- Skjermleser med tale, 200 % tekstforstørring, full innsending av kontaktskjema, ekstern påmelding i Checkin og innloggede redaksjonssider gjenstår utenfor stikkprøven. Resultatene er ikke en full samsvarsvurdering.
