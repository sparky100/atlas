import { useEffect, useState } from 'react';
import { agentUseThisMonth, type AgentUse } from '../../db/llmProxyRequests';
import { getOrganisationById } from '../../db/organisations';
import { removeOrgAiKey, saveOrgAiKey } from '../../db/orgAiKey';
import type { OrganisationRow } from '../../db/types';
import { supabase } from '../supabaseClient';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';
import { reportError } from '../errors/errorBannerStore';
import styles from './OrganisationSettingsView.module.css';

export interface AgentsPanelProps {
  organisation: OrganisationRow;
  canManage: boolean;
  /** Switch agents on or off (the organisation's own update, owner-only through RLS). */
  onToggleAgents: (enabled: boolean) => void;
  /** D4: switch the guarded public-web Researcher on or off (owner-only). */
  onToggleWebResearch: (enabled: boolean) => void;
  saving: boolean;
  onChanged: (organisation: OrganisationRow) => void;
}

/** Phase D: the organisation's own AI key for agents, and the switch. */
export function AgentsPanel({ organisation, canManage, onToggleAgents, onToggleWebResearch, saving, onChanged }: AgentsPanelProps) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [use, setUse] = useState<AgentUse | null>(null);

  // What agents have used on this organisation's own key this month. A read of the call log (counts only, never content); if it cannot be read the line is simply absent.
  useEffect(() => {
    let live = true;
    agentUseThisMonth(supabase, organisation.id).then(
      (u) => {
        if (live) setUse(u);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [organisation.id]);

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setKey('');
      const fresh = await getOrganisationById(supabase, organisation.id);
      if (fresh) onChanged(fresh);
    } catch (e) {
      // The service's own plain sentence, never the key.
      setMessage(e instanceof Error ? e.message : failure);
      reportError(failure, e);
    } finally {
      setBusy(false);
    }
  }

  const keySet = organisation.ai_agent_key_set;
  // Switching agents on also switches Ask Atlas on (Simon, 2026-12-03), so the free trial starts after one click; the Designer then runs on the trial until an owner adds the organisation's own key.
  const ready = organisation.ai_assistant_enabled;
  return (
    <>
      <Text as="p" tone="muted" size="sm">
        Agents draft on your organisation's own AI key, because they use a lot of AI time. The first is the Designer, which owners, architects and contributors can run from a decision started from a finding. Until you add a key, each organisation has one free trial on Atlas's key, shared by the Designer and second opinions, so people can see what they do; after that they need your key. Ask Atlas, document import and help keep using Atlas's own key and are not affected. The key is stored securely, is never shown again, and can be replaced or removed here. Removing it turns agents off.
      </Text>
      <Text as="p" size="sm">
        AI key: <Chip tone="neutral">{keySet ? 'Set' : 'Not set'}</Chip>
      </Text>
      {use !== null && (
        <Text as="p" size="sm" tone="muted">
          This month on your key: {use.runs.toLocaleString('en-GB')} AI {use.runs === 1 ? 'call' : 'calls'}, {use.inputTokens.toLocaleString('en-GB')} tokens in and {use.outputTokens.toLocaleString('en-GB')} out. One Designer draft makes several calls.
        </Text>
      )}
      {canManage && (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => saveOrgAiKey(supabase, organisation.id, key), 'Could not save the AI key.');
          }}
        >
          <label htmlFor="org-ai-key">
            <Text as="span" size="sm">
              {keySet ? 'Replace the AI key' : 'AI key'}
            </Text>
          </label>
          <input id="org-ai-key" className={styles.input} type="password" autoComplete="off" value={key} disabled={busy} onChange={(e) => { setKey(e.target.value); }} />
          <div>
            <Button type="submit" disabled={busy || key.trim() === ''}>
              Save key
            </Button>{' '}
            {keySet && (
              <Button type="button" disabled={busy} onClick={() => { void run(() => removeOrgAiKey(supabase, organisation.id), 'Could not remove the AI key.'); }}>
                Remove key
              </Button>
            )}
          </div>
        </form>
      )}
      <label className={styles.checkRow}>
        <input type="checkbox" checked={organisation.ai_agents_enabled} disabled={!canManage || saving || busy} onChange={(e) => { onToggleAgents(e.target.checked); }} />
        <Text as="span" size="sm">
          Allow agents for this organisation
        </Text>
      </label>
      {!organisation.ai_agents_enabled && (
        <Text as="p" tone="muted" size="sm">
          Switching this on also switches on Ask Atlas, because agents need it. Your organisation's model data can then be sent to the hosted AI model, which is what the free trial uses too. Cost is never sent unless an owner shares it.
        </Text>
      )}
      <Text as="p" tone="muted" size="sm">
        Web research is a separate switch. When it is on, an owner, architect or contributor can use the Researcher on a proposed decision to search the public web with the exact text they approve. The search is recorded, and a page is saved only after the person says what it supports and confirms they checked it. It uses the organisation&apos;s own AI key and is off by default.
      </Text>
      <label className={styles.checkRow}>
        <input
          type="checkbox"
          checked={organisation.ai_web_search_enabled}
          disabled={!canManage || saving || busy || !ready || !organisation.ai_agents_enabled || !keySet}
          onChange={(e) => { onToggleWebResearch(e.target.checked); }}
        />
        <Text as="span" size="sm">
          Allow web research for this organisation
        </Text>
      </label>
      {!organisation.ai_agents_enabled || !keySet ? (
        <Text as="p" tone="muted" size="sm">
          Needs agents on and the organisation&apos;s own AI key.
        </Text>
      ) : null}
      {!keySet && (
        <Text as="p" tone="muted" size="sm">
          An AI key is not needed to start, but without one only the free trial is available.
        </Text>
      )}
      {!canManage && (
        <Text as="p" tone="muted" size="sm">
          Only an owner can change this.
        </Text>
      )}
      {message !== null && <Text as="p">{message}</Text>}
    </>
  );
}
