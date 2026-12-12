import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Toaster } from './components/ui/toaster';
import { useHash } from './lib/use-hash';
import './styles/index.css';

// The design reference page exists only in development: the production build drops it.
const DesignPage = import.meta.env.DEV ? lazy(() => import('./design/design-page')) : null;

function Root() {
  const hash = useHash();
  if (DesignPage && hash === '#/design') {
    return (
      <Suspense>
        <DesignPage />
      </Suspense>
    );
  }
  return <App />;
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <Root />
    <Toaster />
  </StrictMode>,
);
