import type { Site } from "./types";

const churchMenu = [
  ["/om-oss", "Om oss", "About"],
  ["/bidra/", "Bli med", "Get involved"],
  ["/kalender/", "Kalender", "Calendar"],
  ["/taler/", "Taler", "Sermons"],
  ["/gi-en-gave/", "Gi", "Give"],
];
const schoolMenu = [
  ["/kurstilbud/", "Kurstilbud", "Lessons"],
  ["/vare-laerere/", "Lærere", "Teachers"],
  ["/priser/", "Priser", "Fees"],
  ["/pamelding/", "Påmelding", "Enrolment"],
  ["/kontakt-oss/", "Kontakt", "Contact"],
];

export function defaultMenuFor(site: Site) {
  return site === "skole" ? schoolMenu : churchMenu;
}

export function flyoutExtrasFor(site: Site) {
  const school = site === "skole";
  return [
    ...(school ? [["/vilkar/", "Vilkår", "Terms"]] : [
      ["/input/", "Barn", "Children"],
      ["/ungdom/", "Ungdom", "Youth"],
      ["/lifegrupper/", "Smågrupper", "Small groups"],
      ["/misjon-i-bykirken/", "Misjon", "Mission"],
    ]),
    ["/nyheter/", "Nyheter", "News"],
    ["/nettstedskart/", "Nettstedskart", "Site map"],
    school ? ["https://www.bykirken.no/", "Bykirken", "Bykirken"] :
      ["https://www.bykirkenkulturskole.no/", "Kulturskolen", "Kulturskolen"],
  ];
}

export function defaultWelcome(site: Site) {
  return site === "skole"
    ? {
        title: "Musikkglede sammen.",
        summary:
          "Utforsk musikken gjennom individuell undervisning, grupper og samspill.",
      }
    : {
        title: "Velkommen uansett.",
        summary:
          "Hos oss er det plass til deg. Bli med på gudstjeneste, la barna utforske sitt eget tilbud, og møt oss over en kaffe etterpå.",
      };
}
