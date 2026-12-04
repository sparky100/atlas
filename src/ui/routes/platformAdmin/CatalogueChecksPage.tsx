import { CatalogueChecks } from '../../admin/CatalogueChecks';
import { PlatformAdminPageShell } from './PlatformAdminPageShell';

/** `/platform-admin/catalogue/checks` — keep the library up to date. */
export function CatalogueChecksPage() {
  return (
    <PlatformAdminPageShell
      title="Checks"
      intro="Keep the Product library up to date: what the checks could not confirm, running them, the monthly check and coverage. A check never unpublishes anything; a person decides."
      testId="catalogue-checks-page"
    >
      <CatalogueChecks />
    </PlatformAdminPageShell>
  );
}
