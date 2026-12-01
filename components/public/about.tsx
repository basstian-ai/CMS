import type { Person } from "../../lib/types";
import { publicImage, type Locale } from "./content";

export function AboutPeople({ locale, people }: { locale: Locale; people: Person[] }) {
  const en = locale === "en";
  const groups = [
    { group: "Stab", title: en ? "Staff" : "Stab" },
    { group: "Lederteam", title: en ? "Leadership and team leaders" : "Lederteam og teamledere" },
  ];
  return (
    <section className="bk-about-people-band" id="menneskene" aria-labelledby="about-people-title">
      <div className="bk-shell">
        <h2 id="about-people-title" className="bk-page-section-title">
          {en ? "People at Bykirken" : "Menneskene i Bykirken"}
        </h2>
        {groups.map(({ group, title }) => {
          const members = people.filter((person) => person.group === group);
          if (!members.length) return null;
          return (
            <div className="bk-about-team" key={group}>
              <h3>{title}</h3>
              <ul className="bk-about-people" role="list">
                {members.map(({ name, role, photo }, index) => {
                  const image = publicImage({ image: photo });
                  return (
                    <li key={index}>
                      {image && <img src={image} alt="" loading="lazy" decoding="async" />}
                      <div>
                        {name ? (
                          <>
                            <h4>{name}</h4>
                            <p lang="nb">{role}</p>
                          </>
                        ) : (
                          <h4 lang="nb">{role}</h4>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function AboutAddress({ email }: { email: string }) {
  return (
    <address className="bk-about-address">
      <a href="https://www.google.com/maps/search/?api=1&query=Tr%C3%A6leborgveien%2011%2C%203112%20T%C3%B8nsberg">
        Træleborgveien 11, 3112 Tønsberg
      </a>
      <a href={email}>{email.replace(/^mailto:/, "").split("?")[0]}</a>
      <a href="tel:+4733378066">33 37 80 66</a>
    </address>
  );
}
