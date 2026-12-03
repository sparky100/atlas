import { Text } from '../components/Text/Text';
import styles from './PortfolioViewStrip.module.css';

export interface PortfolioViewStripProps {
  name: string;
  description: string;
  /** What an empty answer means for this view. */
  whenEmpty: string;
  shownCount: number;
  totalCount: number;
  /** True once a filter or sort has been changed by hand after choosing the view. */
  changed: boolean;
  onShowAll: () => void;
}

/** The title of what the Portfolio is showing: the view's name, how many it found, one plain sentence, and a way back. When the answer is none it says why. */
export function PortfolioViewStrip({ name, description, whenEmpty, shownCount, totalCount, changed, onShowAll }: PortfolioViewStripProps) {
  return (
    <section className={styles.strip} aria-label="The view you are looking at">
      <div className={styles.head}>
        <Text as="h2" size="lg" className={styles.title}>
          {name}
          {changed ? ', changed' : ''}
        </Text>
        <Text as="span" size="sm" tone="muted">
          {shownCount} of {totalCount} {totalCount === 1 ? 'application' : 'applications'}
        </Text>
        <button type="button" className={styles.link} onClick={onShowAll}>
          Show all
        </button>
      </div>
      <Text as="p" size="sm" tone="muted">
        {changed ? `You changed a filter after choosing this view. ${description}` : description}
      </Text>
      {shownCount === 0 && (
        <Text as="p" size="sm" className={styles.empty}>
          {whenEmpty}
        </Text>
      )}
    </section>
  );
}
