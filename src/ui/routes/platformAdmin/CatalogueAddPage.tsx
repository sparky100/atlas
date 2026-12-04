import { CatalogueAddProducts } from '../../admin/CatalogueAddProducts';
import { PlatformAdminPageShell } from './PlatformAdminPageShell';

/** `/platform-admin/catalogue/add` — every way to put products into the library. */
export function CatalogueAddPage() {
  return (
    <PlatformAdminPageShell
      title="Add products"
      intro="Type one, load your own research, or let the Researcher search. Everything added is a draft: link it, review it, then publish it from the Product catalogue."
      testId="catalogue-add-page"
    >
      <CatalogueAddProducts />
    </PlatformAdminPageShell>
  );
}
