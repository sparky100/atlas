import { webAddress } from '../../../tools/webAddress';
import styles from './UrlField.module.css';

export interface UrlFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

/**
 * The one box for a web address. An "Open" link sits beside it so a person can
 * read the page without copying the address into a new tab. It opens in a new
 * tab, only for an http or https address; for anything else it is switched off.
 * Every screen asking for a web address uses this (Simon, 2026-12-04: URLs must
 * be easily clickable everywhere).
 */
export function UrlField({ label, value, onChange, placeholder, disabled }: UrlFieldProps) {
  const href = webAddress(value);
  return (
    <label className={styles.field}>
      {label}
      <span className={styles.row}>
        <input type="url" value={value} placeholder={placeholder} disabled={disabled} onChange={(event) => { onChange(event.target.value); }} />
        {href !== null ? (
          <a className={styles.open} href={href} target="_blank" rel="noopener noreferrer" aria-label={'Open ' + label + ' in a new tab'}>Open ↗</a>
        ) : (
          <span className={[styles.open, styles.off].join(' ')} role="link" aria-disabled="true" title="Type a full web address starting with http:// or https:// to open it">Open ↗</span>
        )}
      </span>
    </label>
  );
}
