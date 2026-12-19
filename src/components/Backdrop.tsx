import { useApp } from '../i18n';

export function Backdrop() {
  const { settings } = useApp();
  if (settings.backdrop === 'off') return null;
  return <div className="backdrop" data-style={settings.backdrop} aria-hidden="true" />;
}
