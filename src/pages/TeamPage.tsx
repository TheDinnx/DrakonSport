import { Crest, Flag } from '../components/Crest';
import { StoryList } from '../components/NewsList';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import type { TeamProfile } from '../types';

export function TeamPage({ id }: { id: string }) {
  const { lang, t } = useApp();
  const { data, loading, failed, status, reload } = useResource<TeamProfile>(
    /^\d+$/.test(id) ? endpoint(`v1/team/${id}`, lang) : null,
  );
  if (loading && !data) return <Loading />;
  if (failed && status !== 404) return <Failed onRetry={reload} status={status} />;
  if (!data) return <Empty text={t.team.missing} />;

  const facts: { label: string; value: string }[] = [];
  if (data.venue?.name) {
    facts.push({
      label: t.team.venue,
      value: [data.venue.name, data.venue.city].filter(Boolean).join(', '),
    });
  }
  if (data.venue?.capacity) facts.push({ label: t.team.capacity, value: String(data.venue.capacity) });
  if (data.standing?.rank) {
    facts.push({ label: t.team.standing, value: `#${data.standing.rank}` });
    facts.push({ label: t.league.points, value: String(data.standing.points) });
    facts.push({
      label: `${t.league.won} / ${t.league.drawn} / ${t.league.lost}`,
      value: `${data.standing.won} / ${data.standing.drawn} / ${data.standing.lost}`,
    });
  }

  return (
    <div className="page">
      <header className="profile-head hero">
        <span className="hero-crest">
          <Crest kind="team" id={data.id} name={data.name} size={96} source={256} />
        </span>
        <div className="profile-title">
          <h1 className="page-title">{data.name}</h1>
          <div className="profile-sub">
            {data.countryId ? <Flag id={data.countryId} size={18} /> : null}
            {data.country ? <span className="muted">{data.country}</span> : null}
          </div>
        </div>
      </header>
      {facts.length > 0 ? (
        <dl className="facts-grid">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd dir="ltr">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {data.trophies.length > 0 ? (
        <section className="block">
          <h3 className="group-title">{t.team.trophies}</h3>
          <dl className="facts-grid">
            {data.trophies.map((item, index) => (
              <div key={`${item.label}-${index}`}>
                <dt>{item.label}</dt>
                <dd dir="ltr">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {data.news.length > 0 ? (
        <section className="block">
          <h3 className="group-title">{t.team.news}</h3>
          <StoryList items={data.news} lead={false} />
        </section>
      ) : null}
    </div>
  );
}
