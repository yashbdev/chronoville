import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/utils/gsap';
import '@/styles/index.css';
import Root from '@/Root';
import { keepReport } from '@/utils/report';

keepReport();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root not found in document.');
}

createRoot(rootElement).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
