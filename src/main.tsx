import '@fontsource-variable/figtree';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { AppProvider } from './i18n';
import { AuthProvider } from './lib/auth';
import { startClock } from './lib/clock';
import { installHorizontalScroll } from './lib/hscroll';
import { loadGeo } from './lib/geo';
import { loadSettings } from './lib/storage';
import { applySeasonIcon } from './lib/season';
import { applyTheme } from './lib/themes';
import './styles/index.css';

const initial = loadSettings();
applyTheme(initial.theme, initial.accent);
applySeasonIcon();

startClock();
installHorizontalScroll();
await loadGeo();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <AppProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </AppProvider>
  </StrictMode>,
);
