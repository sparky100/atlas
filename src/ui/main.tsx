import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './auth/AuthProvider';
import { queryClient } from './query/queryClient';
import { ThemedApp } from './ThemedApp';

// After Atlas is updated, a page opened from an older copy can fail to fetch its new code and show a blank screen. Reload once to pick up the new copy; the flag stops a loop if the failure is something else.
window.addEventListener('vite:preloadError', () => {
  if (sessionStorage.getItem('atlas-preload-reload') === '1') return;
  sessionStorage.setItem('atlas-preload-reload', '1');
  window.location.reload();
});

const container = document.getElementById('root');
if (!container) throw new Error('#root element not found');

createRoot(container).render(
  <StrictMode>
    {/* E8 item (1): the one shared data-layer cache for the whole app — see queryClient.ts's own comment. Outermost, alongside AuthProvider, since it needs no router context (unlike SelectedRefProvider, mounted inside BrowserRouter in App.tsx). */}
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemedApp />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
