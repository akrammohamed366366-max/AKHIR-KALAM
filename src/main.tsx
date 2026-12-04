import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Tier 1 Maps Quota Defense: capture Google Maps auth/quota runtime failures globally
if (typeof window !== 'undefined') {
  const w = window as unknown as { gm_authFailure?: () => void };
  const prevAuthFailure = w.gm_authFailure;
  w.gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: 'gm_authFailure' }));
    if (typeof prevAuthFailure === 'function') {
      prevAuthFailure();
    }
  };

  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    const text = args.map((arg) => (typeof arg === 'string' ? arg : '')).join(' ');
    if (text.includes('OverQuotaMapError') || text.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: text }));
    }
    origConsoleError.apply(console, args);
  };
}

createRoot(document.getElementById('root')!).render(<App />);
