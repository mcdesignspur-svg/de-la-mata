import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initNeon } from './lib/neon';
import './styles.css';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root container "#root" not found');

void initNeon().then(() => {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
