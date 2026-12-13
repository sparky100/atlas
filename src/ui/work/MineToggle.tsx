import { useSearchParams } from 'react-router';
import { Button } from '../components/Button/Button';
import styles from './MineToggle.module.css';

/** "Whose" for the Decisions and Changes lists: everyone's, or only mine. Kept in the URL (`?who=mine`) so a link or a return keeps it. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook and its toggle belong together
export function useWhoFilter(): { mine: boolean; setMine: (mine: boolean) => void } {
  const [params, setParams] = useSearchParams();
  const mine = params.get('who') === 'mine';
  const setMine = (next: boolean): void => {
    setParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        if (next) updated.set('who', 'mine');
        else updated.delete('who');
        return updated;
      },
      { replace: true },
    );
  };
  return { mine, setMine };
}

export function MineToggle({ mine, onChange, what }: { mine: boolean; onChange: (mine: boolean) => void; what: string }) {
  return (
    <div className={styles.toggle} role="group" aria-label={`Whose ${what}`}>
      <Button variant={mine ? 'ghost' : 'secondary'} aria-pressed={!mine} onClick={() => { onChange(false); }}>
        All
      </Button>
      <Button variant={mine ? 'secondary' : 'ghost'} aria-pressed={mine} onClick={() => { onChange(true); }}>
        Mine
      </Button>
    </div>
  );
}
