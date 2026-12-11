import type { ReactNode } from 'react';
import type { UUID } from '../../contracts/delta';
import { Text } from '../components/Text/Text';
import { OutcomeField } from '../decisions/OutcomeField';
import { ProjectManagerField } from './ProjectManagerField';
import type { ProjectManagerValue } from './projectManagerValue';
import styles from './ProjectFields.module.css';

export interface ProjectFieldValues {
  purpose: string;
  outcome: string;
  title: string;
  ownerId: string;
  manager: ProjectManagerValue;
  startDate: string;
  targetDate: string;
}

export interface ProjectFieldsProps {
  values: ProjectFieldValues;
  onChange: (patch: Partial<ProjectFieldValues>) => void;
  members: { id: UUID; label: string }[];
  /** Makes the ids unique when two sets of fields are on one page. */
  idPrefix: string;
  /** Shown under the outcome, above the title (the start form's one-line "this reads as a decision" hint). */
  afterOutcome?: ReactNode;
  needPlaceholder?: string;
  /** The start form offers "Choose an architect…" first, as it always has; the edit form only lists people. */
  chooseArchitect?: boolean;
}

export const NEED_LABEL = 'What is the problem or need?';

/**
 * The one set of project fields, used by "Start a project" and by "Edit project" so the two cannot drift: the need,
 * the outcome, the title (same labels and order as the decision form), then who and when. Every field has a visible name.
 */
export function ProjectFields({ values, onChange, members, idPrefix, afterOutcome, needPlaceholder, chooseArchitect = false }: ProjectFieldsProps) {
  return (
    <div className={styles.fields}>
      <label className={styles.field}>
        <Text as="span" size="sm">{NEED_LABEL}</Text>
        <textarea
          className={styles.textarea}
          rows={4}
          placeholder={needPlaceholder}
          value={values.purpose}
          onChange={(e) => {
            onChange({ purpose: e.target.value });
          }}
        />
      </label>
      <OutcomeField
        className={styles.textarea}
        value={values.outcome}
        onChange={(outcome) => {
          onChange({ outcome });
        }}
      />
      {afterOutcome}
      <label className={styles.field}>
        <Text as="span" size="sm">Title</Text>
        <input
          className={styles.input}
          type="text"
          aria-label="Project title"
          placeholder="Name the work, e.g. Same-day connection quotes"
          value={values.title}
          onChange={(e) => {
            onChange({ title: e.target.value });
          }}
        />
      </label>
      <div className={styles.grid}>
        <div className={styles.field}>
          <label htmlFor={`${idPrefix}-owner`}>
            <Text as="span" size="sm">Architect</Text>
          </label>
          <select
            id={`${idPrefix}-owner`}
            className={styles.select}
            value={values.ownerId}
            onChange={(e) => {
              onChange({ ownerId: e.target.value });
            }}
          >
            {(chooseArchitect || values.ownerId === '') && <option value="">Choose an architect…</option>}
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <Text as="span" size="sm">Project manager</Text>
          <ProjectManagerField
            value={values.manager}
            members={members}
            onChange={(manager) => {
              onChange({ manager });
            }}
            selectClassName={styles.select}
            inputClassName={styles.input}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={`${idPrefix}-start`}>
            <Text as="span" size="sm">Start date (optional)</Text>
          </label>
          <input
            id={`${idPrefix}-start`}
            className={styles.input}
            type="date"
            value={values.startDate}
            onChange={(e) => {
              onChange({ startDate: e.target.value });
            }}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={`${idPrefix}-target`}>
            <Text as="span" size="sm">Target date (optional)</Text>
          </label>
          <input
            id={`${idPrefix}-target`}
            className={styles.input}
            type="date"
            value={values.targetDate}
            onChange={(e) => {
              onChange({ targetDate: e.target.value });
            }}
          />
        </div>
      </div>
    </div>
  );
}
