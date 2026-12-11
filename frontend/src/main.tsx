import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { i18nReady } from './i18n';

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

// English is bundled and ready at once. For German or Dutch the translations are fetched first,
// so the page does not flash in English; a slow or failed fetch never blocks it for long
// (the app then shows English, the fallback, until the language arrives).
Promise.race([i18nReady, new Promise((resolve) => setTimeout(resolve, 3000))])
  .catch(() => undefined)
  .finally(render);
