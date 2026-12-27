import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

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
