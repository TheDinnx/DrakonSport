import { useMemo } from 'react';
import { qrMatrix } from '../lib/qr';

export function QrCode({ text }: { text: string }) {
  const matrix = useMemo(() => {
    try {
      return qrMatrix(text);
    } catch {
      return null;
    }
  }, [text]);
  if (!matrix) return null;
  const quiet = 4;
  const total = matrix.length + quiet * 2;
  let path = '';
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }),
  );
  return (
    <svg className="qr" viewBox={`0 0 ${total} ${total}`} shapeRendering="crispEdges" role="img">
      <rect width={total} height={total} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
