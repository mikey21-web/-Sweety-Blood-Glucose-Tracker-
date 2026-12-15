import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { flushQueue, getToken } from './api.js';
import './styles.css';

// A redeploy replaces every hashed chunk. A tab still open then asks for a file
// that no longer exists, gets index.html back, and the dynamic import fails.
// Reload once so the tab picks up the new build, but never in a loop.
window.addEventListener('vite:preloadError', () => {
  try {
    if (sessionStorage.getItem('sweety-preload-reloaded') === '1') return;
    sessionStorage.setItem('sweety-preload-reloaded', '1');
  } catch {
    return;
  }
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>
);

if (getToken()) {
  flushQueue().catch(() => {});
  window.addEventListener('online', () => {
    flushQueue().catch(() => {});
  });
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline support is a progressive enhancement.
    });
  });
}
