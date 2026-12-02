import { analyticsDays, getSiteAnalytics } from "../../lib/cms/analytics";
import { normalized, sectionName } from "../../components/public/content";
import type { ContentItem, Site } from "../../lib/types";

const number = new Intl.NumberFormat("nb-NO");

export async function AnalyticsPanel({ site, published }: {
  site: Site;
  published: ContentItem[];
}) {
  const stats = await getSiteAnalytics(site);
  const titles = new Map(published.map(item => [normalized(item.path), item.title]));

  return (
    <section className="bk-panel bk-analytics" aria-labelledby="bk-analytics-title">
      <h2 id="bk-analytics-title">Besøksstatistikk</h2>
      <p className="bk-analytics-period">Siste {analyticsDays} dager</p>
      {!stats ? <p>Besøksstatistikk er ikke koblet til.</p> : (
        <div className="bk-analytics-grid">
          <dl>
            <dt>Unike besøkende</dt>
            <dd>{stats.visitors === undefined ? <small>Utilgjengelig</small> : number.format(stats.visitors)}</dd>
            {site === "kirke" && <>
              <dt>Taleavspillinger på nettstedet</dt>
              <dd>{stats.sermonPlays === undefined ? <small>Utilgjengelig</small> : number.format(stats.sermonPlays)}</dd>
            </>}
          </dl>
          <div>
            <h3>Mest besøkte sider</h3>
            {stats.pages === undefined ? <p>Sidevisninger er utilgjengelige.</p> :
              stats.pages.length === 0 ? <p>Ingen sidevisninger registrert i perioden.</p> : (
                <ol>
                  {stats.pages.map(({ path, views }) => {
                    const key = normalized(path);
                    const title = key === "/" ? "Forsiden" : sectionName(key, "nb") ?? titles.get(key) ?? path;
                    return (
                      <li key={path}>
                        <div>
                          <a href={path}>{title}</a>
                          <span>{number.format(views)} {views === 1 ? "visning" : "visninger"}</span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
          </div>
        </div>
      )}
    </section>
  );
}
