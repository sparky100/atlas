import { useState, type ReactNode } from 'react';
import layoutStyles from '../../styles/layout.module.css';
import { Button } from '../Button/Button';
import { Panel } from '../Panel/Panel';
import { Text } from '../Text/Text';

export interface StartPanelProps {
  /** The heading when open and the button label when closed, e.g. "Start a project". */
  title: string;
  /** True when the person arrived with something to start from (a finding, an element, an unfinished draft kept on this device): the form is open so that work is not hidden. */
  defaultOpen?: boolean;
  children: ReactNode;
}

/**
 * A "start something" form on a list page (Projects, Decisions, Changes). Opened from the menu, the page shows its list
 * with one button; the form opens when the person asks for it, or when they arrive from a "Start a …" link that already
 * carries what to start from (Simon, 2026-12-13). Nothing in the form is mounted while it is closed, so it is never
 * half-filled behind the person's back.
 */
export function StartPanel({ title, defaultOpen = false, children }: StartPanelProps) {
  // Derived, so a later arrival with something to start from (another link to the same page) opens it too.
  const [asked, setAsked] = useState(false);
  const open = defaultOpen || asked;

  if (!open) {
    return (
      <div className={layoutStyles.formCard}>
        <Button variant="primary" onClick={() => { setAsked(true); }} aria-expanded={false}>
          {title}
        </Button>
      </div>
    );
  }
  return (
    <Panel className={layoutStyles.formCard}>
      <Text as="h2" size="lg">
        {title}
      </Text>
      {children}
    </Panel>
  );
}
