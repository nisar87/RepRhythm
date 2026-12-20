import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // sw.js is rebuilt per deploy (see vite.config.ts); always check the server for it.
  void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
}
