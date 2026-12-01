import { Frame, Arrow } from "@/components/public/frame";
import { getSite } from "@/lib/site";

export default function NotFound() {
  const site = getSite();
  return (
    <Frame data={{ site, items: [] }} locale="nb" path="/" query={{}}>
      <section className="bk-shell bk-inner-page">
        <div className="bk-crumb">
          <a href="/">Forsiden</a> / 404
        </div>
        <h1>Siden ble ikke funnet</h1>
        <p className="bk-lead">
          Søk etter innholdet eller gå tilbake til forsiden.
        </p>
        <nav aria-label="Finn frem" className="bk-related">
          <a href="/sok/">
            Søk på nettstedet <Arrow />
          </a>
          <a href="/">
            Til forsiden <Arrow />
          </a>
        </nav>
      </section>
    </Frame>
  );
}
