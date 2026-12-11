import { Text } from '../components/Text/Text';
import type { ProjectStartedSummary } from './projectStartedSummary';
import styles from './ProjectStartedBanner.module.css';

import { savedAndNotSaved } from './projectStartedSummary';

export function ProjectStartedBanner({ summary, canEditScope }: { summary: ProjectStartedSummary; canEditScope: boolean }) {
  const { saved, notYet } = savedAndNotSaved(summary);
  return (
    <div className={styles.banner} role="status" data-testid="project-started-banner">
      <Text as="p">
        <b>{summary.proposed ? 'Project proposed.' : 'Project started.'}</b> Saved: {saved}.{notYet !== null ? ` Not written yet: ${notYet}.` : ''}
      </Text>
      <Text as="p">
        <b>Next: check the scope.</b> {canEditScope ? 'Add what this project touches, or remove what it does not. Changes to the scope save straight away.' : 'It is listed below.'}
      </Text>
    </div>
  );
}
