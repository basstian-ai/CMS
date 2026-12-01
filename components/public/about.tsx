import type { Locale } from "./content";

const staff = [
  { name: "Bent Ove Myreng", role: "Pastor", photo: "bent-ove-myreng" },
  { name: "Dan Frelsøy", role: "Administrator", photo: "dan-frelsoy" },
  {
    name: "Kenneth Eriksen",
    role: "Kreativ leder og leder for Kulturskolen",
    photo: "kenneth-eriksen",
  },
  { name: "Renate Utby", role: "Ungdomsleder (permisjon)", photo: "renate-utby" },
  { role: "Barne- og familieleder" },
  {
    name: "Benjamin Levi Eriksen",
    role: "Fungerende ungdomsleder",
    photo: "benjamin-levi-eriksen",
  },
];

const leaders = [
  { name: "Mathilde Aske", role: "Lederteam", photo: "mathilde-aske" },
  { name: "Are Fjøsne", role: "Teamleder for smågrupper og lederteam", photo: "are-fjosne" },
  { name: "Asbjørn Kjølberg", role: "Teamleder for teknikk", photo: "asbjorn-kjolberg" },
  { name: "Rune Aamli", role: "Teamleder for FOLK", photo: "rune-aamli" },
  { name: "Bjarne Stensheim", role: "Lederteam", photo: "bjarne-stensheim" },
  { name: "Julia Myreng", role: "Teamleder for lovsang", photo: "julia-myreng" },
  { name: "Ruth-Karin Ellingsen", role: "Teamleder for lovsang", photo: "ruth-karin-ellingsen" },
];

export function AboutDetails({ locale, email }: { locale: Locale; email: string }) {
  return (
    <div className="bk-about-details">
      <section className="bk-about-section" lang={locale}>
        <h2>{locale === "en" ? "Contact" : "Kontakt"}</h2>
        <address className="bk-about-address">
          <a href="https://www.google.com/maps/search/?api=1&query=Tr%C3%A6leborgveien%2011%2C%203112%20T%C3%B8nsberg">
            Træleborgveien 11, 3112 Tønsberg
          </a>
          <a href={email}>{email.replace(/^mailto:/, "").split("?")[0]}</a>
          <a href="tel:+4733378066">33 37 80 66</a>
        </address>
      </section>
      {[
        { title: "Stab", people: staff },
        { title: "Lederteam og teamledere", people: leaders },
      ].map(({ title, people }) => (
        <section className="bk-about-section" key={title} lang="nb">
          <h2>{title}</h2>
          <ul className="bk-about-people" role="list">
            {people.map(({ name, role, photo }) => (
              <li key={name ?? role}>
                {photo && (
                  <img src={`/om-oss/${photo}.webp`} alt="" loading="lazy" />
                )}
                <div>
                  {name && <h3>{name}</h3>}
                  <p>{role}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
