import { useId, useState, type ReactNode } from 'react';
import styles from './PhoneMoreMenu.module.css';

/**
 * A "⋯" button that opens a short list of page actions below the title. Used on a phone, where links and buttons that sat in a row on a wide screen would otherwise stack above the list. It is a plain disclosure, so it works with a keyboard and a screen reader without any extra handling.
 */
export function PhoneMoreMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={id} aria-label="More actions" onClick={() => { setOpen((o) => !o); }}>
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div id={id} className={styles.menu}>
          {children}
        </div>
      )}
    </div>
  );
}
