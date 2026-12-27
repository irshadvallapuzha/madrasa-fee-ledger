import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { tryAutoReloadForUpdate } from './components/ErrorBoundary';
import './index.css';

// Recover automatically when an open tab requests an outdated chunk after deploy
window.addEventListener('vite:preloadError', (event) => {
  if (tryAutoReloadForUpdate()) {
    event.preventDefault();
  }
});

// Activate non-blocking Google Fonts stylesheet once downloaded without inline script attributes
const googleFontLink = document.getElementById('google-fonts-css') as HTMLLinkElement | null;
if (googleFontLink) {
  if (googleFontLink.sheet) {
    googleFontLink.media = 'all';
  } else {
    googleFontLink.addEventListener('load', () => {
      googleFontLink.media = 'all';
    });
  }
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
