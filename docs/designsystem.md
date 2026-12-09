# Designsystem for Bykirken og Bykirken Kulturskole

Begge nettstedene bruker de opprinnelige ordmerkene, de lokale fotografiene og Libre Franklin. Menyene følger de innarbeidede navnene og adressene fra WordPress, blant annet «Taler» i kirken og «Kurstilbud» på skolen. Redaksjonen bruker profilen til nettstedet redaktøren arbeider med.

## Logo og farger

Vis ordmerket i originalfarge på hvit flate med ledig plass rundt. Bevar proporsjonene når bredden endres. Bruk den felles komponenten i `components/logo.tsx` til topptekst, bunntekst og redaksjon.

| Rolle | Bykirken | Kulturskolen | Bruk |
| --- | --- | --- | --- |
| Mørk profil | `#293D50` | `#493447` | Overskrift på forsiden, primærhandling og valgt statuskort |
| Handlingsfarge | `#365771` | `#754766` | Redaksjonelle knapper, lenker og aktiv navigasjon |
| Lys profilflate | `#EDF2F5` | `#F5EDF1` | Introduksjon, kursvalg og navigasjonsvalg |
| Bildeaksent | `#DEB388` | `#DBA4B3` | Underkant på hovedbildet og kant på publiseringspanelet |

Kirkens blågrå og varme kobbertoner henter farge fra himmelen og fasadeskiltet. Skolens plomme og støvrosa henter farge fra scenebildet. Kullgrå brødtekst, hvite arbeidsflater og blå tastaturfokus er felles. Publiseringsstatus vises med tekst og har samme betydning i begge profiler.

## Typografi og komposisjon

Bruk vanlig vekt (400) til brødtekst og halvfet (600) til overskrifter, etiketter og handlinger. Brødtekst og tekstinntasting er normalt 1 rem. Det store forsidebildet har to avrundede hjørner som gjentar formen i ordmerkene. På mobil kommer introduksjon og hovedhandling før bildet. Kirken prioriterer kalender og taler, mens skolen lar leseren gå rett til undervisningstilbudet.

## Redaksjon og skjema

På brede skjermer står navigasjonen til venstre. På mindre skjermer flyttes den over arbeidsflaten. Statuskort filtrerer innholdsbiblioteket og beholder søk og valgt innholdstype. Tallene gjelder det aktuelle utvalget. Snarveiene går til redigering av forsiden, menyen og kirkens personliste.

Alle skrivefelt skal ha en synlig etikett. Knytt forklaringer til feltet med `aria-describedby` slik at de også leses opp ved fokus. Bruk tekstfelt med URL-tastatur for adresser som kan være interne stier. Bevar nettleserens kontroller for datoer, valg, filer og avkrysning. Skrivebeskyttede felt har nøytral bakgrunn og kan kopieres. Vis valideringsfeil ved bruk av feltet eller ved innsending. Serverens feilmelding eller nettleserens valideringsmelding skal forklare hva redaktøren må rette.

Felles designverdier ligger i `app/theme.css`. Nettstedsvalget på HTML-elementet gir riktig profil til offentlige sider, redaksjonen og forhåndsvisningen. Bruk de navngitte verdiene for farger, feltstørrelse, skrifter og avrunding når en ny komponent legges til.

## Universell utforming

Bruk WCAG 2.2 nivå AA som designmål for begge nettsteder. Kravene under gjelder også når en eksisterende komponent får nytt innhold, en ny farge eller en annen plassering. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

| Område | Akseptansekriterium |
| --- | --- |
| Navigasjon og fokus | Hoppelenken er første tabbstopp og flytter fokus til hovedinnholdet. Hele oppgaven kan utføres med tastatur. Fokus følger leserekkefølgen, er synlig også på mørke flater og følger med når en aktiv kontroll erstattes. |
| Struktur og språk | Gi siden en beskrivende tittel og én tydelig hovedoverskrift. Bruk overskriftsnivåer som viser sammenhengen. Bruk lenker for navigasjon og knapper for handlinger. Gi ikonknapper et navn som beskriver handlingen. Sett dokumentets språk etter valgt visning og merk tekst på et annet språk med riktig `lang`. |
| Kontrast og tilstand | Mål tekst mot faktisk bakgrunn i begge profiler. Vanlig tekst skal ha minst 4,5:1 kontrast, stor tekst minst 3:1. Stor tekst er minst 24 CSS-piksler, eller minst 18,67 CSS-piksler i fet skrift. Nødvendige kontrollgrenser og visuelle tilstandsmarkører skal ha minst 3:1 mot tilstøtende farge. Vis feil og valgte tilstander med tekst eller form i tillegg til farge. |
| Mobil og forstørring | Test ved 320 CSS-pikslers bredde og med tekst forstørret til 200 %. Behold innhold, kontroller og leserekkefølge. Vanlig tekst og skjema skal kunne brukes uten vannrett rulling. Gi frittstående klikkmål minst 24 × 24 CSS-piksler eller tilstrekkelig avstand etter WCAG 2.5.8. |
| Skjema og søk | Bruk synlige, tilknyttede etiketter. Opplys hvilke felt som er obligatoriske før innsending. Knytt en feltfeil til riktig felt, forklar rettingen og behold inntastet tekst. Gjør dynamiske kvitteringer og feil tilgjengelige for skjermlesere. |
| Bilder, lyd og video | Beskriv informasjonen bildet tilfører i sammenhengen. Bruk tom alternativtekst når bildet er dekorasjon eller gjentar teksten i samme lenke. Legg en likeverdig tekstversjon ved innspilt tale. Tekst forhåndsinnspilt video med lyd, og formidle viktig visuell informasjon som lyd når den mangler i lydsporet. |

### Kontroll før en endring godkjennes

- Gå gjennom den endrede oppgaven med Tab, Skift+Tab, Enter og mellomrom. Åpne og lukk menyer, følg hoppelenken og se hvor fokus havner etter hver handling.
- Prøv med skjermleser. Finn riktig innhold fra overskrifts- og lenkelisten. Kontroller navn og språk, og lytt til feltfeil og kvittering når skjemaet brukes.
- Prøv smal visning og forstørring. Mål fargene i normal, fokusert og valgt tilstand på den aktuelle bakgrunnen.
- Ved endring av felles komponenter, prøv én relevant oppgave per nettsted, for eksempel å finne en tale og å finne et kurs. Skriv i PR-en hvilke sider, tilstander og hjelpemidler som ble testet, og hvilke avvik som gjenstår.

Se [UU-gjennomgang av de offentlige nettstedene, desember 2026](uu-gjennomgang.md) for konkrete eksempler.
