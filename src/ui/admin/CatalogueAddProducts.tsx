import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { addPlatform } from '../../db/catalogueAdmin';
import { LinkButton } from '../components/Button/LinkButton';
import { supabase } from '../supabaseClient';
import { errorText } from './adminErrorText';
import { CatalogueFindPlatforms } from './CatalogueFindPlatforms';
import { CatalogueFindProducts } from './CatalogueFindProducts';
import { CatalogueFindSupports } from './CatalogueFindSupports';
import { CatalogueLoadResearch } from './CatalogueLoadResearch';
import styles from './CatalogueAdmin.module.css';

type Search = 'capability' | 'platforms';

/** The drafts added in this visit by one route, and whether the Researcher found them (then the capability check starts by itself). */
interface Batch { no: number; ids: { id: string; product: string }[]; researcher: boolean; label: string }

/**
 * `/platform-admin/catalogue/add` — every way to put products into the library on
 * one screen: type one (with a platform), load your own research, or let the
 * Researcher search. Every way saves drafts, and the screen then says how many
 * were added and where to go next (Link, Review), opening that step of the
 * Product library. Drafts the Researcher found are also checked against every
 * published capability set straight away; typed and loaded ones have a button.
 * Nothing found or loaded is linked, reviewed or published here.
 */
export function CatalogueAddProducts() {
  const navigate = useNavigate();
  const [platformName, setPlatformName] = useState('');
  const [platformVendor, setPlatformVendor] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState<Search>('capability');
  const [batch, setBatch] = useState<Batch | null>(null);

  const added = (label: string, researcher: boolean) => (ids: { id: string; product: string }[]) => {
    setBatch((current) => ({ no: (current?.no ?? 0) + 1, ids, researcher, label }));
  };

  return (
    <div className={styles.page} data-testid="catalogue-add-products">
      {error !== '' && <p role="alert" className={styles.error}>{error}</p>}
      {batch !== null && (
        <section className={styles.panel} aria-label="Added" data-testid="added-strip">
          <h2 className={styles.panelTitle}>{String(batch.ids.length)} draft{batch.ids.length === 1 ? '' : 's'} added from {batch.label}</h2>
          <p className={styles.sectionHint}>
            They are drafts: nothing is linked, reviewed or published. {batch.researcher ? 'The Researcher is checking what they support across every published capability set. ' : ''}Next, open <Link to="/platform-admin/catalogue?step=link">Link</Link> to tie them to capabilities, then <Link to="/platform-admin/catalogue?step=review">Review</Link> their claims.
          </p>
          <CatalogueFindSupports key={`batch-${String(batch.no)}`} candidates={batch.ids} autoRun={batch.researcher} onChanged={() => undefined} />
        </section>
      )}
      <section className={styles.panel} aria-label="Type one" data-testid="add-type-one">
        <h2 className={styles.panelTitle}>Type one</h2>
        <p className={styles.sectionHint}>Add a single product by hand. The library is searched first, so you do not make a second copy.</p>
        <div className={styles.actions}>
          <LinkButton variant="secondary" to="/platform-admin/catalogue/products/new">New product</LinkButton>
        </div>
        <details className={styles.section} data-testid="add-platform">
          <summary>
            <span className={styles.sectionTitle}>Add a platform</span>
            <span className={styles.sectionHint}>Enter its name and vendor. It is added as a draft and the Researcher then searches for its components.</span>
          </summary>
          <form className={styles.sectionBody} onSubmit={(event) => {
            event.preventDefault();
            setAdding(true); setError('');
            void addPlatform(supabase, platformVendor, platformName)
              // A platform already in the library is opened, not copied (rule I1), and its search starts there.
              .then((result) => navigate(`/platform-admin/catalogue/products/${result.platformId}`, { state: { findComponents: true } }))
              .catch((cause: unknown) => { setError(errorText(cause)); })
              .finally(() => { setAdding(false); });
          }}>
            <label>Platform name <input value={platformName} onChange={(event) => { setPlatformName(event.target.value); }} placeholder="SAP S/4HANA Utilities" /></label>
            <label>Vendor <input value={platformVendor} onChange={(event) => { setPlatformVendor(event.target.value); }} placeholder="SAP" /></label>
            <button type="submit" disabled={adding || platformName.trim() === '' || platformVendor.trim() === ''}>{adding ? 'Adding…' : 'Add platform and find its components'}</button>
          </form>
        </details>
      </section>
      <section className={styles.panel} aria-label="Load your own research" data-testid="add-load-research">
        <h2 className={styles.panelTitle}>Load your own research</h2>
        <p className={styles.sectionHint}>Paste a table you researched yourself, in a spreadsheet or an AI chat. Nothing here is sent to an AI.</p>
        <CatalogueLoadResearch onAdded={added('your research', false)} />
      </section>
      <section className={styles.panel} aria-label="Let the Researcher search" data-testid="add-researcher">
        <h2 className={styles.panelTitle}>Let the Researcher search</h2>
        <p className={styles.sectionHint}>The platform AI searches the public web and drafts products, each with a quoted sentence from the vendor’s page. Choose what to start from. To find a platform’s own modules, open the platform and press Find components.</p>
        <ul className={styles.chips} aria-label="Start from" data-testid="search-from">
          <li><button type="button" className={styles.chipButton} aria-pressed={search === 'capability'} onClick={() => { setSearch('capability'); }}>A capability</button></li>
          <li><button type="button" className={styles.chipButton} aria-pressed={search === 'platforms'} onClick={() => { setSearch('platforms'); }}>A sector’s main platforms</button></li>
        </ul>
        {search === 'capability' ? <CatalogueFindProducts onAdded={added('the Researcher’s search', true)} /> : <CatalogueFindPlatforms onAdded={added('the Researcher’s platform search', true)} />}
      </section>
    </div>
  );
}
