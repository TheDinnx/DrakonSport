import { useState } from 'react';

interface Props {
  kind: 'team' | 'league' | 'player' | 'venue';
  id: number;
  name: string;
  size?: number;
}

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

export function Crest({ kind, id, name, size = 28 }: Props) {
  const [broken, setBroken] = useState(false);
  const box = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (!id || broken) {
    return (
      <span className="crest crest-blank" style={box} aria-hidden="true">
        {initials(name)}
      </span>
    );
  }
  return (
    <img
      className="crest"
      style={box}
      src={`/api/m/${kind}/${id}?s=${size * 2}`}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  );
}
