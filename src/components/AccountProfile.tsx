import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../i18n';
import { useAuth } from '../lib/auth';
import { formatStamp } from '../lib/format';
import { go } from '../lib/router';
import { providerLabel } from '../lib/labels';
import { GithubMark, GoogleMark, GoogleWord } from './Icon';
import { TwoFactorPanel } from './TwoFactor';

interface Profiles {
  user: { id: string; email: string; name: string; created: number; lastLogin: number; provider: string };
  twoFactor: { enabled: boolean; recoveryLeft: number };
  profiles: { provider: string; updated: number; data: Record<string, any> }[];
}

const iso = (seconds: number): string => (seconds ? new Date(seconds * 1000).toISOString() : '');

function Avatar({ token, name }: { token: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (!token || broken) return <span className="avatar avatar-ph">{name.slice(0, 1).toUpperCase()}</span>;
  return (
    <img
      className="avatar"
      src={`/api/m/raw/${token}`}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

function Facts({ rows }: { rows: { label: string; value: string | number | null | undefined }[] }) {
  const shown = rows.filter((row) => row.value !== '' && row.value !== null && row.value !== undefined);
  if (shown.length === 0) return null;
  return (
    <dl className="facts-grid">
      {shown.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AccountProfile() {
  const { t, lang, settings } = useApp();
  const { admin, signOut, refresh } = useAuth();
  const [data, setData] = useState<Profiles | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/profile', { credentials: 'same-origin' });
      if (!response.ok) throw new Error('failed');
      setData((await response.json()) as Profiles);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (failed) {
    return (
      <div className="auth">
        <div className="auth-card">
          <h1>{t.auth.errors.generic}</h1>
          <button type="button" className="btn btn-wide" onClick={load}>
            {t.auth.working}
          </button>
        </div>
      </div>
    );
  }
  if (!data) return <div className="auth" />;

  const p = t.auth.profile;
  const stamp = (seconds: number) => formatStamp(iso(seconds), lang, settings.clock);
  const github = data.profiles.find((item) => item.provider === 'github');
  const google = data.profiles.find((item) => item.provider === 'google');
  const avatar = (github?.data.avatar || google?.data.avatar || null) as string | null;
  const yesNo = (value: unknown) => (value ? p.yes : p.no);

  return (
    <div className="acct-scroll">
    <div className="acct">
      <section className="acct-card">
        <div className="acct-head">
          <Avatar token={avatar} name={data.user.name} />
          <div className="acct-title">
            <h1>{data.user.name}</h1>
            <p className="muted" dir="ltr">
              {data.user.email}
            </p>
            <div className="acct-sub">
              <span className="pill">{providerLabel(data.user.provider)}</span>
            </div>
          </div>
          <div className="acct-actions">
            {admin ? (
              <button type="button" className="btn" onClick={() => go('admin')}>
                {t.nav.admin}
              </button>
            ) : null}
            <button type="button" className="btn" onClick={() => signOut()}>
              {t.auth.signOut}
            </button>
          </div>
        </div>
        <Facts
          rows={[
            { label: p.joined, value: stamp(data.user.created) },
            { label: p.lastLogin, value: stamp(data.user.lastLogin) },
            { label: p.method, value: providerLabel(data.user.provider) },
          ]}
        />
      </section>

      {!github && !google ? (
        <section className="acct-card">
          <h3 className="acct-section">{p.connected}</h3>
          <p className="muted">{p.none}</p>
        </section>
      ) : null}

      {github ? (
        <section className="acct-card">
          <h3 className="acct-section">
            <GithubMark /> {p.github}
          </h3>
          <div className="acct-head">
            <Avatar token={github.data.avatar} name={String(github.data.login || '?')} />
            <div className="acct-title">
              <h2>{github.data.name || github.data.login}</h2>
              <a className="link" href={String(github.data.url || '#')} target="_blank" rel="noopener noreferrer" dir="ltr">
                @{github.data.login}
              </a>
              {github.data.bio ? <p>{github.data.bio}</p> : null}
            </div>
          </div>
          <Facts
            rows={[
              { label: p.company, value: github.data.company },
              { label: p.location, value: github.data.location },
              { label: p.website, value: github.data.blog },
              { label: p.twitter, value: github.data.twitter ? `@${github.data.twitter}` : '' },
              { label: p.followers, value: github.data.followers },
              { label: p.following, value: github.data.following },
              { label: p.repos, value: github.data.repos },
              { label: p.gists, value: github.data.gists },
              { label: p.hireable, value: yesNo(github.data.hireable) },
              { label: p.created, value: github.data.created ? stamp(Date.parse(github.data.created) / 1000) : '' },
            ]}
          />
          {Array.isArray(github.data.orgs) && github.data.orgs.length > 0 ? (
            <>
              <h4 className="group-name">{p.orgs}</h4>
              <ul className="chips">
                {github.data.orgs.map((org: any) => (
                  <li key={org.login} className="pill">
                    <Avatar token={org.avatar} name={org.login} />
                    {org.login}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {Array.isArray(github.data.topRepos) && github.data.topRepos.length > 0 ? (
            <>
              <h4 className="group-name">{p.topRepos}</h4>
              <ul className="repo-list">
                {github.data.topRepos.map((repo: any) => (
                  <li key={repo.name}>
                    <a href={repo.url} target="_blank" rel="noopener noreferrer" dir="ltr">
                      <strong>{repo.name}</strong>
                    </a>
                    {repo.description ? <span className="muted">{repo.description}</span> : null}
                    <small className="muted" dir="ltr">
                      {[repo.language, `${repo.stars} ${p.stars}`].filter(Boolean).join(' · ')}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {Array.isArray(github.data.socials) && github.data.socials.length > 0 ? (
            <>
              <h4 className="group-name">{p.socials}</h4>
              <ul className="repo-list">
                {github.data.socials.map((item: any) => (
                  <li key={item.url}>
                    <a href={item.url} target="_blank" rel="noopener noreferrer" dir="ltr">
                      {providerLabel(String(item.provider || ''))}: {item.url}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {Array.isArray(github.data.emails) && github.data.emails.length > 0 ? (
            <Facts rows={[{ label: p.emails, value: github.data.emails.join(', ') }]} />
          ) : null}
        </section>
      ) : null}

      {google ? (
        <section className="acct-card">
          <h3 className="acct-section" data-brand="google">
            <GoogleMark size={20} /> <GoogleWord />
          </h3>
          <div className="acct-head">
            <Avatar token={google.data.avatar} name={String(google.data.name || '?')} />
            <div className="acct-title">
              <h2>{google.data.name}</h2>
              <p className="muted" dir="ltr">
                {google.data.email}
              </p>
            </div>
          </div>
          <Facts
            rows={[
              { label: p.givenName, value: google.data.givenName },
              { label: p.familyName, value: google.data.familyName },
              { label: p.emailVerified, value: yesNo(google.data.emailVerified) },
              { label: p.locale, value: google.data.locale },
              { label: p.domain, value: google.data.domain },
            ]}
          />
        </section>
      ) : null}

      <section className="acct-card">
        <h3 className="acct-section">{p.security}</h3>
        <TwoFactorPanel
          enabled={data.twoFactor.enabled}
          recoveryLeft={data.twoFactor.recoveryLeft}
          onChange={() => {
            load();
            refresh();
          }}
        />
      </section>
    </div>
    </div>
  );
}
