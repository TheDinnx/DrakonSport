import { useEffect, useState } from 'react';
import { useApp } from '../i18n';
import { cleanStory, formatStamp } from '../lib/format';
import type { NewsItem } from '../types';
import { Icon } from './Icon';

function Picture({ token, large = false }: { token: string | null; large?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!token || broken) {
    return (
      <span className="story-ph" aria-hidden="true">
        <Icon name="news" size={large ? 44 : 28} />
      </span>
    );
  }
  return (
    <img
      src={`/api/m/raw/${token}`}
      alt=""
      loading={large ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

const stamp = (item: NewsItem, lang: 'en' | 'ar', clock: '24' | '12'): string =>
  formatStamp(item.publishedAt, lang, clock) || item.published;

function Reader({ item, onClose }: { item: NewsItem; onClose: () => void }) {
  const { lang, settings, t } = useApp();
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', press);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', press);
    };
  }, [onClose]);
  const text = cleanStory(item.body || item.summary);
  return (
    <div className="sheet-back" onClick={onClose}>
      <article
        className="sheet reader"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="sheet-close" onClick={onClose} aria-label={t.match.close}>
          <Icon name="close" size={18} />
        </button>
        <Picture token={item.image} large />
        <div className="reader-body">
          <h2>{item.title}</h2>
          <small className="muted">
            {[item.source, stamp(item, lang, settings.clock)].filter(Boolean).join(' · ')}
          </small>
          {text ? <p>{text}</p> : null}
        </div>
      </article>
    </div>
  );
}

function Story({
  item,
  lead,
  onOpen,
}: {
  item: NewsItem;
  lead: boolean;
  onOpen: (item: NewsItem) => void;
}) {
  const { lang, settings } = useApp();
  return (
    <li className="story" data-lead={lead || undefined}>
      <button type="button" className="story-card" onClick={() => onOpen(item)}>
        <Picture token={item.image} />
        <span className="story-body">
          <h2>{item.title}</h2>
          {item.summary ? <p>{cleanStory(item.summary)}</p> : null}
          <small className="muted">
            {[item.source, stamp(item, lang, settings.clock)].filter(Boolean).join(' · ')}
          </small>
        </span>
      </button>
    </li>
  );
}

export function StoryList({ items, lead = true }: { items: NewsItem[]; lead?: boolean }) {
  const [open, setOpen] = useState<NewsItem | null>(null);
  return (
    <>
      <ul className="feed">
        {items.map((item, index) => (
          <Story key={item.id} item={item} lead={lead && index === 0} onOpen={setOpen} />
        ))}
      </ul>
      {open ? <Reader item={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
