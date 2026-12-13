import { useState } from 'react';
import type { UUID } from '../../../contracts/delta';
import type { MemberRole } from '../../../db/types';
import { useAnchorComments } from '../../comments/useAnchorComments';
import { Button } from '../Button/Button';
import { CommentsPanel } from '../CommentsPanel/CommentsPanel';
import styles from './ElementCommentsLauncher.module.css';

export interface ElementCommentsLauncherProps {
  orgId: UUID;
  modelId: UUID;
  userId: UUID | null;
  role: MemberRole | null;
  elementId: UUID;
  elementName: string;
  branchId: UUID | null;
}

/**
 * Comments on an element page: a "Comments (n)" button among the header buttons that opens the same comments panel the
 * canvases use, as a side sheet on desktop and a full-screen sheet on a phone. n is the open threads. Comments sit
 * beside the page, not at the foot of a long column. Same comments, same permissions (CommentsSection is unchanged).
 */
export function ElementCommentsLauncher({ orgId, modelId, userId, role, elementId, elementName, branchId }: ElementCommentsLauncherProps) {
  const [open, setOpen] = useState(false);
  const { state, reload } = useAnchorComments(modelId, 'element', elementId);
  const openCount = state.status === 'ready' ? state.data.threads.filter((t) => t.root.status === 'open').length : null;

  return (
    <>
      <Button
        variant="secondary"
        aria-expanded={open}
        onClick={() => {
          if (open) reload();
          setOpen(!open);
        }}
      >
        Comments{openCount !== null && openCount > 0 ? ` (${String(openCount)})` : ''}
      </Button>
      {open && (
        <div className={styles.sheet}>
          <CommentsPanel
            orgId={orgId}
            modelId={modelId}
            userId={userId}
            role={role}
            anchorType="element"
            anchorId={elementId}
            subjectName={elementName}
            unresolvedCount={openCount ?? 0}
            branchId={branchId}
            onClose={() => {
              reload();
              setOpen(false);
            }}
          />
        </div>
      )}
    </>
  );
}
