import { useState } from 'react';

export function Avatar({ token, name }: { token: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (!token || broken) return <span className="avatar avatar-ph">{name.slice(0, 1).toUpperCase()}</span>;
  return (
    <img
      className="avatar"
      src={token.startsWith('https://') ? token : `/api/m/raw/${token}`}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}
