import { useState } from 'react';
import { useSearchParams } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { MemberRole, OrganisationRow } from '../../db/types';
import { useEditingBranch } from '../branches/useEditingBranch';
import { useMainBranch } from '../branches/useMainBranch';
import { useSelectedRef } from '../branches/useSelectedRef';
import { Button } from '../components/Button/Button';
import { Panel } from '../components/Panel/Panel';
import { HomeSearch } from '../home/HomeSearch';
import { canCreateChangeBranch } from '../orgs/useMembership';
import styles from './AddApplicationPanel.module.css';

/**
 * The **+ Add application** button on the Portfolio page, which opens a find-then-add box (the list's own Find only narrows the list): find what already exists first, then add (search before you create, I1). It is the box Home used to carry, moved here because applications live on this page (proposals/home-three-lenses, step 4a). The create target follows the selected ref, as it did on Home. `?add=system` and `?add=module&platform=<id>&platformName=<name>` (an option's starters) open it ready to add. Only people who can propose or change see it.
 */
export function AddApplicationPanel({ modelId, organisation, userId, role, orgSlug, modelSlug }: { modelId: UUID; organisation: OrganisationRow | null; userId: UUID | null; role: MemberRole | null; orgSlug: string; modelSlug: string }) {
  const [searchParams] = useSearchParams();
  const [addApplicationRequest] = useState(() => (['system', 'module'].includes(searchParams.get('add') ?? '') ? 1 : 0));
  const platformParam = searchParams.get('platform');
  const startAsModuleOf =
    searchParams.get('add') === 'module' && platformParam !== null && /^[0-9a-f-]{36}$/i.test(platformParam)
      ? { id: platformParam, name: (searchParams.get('platformName') ?? '').trim().slice(0, 200) }
      : null;
  const [open, setOpen] = useState(addApplicationRequest === 1);
  const { ref } = useSelectedRef();
  const { branch: mainBranch } = useMainBranch(modelId);
  const { branch: editingBranch } = useEditingBranch(modelId, ref);
  const searchCommitId = mainBranch?.head_commit_id ?? null;
  if (!canCreateChangeBranch(role) || !searchCommitId) return null;
  return (
    <>
      <Button variant="primary" aria-expanded={open} onClick={() => { setOpen((o) => !o); }}>
        + Add application
      </Button>
      {open && (
        <div className={styles.fullRow}>
          <Panel>
            <HomeSearch
              modelId={modelId}
              orgId={organisation?.id ?? ''}
              userId={userId}
              role={role}
              searchCommitId={searchCommitId}
              activeRef={ref}
              editingBranch={editingBranch}
              orgSlug={orgSlug}
              modelSlug={modelSlug}
              addApplicationRequest={addApplicationRequest}
              startAsModuleOf={startAsModuleOf}
            />
          </Panel>
        </div>
      )}
    </>
  );
}
