import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import { App } from './App';
import { registerPwaServiceWorker } from './services/pwaService';

const rootEl = document.getElementById('root');

if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

// Register offline-capable PWA Service Worker (Web non-Electron, non-file: protocol only)
void registerPwaServiceWorker();
