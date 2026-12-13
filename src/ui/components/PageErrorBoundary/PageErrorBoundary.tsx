import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '../Button/Button';
import { Text } from '../Text/Text';

export interface PageErrorBoundaryProps {
  children: ReactNode;
}

interface PageErrorBoundaryState {
  failed: boolean;
  detail: string;
}

/**
 * Catches a page that fails while drawing, so the person sees a plain message and a way back instead of a blank
 * screen. Nothing is lost: nothing is written by drawing a page, and "Reload" asks for the page again. The cause is
 * logged to the browser console for whoever is looking into it.
 */
export class PageErrorBoundary extends Component<PageErrorBoundaryProps, PageErrorBoundaryState> {
  override state: PageErrorBoundaryState = { failed: false, detail: '' };

  static getDerivedStateFromError(error: unknown): PageErrorBoundaryState {
    return { failed: true, detail: error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 300) : 'Unknown error' };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('Page failed to draw', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" style={{ padding: 'var(--space-8)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', alignItems: 'flex-start' }}>
        <Text as="h1" size="lg">
          This page couldn't be shown
        </Text>
        <Text as="p" tone="muted">
          Nothing has been lost. Reloading usually fixes it, for example after Atlas has been updated. If it keeps happening, tell us which page you were on.
        </Text>
        <Text as="p" size="xs" tone="muted">
          Details for support: {this.state.detail} ({window.location.pathname})
        </Text>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <Button
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              window.location.assign('/');
            }}
          >
            Go to Home
          </Button>
        </div>
      </main>
    );
  }
}
