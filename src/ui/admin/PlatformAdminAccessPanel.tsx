import { useState } from 'react';
import {
  ACCESS_MESSAGE_MAX,
  ACCESS_REASON_MAX,
  accessEventSentence,
  accessStateOf,
  isValidAccessReason,
  type AccessAction,
  type AccessImpact,
  type BlockedOrganisation,
  type PlatformAccessEvent,
} from '../../contracts/accessRevocation';
import type { PlatformAdminPerson } from '../../contracts/platformAdmin';
import { getAccessImpact, runAccessAction } from '../../db/platformAccess';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { supabase } from '../supabaseClient';
import styles from './PlatformAdminAccessPanel.module.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const formatDate = (value: string): string => dateFormat.format(new Date(value));

type Step =
  | { step: 'view' }
  | { step: 'choose' }
  | { step: 'confirm'; impact: AccessImpact }
  | { step: 'restore'; kind: 'organisation' | 'platform'; orgId: string | null; label: string }
  | { step: 'working' }
  | { step: 'done'; text: string }
  | { step: 'blocked'; blocked: BlockedOrganisation[] };

interface Props {
  person: PlatformAdminPerson;
  /** Every access event; null when the record could not be read. */
  events: PlatformAccessEvent[] | null;
  onClose: () => void;
  /** Called after any change so the lists re-read what the database now says. */
  onChanged: () => void;
}

/**
 * One person's access, for a platform admin: who they are, what stands, and the two ways to revoke
 * (leave one organisation, or stop sign-in) with a required reason, a confirmation that shows what
 * stays, and Restore. Nothing is applied until the second confirmation; the reason is kept while
 * the panel is open, including after a failure. The database and the edge function enforce every
 * rule; this panel only asks and reports what came back.
 */
export function PlatformAdminAccessPanel({ person, events, onClose, onChanged }: Props) {
  const [step, setStep] = useState<Step>({ step: 'view' });
  const [scope, setScope] = useState<'organisation' | 'platform'>(person.memberships.length > 0 ? 'organisation' : 'platform');
  const [orgId, setOrgId] = useState<string>(person.memberships[0]?.orgId ?? '');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mine = (events ?? []).filter((e) => e.userId === person.userId);
  const state = accessStateOf(mine);
  const stopped = state.signInStopped !== null;
  const who = person.email ?? 'this person';
  const validReason = isValidAccessReason(reason);
  const memberOrg = person.memberships.find((m) => m.orgId === orgId);

  function reset(): void {
    setReason('');
    setMessage('');
    setError(null);
    setStep({ step: 'view' });
  }

  async function review(): Promise<void> {
    setError(null);
    setStep({ step: 'working' });
    const result = await getAccessImpact(supabase, person.userId, scope === 'organisation' ? orgId : null);
    if (result.status === 'error') {
      setError(result.message);
      setStep({ step: 'choose' });
      return;
    }
    setStep({ step: 'confirm', impact: result.impact });
  }

  async function send(request: AccessAction, success: string): Promise<void> {
    setError(null);
    setStep({ step: 'working' });
    const result = await runAccessAction(supabase, request);
    if (result.status === 'ok') {
      onChanged();
      const mail = result.emailed === true ? `${who} was emailed.` : `${who} could not be emailed, so tell them yourself.`;
      setReason('');
      setMessage('');
      setStep({ step: 'done', text: `${success} ${mail}` });
      return;
    }
    if (result.status === 'blocked') {
      setStep({ step: 'blocked', blocked: result.blocked });
      return;
    }
    if (result.status === 'noop') {
      onChanged();
      setStep({ step: 'done', text: result.message });
      return;
    }
    setError(`${result.message} Nothing was changed.`);
    setStep(request.action === 'restore_org' || request.action === 'restore_sign_in' ? { step: 'view' } : { step: 'choose' });
  }

  const optionalMessage = message.trim().length > 0 ? { message: message.trim() } : {};

  return (
    <Panel data-testid="access-panel">
      <div className={styles.panel}>
        <div className={styles.head}>
          <div>
            <Text as="h3" size="lg">
              Access for {who}
            </Text>
            <Text as="p" tone="muted" size="sm">
              Signed up {formatDate(person.signedUpAt)}. Nothing they wrote is ever removed: their changes, comments and approvals keep their name and date.
            </Text>
          </div>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>

        {events === null && (
          <div className={styles.notice} role="status">
            <Text as="p" size="sm">
              The access record could not be read, so what is shown below may be out of date. Revoking is still safe: the database checks every rule.
            </Text>
          </div>
        )}

        {error !== null && (
          <div className={styles.notice} role="alert">
            <Text as="p">{error}</Text>
          </div>
        )}

        {step.step === 'view' && (
          <>
            <ul className={styles.list} aria-label="Where they have access">
              {stopped && state.signInStopped && (
                <li className={styles.row}>
                  <span>
                    <Chip tone="danger">Sign-in stopped {formatDate(state.signInStopped.createdAt)}</Chip>{' '}
                    <Text as="span" size="sm" tone="muted">
                      by {state.signInStopped.actorName ?? 'a platform admin'}: {state.signInStopped.reason}
                    </Text>
                  </span>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setStep({ step: 'restore', kind: 'platform', orgId: null, label: 'sign-in to Atlas' });
                    }}
                  >
                    Restore sign-in
                  </Button>
                </li>
              )}
              {person.memberships.map((m) => (
                <li key={m.orgId} className={styles.row}>
                  <Text as="span">
                    {m.orgName}: {m.role}, joined {formatDate(m.joinedAt)}
                  </Text>
                </li>
              ))}
              {[...state.removedFrom.values()].map((e) => (
                <li key={e.id} className={styles.row}>
                  <span>
                    <Chip tone="warn">Removed from {e.orgName ?? 'an organisation'} {formatDate(e.createdAt)}</Chip>{' '}
                    <Text as="span" size="sm" tone="muted">
                      was {e.previousRole ?? 'a member'}; by {e.actorName ?? 'a platform admin'}: {e.reason}
                    </Text>
                  </span>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setStep({ step: 'restore', kind: 'organisation', orgId: e.orgId, label: `access to ${e.orgName ?? 'the organisation'}` });
                    }}
                  >
                    Restore access
                  </Button>
                </li>
              ))}
              {person.memberships.length === 0 && state.removedFrom.size === 0 && !stopped && (
                <li>
                  <Text as="span" tone="muted">
                    Not a member of any organisation.
                  </Text>
                </li>
              )}
            </ul>
            {!stopped && (
              <div>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setStep({ step: 'choose' });
                  }}
                >
                  Revoke access…
                </Button>
              </div>
            )}
            {mine.length > 0 && (
              <details>
                <summary>
                  <Text as="span" size="sm">
                    History ({mine.length})
                  </Text>
                </summary>
                <ul className={styles.list}>
                  {mine.map((e) => (
                    <li key={e.id}>
                      <Text as="span" size="sm">
                        {formatDate(e.createdAt)}: {accessEventSentence(e)} Reason: {e.reason}
                      </Text>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}

        {step.step === 'choose' && (
          <>
            <Text as="p" size="sm" tone="muted">
              Step 1 of 2: choose how much to revoke.
            </Text>
            <div role="radiogroup" aria-label="How much to revoke" className={styles.list}>
              {person.memberships.length > 0 && (
                <label className={[styles.choice, scope === 'organisation' ? styles.choiceOn : ''].filter(Boolean).join(' ')}>
                  <span>
                    <input
                      type="radio"
                      name="scope"
                      checked={scope === 'organisation'}
                      onChange={() => {
                        setScope('organisation');
                      }}
                    />{' '}
                    <strong>Remove from one organisation</strong>
                  </span>
                  <Text as="span" size="sm" tone="muted">
                    They can still sign in and see their other organisations.
                  </Text>
                  <select
                    className={styles.input}
                    aria-label="Organisation"
                    value={orgId}
                    disabled={scope !== 'organisation'}
                    onChange={(e) => {
                      setOrgId(e.target.value);
                    }}
                  >
                    {person.memberships.map((m) => (
                      <option key={m.orgId} value={m.orgId}>
                        {m.orgName} ({m.role})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className={[styles.choice, scope === 'platform' ? styles.choiceOn : ''].filter(Boolean).join(' ')}>
                <span>
                  <input
                    type="radio"
                    name="scope"
                    checked={scope === 'platform'}
                    onChange={() => {
                      setScope('platform');
                    }}
                  />{' '}
                  <strong>Stop sign-in to Atlas altogether</strong>
                </span>
                <Text as="span" size="sm" tone="muted">
                  They are signed out everywhere and cannot sign in. Their memberships are kept, so this can be undone exactly.
                </Text>
              </label>
            </div>
            <label className={styles.field}>
              <Text as="span" size="sm">
                Reason (required, kept on the record)
              </Text>
              <textarea
                className={styles.input}
                rows={2}
                maxLength={ACCESS_REASON_MAX}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                }}
              />
            </label>
            <label className={styles.field}>
              <Text as="span" size="sm">
                Short note to {who} (optional; the reason is never sent to them)
              </Text>
              <input
                className={styles.input}
                maxLength={ACCESS_MESSAGE_MAX}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                }}
              />
            </label>
            <div className={styles.actions}>
              <Button onClick={reset}>Cancel</Button>
              <Button variant="primary" disabled={!validReason || (scope === 'organisation' && memberOrg === undefined)} onClick={() => void review()}>
                Review
              </Button>
            </div>
          </>
        )}

        {step.step === 'confirm' && (
          <ConfirmStep
            impact={step.impact}
            scope={scope}
            who={who}
            orgName={memberOrg?.orgName ?? 'the organisation'}
            onBack={() => {
              setStep({ step: 'choose' });
            }}
            onConfirm={() => {
              if (scope === 'organisation') {
                void send({ action: 'revoke_org', userId: person.userId, orgId, reason, ...optionalMessage }, `${who} was removed from ${memberOrg?.orgName ?? 'the organisation'}.`);
              } else {
                void send({ action: 'stop_sign_in', userId: person.userId, reason, ...optionalMessage }, `Sign-in is stopped for ${who}.`);
              }
            }}
          />
        )}

        {step.step === 'restore' && (
          <>
            <Text as="p">
              Restore {step.label} for {who}? {step.kind === 'organisation' ? 'They are added back with the same role and join date as before.' : 'They can sign in again.'} This is recorded too.
            </Text>
            <label className={styles.field}>
              <Text as="span" size="sm">
                Reason (required)
              </Text>
              <textarea
                className={styles.input}
                rows={2}
                maxLength={ACCESS_REASON_MAX}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                }}
              />
            </label>
            <div className={styles.actions}>
              <Button onClick={reset}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!validReason}
                onClick={() => {
                  if (step.kind === 'organisation' && step.orgId !== null) {
                    void send({ action: 'restore_org', userId: person.userId, orgId: step.orgId, reason }, `Access restored for ${who}.`);
                  } else {
                    void send({ action: 'restore_sign_in', userId: person.userId, reason }, `Sign-in restored for ${who}.`);
                  }
                }}
              >
                Restore
              </Button>
            </div>
          </>
        )}

        {step.step === 'working' && (
          <div role="status">
            <Text as="p">Working. Nothing is final until this says so.</Text>
          </div>
        )}

        {step.step === 'blocked' && (
          <>
            <div className={styles.notice} role="alert">
              <Text as="p">
                <strong>Cannot revoke yet.</strong> {who} is the only owner of {step.blocked.map((b) => b.orgName).join(', ')}. Revoking would leave
                {step.blocked.length === 1 ? ' it' : ' them'} with no one who can approve or manage. Ask another person there to be made owner first, then come back. Nothing was changed.
              </Text>
            </div>
            <div>
              <Button onClick={reset}>Close</Button>
            </div>
          </>
        )}

        {step.step === 'done' && (
          <>
            <div className={styles.notice} role="status">
              <Text as="p">{step.text}</Text>
            </div>
            <div>
              <Button onClick={reset}>Done</Button>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

function ConfirmStep({
  impact,
  scope,
  who,
  orgName,
  onBack,
  onConfirm,
}: {
  impact: AccessImpact;
  scope: 'organisation' | 'platform';
  who: string;
  orgName: string;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const blocked = scope === 'organisation' ? impact.blocked : impact.blockedPlatform;
  const refused = impact.isSelf ? 'You cannot revoke your own access.' : scope === 'platform' && impact.isPlatformAdmin ? 'A platform admin cannot be stopped here.' : null;

  if (refused !== null) {
    return (
      <>
        <div className={styles.notice} role="alert">
          <Text as="p">{refused} Nothing was changed.</Text>
        </div>
        <div>
          <Button onClick={onBack}>Back</Button>
        </div>
      </>
    );
  }
  if (blocked.length > 0) {
    return (
      <>
        <div className={styles.notice} role="alert">
          <Text as="p">
            <strong>Cannot revoke yet.</strong> {who} is the only owner of {blocked.map((b) => b.orgName).join(', ')}. Revoking would leave {blocked.length === 1 ? 'it' : 'them'} with no one who can approve or manage. Ask another person there to be made owner first, then come back.
          </Text>
        </div>
        <div>
          <Button onClick={onBack}>Back</Button>
        </div>
      </>
    );
  }
  const plural = (n: number, one: string, many: string): string => `${String(n)} ${n === 1 ? one : many}`;
  return (
    <>
      <Text as="p" size="sm" tone="muted">
        Step 2 of 2: confirm.
      </Text>
      <Text as="h4" size="md">
        {scope === 'organisation' ? `This will remove ${who} from ${orgName}` : `This will stop ${who} signing in to Atlas`}
      </Text>
      <ul className={styles.bullets}>
        {scope === 'platform' && <li>They are signed out of every device. A page already open may keep working for up to an hour.</li>}
        <li>
          {plural(impact.changes, 'change', 'changes')}, {plural(impact.comments, 'comment', 'comments')} and {plural(impact.approvals, 'approval', 'approvals')} stay, under their name.
        </li>
        <li>Nothing is left without an owner.</li>
        <li>They are told by email. This is recorded with your name, today's date and your reason, and you can restore access at any time.</li>
      </ul>
      <div className={styles.actions}>
        <Button onClick={onBack}>Back</Button>
        <Button variant="destructive" onClick={onConfirm}>
          {scope === 'organisation' ? 'Remove from organisation' : 'Stop sign-in'}
        </Button>
      </div>
    </>
  );
}
