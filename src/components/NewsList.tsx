import { useState } from 'react';
import type { NewsItem } from '../types';
import { Icon } from './Icon';

function Picture({ token }: { token: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!token || broken) {
    return (
      <span className="story-ph" aria-hidden="true">
        <Icon name="news" size={28} />
      </span>
    );
  }
  return (
    <img
      src={`/api/m/raw/${token}`}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

function Story({ item, lead }: { item: NewsItem; lead: boolean }) {
  const body = (
    <>
      <Picture token={item.image} />
      <div className="story-body">
        <h2>{item.title}</h2>
        {item.summary ? <p>{item.summary}</p> : null}
        {item.source || item.published ? (
          <small className="muted">{[item.source, item.published].filter(Boolean).join(' · ')}</small>
        ) : null}
      </div>
    </>
  );
  return (
    <li className="story" data-lead={lead || undefined}>
      {item.url ? (
        <a className="story-link" href={item.url} target="_blank" rel="noopener noreferrer">
          {body}
        </a>
      ) : (
        <div className="story-link">{body}</div>
      )}
    </li>
  );
}

export function StoryList({ items, lead = true }: { items: NewsItem[]; lead?: boolean }) {
  return (
    <ul className="feed">
      {items.map((item, index) => (
        <Story key={item.id} item={item} lead={lead && index === 0} />
      ))}
    </ul>
  );
}
