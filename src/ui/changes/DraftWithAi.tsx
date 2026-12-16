import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { MAX_CHANGE_BRIEF_CHARS } from '../../contracts/capture';
import type { UUID } from '../../contracts/delta';
import { isCreatingJob, useCaptureJobs } from '../capture/useCaptureJob';
import { Button } from '../components/Button/Button';
import { Text } from '../components/Text/Text';
import { BriefSlotPicker } from './BriefSlotPicker';
import {
  CHANGE_BRIEF_TEMPLATES,
  missingBriefSlots,
  renderBrief,
  renderBriefText,
  type BriefSlotValues,
  type ChangeBriefTemplate,
} from './changeBriefTemplates';
import styles from './ChangesView.module.css';
import draftStyles from './DraftWithAi.module.css';

interface DraftWithAiProps {
  modelId: UUID;
  orgId: UUID;
  userId: UUID;
  basePath: string;
  elementName?: string;
  /**
   * Main's head commit. When given, the starting-point pills are offered and
   * their blanks are picked from the model. Without it (a system's own page,
   * where the system is already fixed) there is just the single button.
   */
  commitId?: UUID | null;
  /** Lets the page hide its own manual form while this one is open. */
  onOpenChange?: (open: boolean) => void;
  /** Opens the form straight away, for a page that offers the start from its own menu instead of this button. */
  startOpen?: boolean;
  /** Sits inside the start-change form (under its fields): its open form is a div, never a nested form. */
  embedded?: boolean;
  /**
   * A decision option's change: the form opens from one button with the title and brief already written from the option,
   * and the review that follows adds the edits to this same change (`intoBranchId`) instead of making a new one.
   */
  prefill?: {
    title: string;
    /** Writes the brief for the name the person gave (the product, or the new system). */
    build: (name: string) => { brief: string; truncated: boolean; hint: string | null };
    /** The question for that name, or null when the option needs none. While it is empty and the brief is untouched, Generate draft waits. */
    nameLabel: string | null;
    initialName: string;
    intoBranchId: UUID;
    heading: string;
  };
}

export function DraftWithAi({ modelId, orgId, userId, basePath, elementName, commitId = null, onOpenChange, startOpen = false, embedded = false, prefill }: DraftWithAiProps) {
  const navigate = useNavigate();
  const { createJob, status, error } = useCaptureJobs(modelId, orgId, userId, false);
  const [open, setOpenState] = useState(startOpen);
  const [template, setTemplate] = useState<ChangeBriefTemplate | null>(null);
  const [values, setValues] = useState<BriefSlotValues>({});
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [titleEdited, setTitleEdited] = useState(false);
  const [briefEdited, setBriefEdited] = useState(false);
  const [name, setName] = useState('');
  const submitting = useRef(false);
  const busy = isCreatingJob(status);
  const context = elementName ? `System in scope: ${elementName}\n\n` : '';
  const limit = Math.max(0, MAX_CHANGE_BRIEF_CHARS - context.length);
  const validTitle = title.trim() !== '';
  const optionBrief = prefill?.build(name) ?? null;
  const missing = template && !briefEdited ? missingBriefSlots(template, values) : prefill?.nameLabel && !briefEdited && name.trim() === '' ? [prefill.nameLabel] : [];

  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };

  const start = (chosen: ChangeBriefTemplate | null) => {
    setTemplate(chosen);
    setValues({});
    setTitleEdited(false);
    setBriefEdited(false);
    setTitle(chosen ? renderBriefText(chosen.title, chosen.slots, {}) : '');
    setBrief(chosen ? renderBrief(chosen, {}) : '');
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setTemplate(null);
    setValues({});
    setTitle('');
    setBrief('');
  };

  const generate = () => {
    if (submitting.current || !validTitle || brief.trim() === '' || brief.length > limit || missing.length > 0) return;
    submitting.current = true;
    void createJob({
      inputKind: 'change_brief',
      inputName: title.trim(),
      bytes: new TextEncoder().encode(context + brief.trim()),
      documentDate: null,
      reimportOfJobId: null,
    }).then((job) => {
      submitting.current = false;
      if (job) void navigate(`${basePath}/review/capture/${job.id}${prefill ? `?into=${prefill.intoBranchId}` : ''}`);
    });
  };

  const setSlot = (key: string, name: string) => {
    if (!template) return;
    const next: BriefSlotValues = { ...values, [key]: { name } };
    setValues(next);
    if (!titleEdited) setTitle(renderBriefText(template.title, template.slots, next));
    if (!briefEdited) setBrief(renderBrief(template, next));
  };

  if (!open) {
    if (prefill) {
      return (
        <Button
          variant="secondary"
          onClick={() => {
            setTemplate(null);
            setValues({});
            setTitleEdited(false);
            setBriefEdited(false);
            setTitle(prefill.title);
            setName(prefill.initialName);
            setBrief(prefill.build(prefill.initialName).brief);
            setOpen(true);
          }}
        >
          Draft the edits with AI
        </Button>
      );
    }
    if (commitId === null) return <Button onClick={() => { start(null); }}>Draft with AI</Button>;
    return (
      <section className={draftStyles.block} aria-label="Draft with AI">
        <Text as="p" size="sm">
          Draft with AI: start from a common change and Atlas suggests the edits for you to review. Or fill in the form above yourself.
        </Text>
        <div className={draftStyles.pills} role="group" aria-label="Common changes">
          {CHANGE_BRIEF_TEMPLATES.map((t) => (
            <button key={t.id} type="button" className={draftStyles.pill} onClick={() => { start(t); }}>
              {t.pill}
            </button>
          ))}
          <button type="button" className={draftStyles.pill} onClick={() => { start(null); }}>
            Describe your own
          </button>
        </div>
      </section>
    );
  }

  const body = (
    <>
      {(prefill?.heading ?? elementName) && (
        <Text as="p" size="sm">
          <strong>Changing:</strong> {prefill?.heading ?? elementName}
        </Text>
      )}
      <Text as="p" size="sm" tone="muted">{prefill ? 'These lines tell the AI what to change, in your model\'s own names. Change them if they are not right. Atlas drafts the edits for you to review before anything is saved.' : 'Describe a future change. Atlas drafts the edits for you to review before anything is saved.'}</Text>
      {template && commitId !== null && (
        <>
          <Text as="p" size="sm">
            <strong>{template.pill}</strong>
          </Text>
          {template.slots.map((slot) => (
            <BriefSlotPicker
              key={slot.key}
              slot={slot}
              value={values[slot.key]?.name ?? ''}
              onChange={(name) => { setSlot(slot.key, name); }}
              commitId={commitId}
              modelId={modelId}
              disabled={busy}
            />
          ))}
          {template.note && (
            <Text as="p" tone="muted" size="sm">
              {template.note}
            </Text>
          )}
        </>
      )}
      {prefill?.nameLabel && (
        <label>
          {prefill.nameLabel}
          <input
            className={styles.input}
            value={name}
            maxLength={100}
            disabled={busy}
            onChange={(event) => {
              setName(event.target.value);
              if (!briefEdited) setBrief(prefill.build(event.target.value).brief);
            }}
          />
        </label>
      )}
      <label>
        Change title
        <input
          className={styles.input}
          value={title}
          maxLength={100}
          required
          disabled={busy}
          onChange={(event) => {
            setTitleEdited(true);
            setTitle(event.target.value);
          }}
        />
      </label>
      <label>
        Change brief
        <textarea
          className={styles.textarea}
          value={brief}
          maxLength={limit}
          rows={5}
          required
          disabled={busy}
          onChange={(event) => {
            setBriefEdited(true);
            setBrief(event.target.value);
          }}
        />
      </label>
      {optionBrief?.hint != null && !briefEdited && (
        <Text as="p" tone="muted" size="sm">
          {optionBrief.hint}
        </Text>
      )}
      {optionBrief?.truncated === true && brief === optionBrief.brief && (
        <Text as="p" tone="muted" size="sm">
          The option text was longer than the brief allows, so the end was cut. Check it before you generate.
        </Text>
      )}
      {missing.length > 0 && (
        <Text as="p" tone="muted" size="sm">
          Still to fill in: {missing.join(', ')}.
        </Text>
      )}
    </>
  );

  if (embedded) {
    return (
      <div className={[draftStyles.form, draftStyles.embedded].join(' ')}>
        {body}
        <div className={styles.formRow}>
          <Button type="button" variant="primary" disabled={busy || !validTitle || brief.trim() === '' || missing.length > 0} onClick={generate}>
            {busy ? 'Starting draft…' : 'Generate draft'}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <form
      className={draftStyles.form}
      onSubmit={(event) => {
        event.preventDefault();
        generate();
      }}
    >
      {body}
      <div className={styles.formRow}>
        <Button type="submit" variant="primary" disabled={busy || !validTitle || brief.trim() === '' || missing.length > 0}>
          {busy ? 'Starting draft…' : 'Generate draft'}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
