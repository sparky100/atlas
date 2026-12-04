import { webAddress } from '../../../tools/webAddress';
import styles from './UrlField.module.css';

export interface UrlFieldProps {
  /** The visible label. Leave out when the screen already labels the box (give `ariaLabel` or an `id` with its own label). */
  label?: string | undefined;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string | undefined;
  disabled?: boolean | undefined;
  id?: string | undefined;
  ariaLabel?: string | undefined;
  ariaInvalid?: boolean | undefined;
  ariaDescribedBy?: string | undefined;
  inputClassName?: string | undefined;
}

/**
 * The one box for a web address. An "Open" link sits beside it so a person can
 * read the page without copying the address into a new tab. It opens in a new
 * tab, only for an http or https address; for anything else it is switched off.
 * Every screen asking for a web address uses this (Simon, 2026-12-04: URLs must
 * be easily clickable everywhere).
 */
export function UrlField({ label, value, onChange, placeholder, disabled, id, ariaLabel, ariaInvalid, ariaDescribedBy, inputClassName }: UrlFieldProps) {
  const href = webAddress(value);
  const row = (
    <span className={styles.row}>
      <input
        id={id} type="url" className={inputClassName} value={value} placeholder={placeholder} disabled={disabled}
        aria-label={ariaLabel} aria-invalid={ariaInvalid} aria-describedby={ariaDescribedBy}
        onChange={(event) => { onChange(event.target.value); }}
      />
      {href !== null ? (
        <a className={styles.open} href={href} target="_blank" rel="noopener noreferrer" aria-label="Open the page at this address">Open ↗</a>
      ) : (
        <span className={[styles.open, styles.off].join(' ')} role="link" aria-disabled="true" title="Type a full web address starting with http:// or https:// to open it">Open ↗</span>
      )}
    </span>
  );
  if (label === undefined) return <span className={styles.field}>{row}</span>;
  return <label className={styles.field}>{label}{row}</label>;
}
