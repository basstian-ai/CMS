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
