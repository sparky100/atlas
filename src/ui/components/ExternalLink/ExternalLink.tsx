import type { ReactNode } from 'react';
import { webAddress } from '../../../tools/webAddress';

export interface ExternalLinkProps {
  href: string | null | undefined;
  children: ReactNode;
  className?: string | undefined;
}

/**
 * The one way to show a web address that leaves Atlas (Simon, 2026-12-04: URLs
 * must be easily clickable everywhere). It opens in a new tab so a person keeps
 * their place, and only an http or https address becomes a link: anything else
 * (a `javascript:` address, a file path, "SharePoint › Business cases") is shown
 * as plain text. Screens never write their own `target="_blank"` link.
 */
export function ExternalLink({ href, children, className }: ExternalLinkProps) {
  const safe = webAddress(href);
  if (safe === null) return <span className={className}>{children}</span>;
  return <a className={className} href={safe} target="_blank" rel="noopener noreferrer" title="Opens in a new tab">{children}</a>;
}
