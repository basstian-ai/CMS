import { publicImage, type Locale } from "./content";

import { defaultPeople } from "../../lib/people";
import type { Person } from "../../lib/types";
export function AboutDetails({ locale, email, people = defaultPeople }: { locale: Locale; email: string; people?: Person[] }) {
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
        { title: "Stab", people: people.filter(p => p.group === "Stab") },
        { title: "Lederteam og teamledere", people: people.filter(p => p.group === "Lederteam") },
      ].filter(section => section.people.length).map(({ title, people }) => (
        <section className="bk-about-section" key={title} lang="nb">
          <h2>{title}</h2>
          <ul className="bk-about-people" role="list">
            {people.map(({ name, role, photo }, index) => {
              const image = publicImage({ image: photo });
              return (
                <li key={index}>
                  {image && <img src={image} alt="" loading="lazy" />}
                  <div>
                    {name && <h3>{name}</h3>}
                    <p>{role}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
