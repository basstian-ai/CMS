import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import { analyticsPresets, defaultAnalyticsPreset, getSiteAnalytics, type AnalyticsPeriod } from "../../lib/cms/analytics";
import { normalized, sectionName } from "../../components/public/content";
import type { ContentItem, Site } from "../../lib/types";

const number = new Intl.NumberFormat("nb-NO");
const percent = new Intl.NumberFormat("nb-NO", {
  style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 0,
});
const shortDate = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric", month: "short", timeZone: "UTC",
});
const calendarDate = new Intl.DateTimeFormat("nb-NO", { dateStyle: "medium", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("nb-NO", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

type AnalyticsRequest = ReturnType<typeof getSiteAnalytics>;
const analyticsId = "besoksstatistikk";

function AnalyticsPeriodControls({ period, contentFilters }: {
  period: AnalyticsPeriod;
  contentFilters: Record<string, string>;
}) {
  const filters = Object.entries(contentFilters).filter(([, value]) => value);
  const selected = period.selection ?? defaultAnalyticsPreset;

  return (
    <div className="bk-analytics-controls">
      <nav className="bk-status-filters" aria-label="Periode for besøksstatistikk">
        {Object.entries(analyticsPresets).map(([value, label]) => {
          const query = new URLSearchParams([...filters, ["statistikk", value]]);
          return (
            <Link key={value} href={"/admin?" + query + "#" + analyticsId} prefetch={false} scroll={false}
              aria-current={value === selected ? "page" : undefined}>
              {label}
            </Link>
          );
        })}
      </nav>
      <Form action={"/admin#" + analyticsId} className="bk-analytics-date" prefetch={false} scroll={false}>
        {filters.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <label>Velg dato
          <input key={selected} type="date" name="statistikk" max={period.today} defaultValue={period.date} required />
        </label>
        <button type="submit" className="bk-secondary">Vis dato</button>
      </Form>
    </div>
  );
}

async function AnalyticsPreview({ request, site }: { request: AnalyticsRequest; site: Site }) {
  const stats = await request;
  if (!stats) return <span className="bk-analytics-preview">Ikke koblet til</span>;
  const { visitors } = stats;
  const plays = site === "kirke" ? stats.sermonPlays : undefined;
  return (
    <span className="bk-analytics-preview">
      {visitors !== undefined && (
        <span><strong>{number.format(visitors)}</strong> {visitors === 1 ? "unik besøkende" : "unike besøkende"}</span>
      )}{" "}
      {plays !== undefined && (
        <span><strong>{number.format(plays)}</strong> {plays === 1 ? "taleavspilling" : "taleavspillinger"}</span>
      )}
      {visitors === undefined && plays === undefined && "Nøkkeltall utilgjengelige"}
    </span>
  );
}

function Metric({ label, current, previous, days }: {
  label: string;
  current: number | undefined;
  previous: number | undefined;
  days: number;
}) {
  const change = current !== undefined && previous ? (current - previous) / previous : undefined;
  const direction = change === undefined || Math.round(Math.abs(change) * 100) === 0
    ? undefined : change > 0 ? "up" : "down";
  return (
    <div>
      <dt>{label}</dt>
      <dd className="bk-analytics-total">
        {current === undefined ? <small>Utilgjengelig</small> : number.format(current)}
      </dd>
      {change !== undefined && (
        <dd className="bk-analytics-change">
          <strong data-direction={direction}>
            {percent.format(change)}
          </strong>{" "}mot foregående {days} dager
        </dd>
      )}
      {current !== undefined && previous === 0 && (
        <dd className="bk-analytics-change">Ingen registrert i forrige periode</dd>
      )}
    </div>
  );
}

function VisitorChart({ daily }: {
  daily: { day: number; visitors: number | undefined }[] | undefined;
}) {
  const peak = daily ? Math.max(0, ...daily.map(({ visitors }) => visitors ?? 0)) : 0;
  const axisStep = peak > 10 ? Math.ceil(peak / 20) * 10 : Math.max(1, Math.ceil(peak / 2));
  const axisMax = 2 * axisStep;

  return (
    <section className="bk-analytics-chart" aria-labelledby="bk-analytics-chart-title">
      <h2 id="bk-analytics-chart-title">Besøkende per dag</h2>
      {daily === undefined ? <p>Dagsgrafen er utilgjengelig.</p> :
        peak === 0 ? <p>Ingen besøk registrert i perioden.</p> : (
          <>
            <div className="bk-analytics-plot" aria-hidden="true">
              <div className="bk-analytics-axis">
                {[axisMax, axisStep, 0].map(tick => <span key={tick}>{number.format(tick)}</span>)}
              </div>
              <div className="bk-analytics-columns">
                {daily.map(({ day, visitors }) => (
                  <span key={day} data-missing={visitors === undefined} title={fullDate.format(day) + " · " +
                    (visitors === undefined ? "Ingen data" : number.format(visitors) + " besøkende")}
                  >
                    {visitors !== undefined && (
                      <i style={{ height: visitors / axisMax * 100 + "%" }} />
                    )}
                  </span>
                ))}
              </div>
              <div className="bk-analytics-dates">
                {[0, Math.floor(daily.length / 3), Math.floor(2 * daily.length / 3), daily.length - 1].map(index => (
                  <span key={index} style={{ gridColumn: index + 1 }}>{shortDate.format(daily[index].day)}</span>
                ))}
              </div>
            </div>
            {daily.some(({ visitors }) => visitors === undefined) && (
              <p className="bk-analytics-chart-note">Skraverte dager mangler målinger.</p>
            )}
            <details className="bk-analytics-daily">
              <summary>Se dagstall</summary>
              <table>
                <thead><tr><th scope="col">Dato</th><th scope="col">Besøkende</th></tr></thead>
                <tbody>
                  {daily.map(({ day, visitors }) => (
                    <tr key={day}>
                      <th scope="row">{fullDate.format(day)}</th>
                      <td>{visitors === undefined ? "Ingen data" : number.format(visitors)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
    </section>
  );
}

async function AnalyticsDetails({ request, site, published, period }: {
  request: AnalyticsRequest;
  site: Site;
  published: ContentItem[];
  period: AnalyticsPeriod;
}) {
  const stats = await request;
  if (!stats) return <p>Besøksstatistikk er ikke koblet til.</p>;

  const titles = new Map(published.map(item => [normalized(item.path), item.title]));
  const mostViews = stats.pages?.[0]?.views ?? 1;

  return (
    <>
      <p className="bk-analytics-period">
        {period.days === 1
          ? fullDate.format(stats.lastDay) + (period.partial ? " · så langt i dag" : "")
          : shortDate.formatRange(stats.start, stats.lastDay) + " · " + period.days + " hele dager (UTC)"}
      </p>
      <dl className="bk-analytics-metrics">
        <Metric label="Unike besøkende" current={stats.visitors} previous={stats.previousVisitors} days={period.days} />
        {site === "kirke" && (
          <Metric label="Taleavspillinger på nettstedet" current={stats.sermonPlays} previous={stats.previousSermonPlays} days={period.days} />
        )}
      </dl>
      {period.days > 1 && <VisitorChart daily={stats.dailyVisitors} />}
      <section className="bk-analytics-pages" aria-labelledby="bk-analytics-pages-title">
        <header>
          <h2 id="bk-analytics-pages-title">Mest besøkte sider</h2>
          {!!stats.pages?.length && <span aria-hidden="true">Sidevisninger</span>}
        </header>
        {stats.pages === undefined ? <p>Sidevisninger er utilgjengelige.</p> :
          stats.pages.length === 0 ? <p>Ingen sidevisninger registrert i perioden.</p> : (
            <ol role="list">
              {stats.pages.map(({ path, views }) => {
                const key = normalized(path);
                const title = key === "/" ? "Forsiden" : sectionName(key, "nb") ?? titles.get(key) ?? path;
                return (
                  <li key={path}>
                    <a href={path}>{title}</a>
                    <span className="bk-analytics-page-bar" aria-hidden="true">
                      <i style={{ width: views / mostViews * 100 + "%" }} />
                    </span>
                    <span className="bk-analytics-views">
                      {number.format(views)}
                      <span className="bk-analytics-sr-only"> {views === 1 ? "sidevisning" : "sidevisninger"}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
      </section>
    </>
  );
}

export function AnalyticsPanel({ site, published, period, contentFilters }: {
  site: Site;
  published: ContentItem[];
  period: AnalyticsPeriod;
  contentFilters: Record<string, string>;
}) {
  const request = getSiteAnalytics(site, period);
  const selected = period.selection ?? defaultAnalyticsPreset;
  const label = period.date ? calendarDate.format(period.lastDay) : analyticsPresets[selected as keyof typeof analyticsPresets];

  return (
    <details id={analyticsId} className="bk-panel bk-analytics" open={period.selection !== undefined}>
      <summary>
        <span className="bk-analytics-overview">
          <span className="bk-analytics-title">Besøksstatistikk</span>{" "}
          <span>{label}</span>{" "}
          <Suspense key={selected} fallback={<span className="bk-analytics-preview">Laster nøkkeltall …</span>}>
            <AnalyticsPreview request={request} site={site} />
          </Suspense>
        </span>
      </summary>
      <div className="bk-analytics-body">
        <AnalyticsPeriodControls period={period} contentFilters={contentFilters} />
        <Suspense key={selected} fallback={<p role="status">Laster statistikk …</p>}>
          <AnalyticsDetails request={request} site={site} published={published} period={period} />
        </Suspense>
      </div>
    </details>
  );
}
