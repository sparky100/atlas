import { citationLabel, type OptionCatalogueSource, type OptionSource } from '../../contracts/optionSource';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { Text } from '../components/Text/Text';
import { MakeProductOption, type MakeProductOptionProps } from './MakeProductOption';
import { ProductInModelNote } from './ProductInModelNote';
import type { ModelElementName } from './productInModel';
import styles from './OptionSources.module.css';
import { ExternalLink } from '../components/ExternalLink/ExternalLink';

function standingText(source: OptionCatalogueSource): string {
  switch (source.standing) {
    case 'current':
      return `current in ${citationLabel(source)}`;
    case 'replaced':
      return `saved from ${citationLabel(source)}, which has since been replaced`;
    case 'withdrawn':
      return `saved from ${citationLabel(source)}, now withdrawn`;
  }
}

/**
 * The evidence saved with an option when it was added. It is deliberately
 * quiet and collapsed: the option's own words come first, and a reader who
 * wants to check where they came from can open this. The standing line is
 * live; everything else is the saved citation, never re-read from the
 * catalogue as if it were current. A web page is shown as unreviewed and
 * never carries a reviewer line.
 */
export function OptionSources({ sources, makeOption, modelElements = [] }: { sources: readonly OptionSource[]; makeOption?: MakeProductOptionProps | undefined; modelElements?: readonly ModelElementName[] | undefined }) {
  if (sources.length === 0) return null;
  const hasWeb = sources.some((source) => source.kind === 'web');
  return (
    <div data-testid="option-sources" className={styles.block}>
      <CollapsibleSection title="Sources" meta={`(${String(sources.length)})`} defaultOpen={false}>
        <Text as="p" size="xs" tone="muted">
          Saved when this option was added. Candidates, not a recommendation.
        </Text>
        {hasWeb && (
          <Text as="p" size="xs" tone="muted">
            Catalogue claims are reviewed; web pages are not. A checked web page shows what the person said it supports.
          </Text>
        )}
        <ul className={styles.list}>
          {sources.map((source) => (
            <li key={source.id} className={styles.source}>
              {source.kind === 'catalogue' ? (
                <>
                  <Text as="p" size="sm">
                    {source.product} — {source.vendor}
                  </Text>
                  <Text as="p" size="xs" tone="muted">
                    {standingText(source)}
                  </Text>
                  <ProductInModelNote productName={source.product} elements={modelElements} />
                  <ul className={styles.claims}>
                    {source.claims.map((claim) => (
                      <li key={String(claim.position)}>
                        <ExternalLink href={claim.sourceUrl}>
                          {claim.statement}
                        </ExternalLink>
                        <Text as="span" size="xs" tone="muted">
                          {' '}
                          — source dated {claim.sourceDate}
                        </Text>
                      </li>
                    ))}
                  </ul>
                  {makeOption !== undefined && source.standing === 'current' && (
                    <MakeProductOption
                      product={{ product: source.product, vendor: source.vendor, summary: source.summary, sector: source.sector, version: source.version, entryCode: source.entryCode }}
                      optionTitles={makeOption.optionTitles}
                      onMake={makeOption.onMake}
                    />
                  )}
                </>
              ) : (
                <>
                  <ExternalLink href={source.url}>
                    <Text as="p" size="sm">
                      {source.title}
                    </Text>
                  </ExternalLink>
                  <Text as="p" size="xs" tone="muted">
                    {source.publisher ?? 'Web page'} · retrieved {source.retrievedAt.slice(0, 10)}
                    {source.checkedAt !== null ? ` · checked by a person on ${source.checkedAt.slice(0, 10)}` : ' · not checked'}
                  </Text>
                  {source.excerpt !== null && (
                    <Text as="p" size="sm" tone="muted">
                      {source.excerpt}
                    </Text>
                  )}
                  {source.assertion !== null && (
                    <Text as="p" size="sm">
                      Supports: {source.assertion}
                    </Text>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </CollapsibleSection>
    </div>
  );
}
