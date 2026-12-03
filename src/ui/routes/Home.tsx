import { useEffect, useState } from 'react';
import type { SubmitEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { useOwnProfile } from '../auth/useOwnProfile';
import { AppHeader } from '../components/AppHeader/AppHeader';
import { Button } from '../components/Button/Button';
import { WHAT_ATLAS_IS } from '../whatAtlasIs';
import { DisplayNamePrompt } from '../components/DisplayNamePrompt/DisplayNamePrompt';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { ConnectClaudeDesktop } from '../mcp/ConnectClaudeDesktop';
import { OrganisationSlugTakenError } from '../../db/organisations';
import { organisationSlugCandidates } from '../../db/organisationSlug';
import { reportError } from '../errors/errorBannerStore';
import { suggestedOrganisationName } from '../orgs/suggestedOrganisationName';
import { useOrganisations } from '../orgs/useOrganisations';
import styles from './Home.module.css';

/**
 * The signed-in landing page: every organisation the user belongs to, plus
 * creating a new one. Which organisation/model to open next is the user's
 * own click, except right after creating one, which opens it.
 *
 * Prompt 7h bug fix: "first sign-in prompts for a display name." A
 * brand-new user has no `atlas.profiles` row at all until their first
 * organisation membership (Sprint M1a's `atlas.ensure_profile`), and
 * creating that first organisation happens right here, without leaving
 * this page (the new org appears in the list above, no navigation) — so
 * this is where a real "first sign-in" identity moment happens, and where
 * `DisplayNamePrompt` replaces the page (same full-page-panel shape as
 * `SignIn.tsx`) the moment the profile it creates still has no name.
 * Everywhere else in the app reaches a page only once the user already
 * has a profile with a name, so gating there too would be redundant.
 */
export function Home() {
  const { userId, email, microsoftJoin } = useAuth();
  const { profile, loading: profileLoading, refresh: refreshProfile } = useOwnProfile(userId);
  const { organisations, loading, error, createOrganisation } = useOrganisations();
  const [creating, setCreating] = useState(false);
  // First sign-in: the name is offered pre-filled and stays editable. `null` = not edited yet, so the offer follows the profile once it loads.
  const [typedName, setTypedName] = useState<string | null>(null);
  // Only the very first organisation is pre-filled; "New organisation" later starts blank.
  const name = typedName ?? (organisations.length === 0 ? suggestedOrganisationName(profile?.display_name, email) : '');
  const setName = setTypedName;
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const navigate = useNavigate();
  // A just-created organisation opens by itself, so a new person never has to
  // find and click it. Held until the profile has a name: the display-name
  // prompt above must still get its moment first.
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const nameKnown = !profileLoading && profile !== null && profile.display_name !== null;
  useEffect(() => {
    if (openSlug !== null && nameKnown) void navigate(`/o/${openSlug}`);
  }, [openSlug, nameKnown, navigate]);

  if (!profileLoading && profile?.display_name === null && userId) {
    return <DisplayNamePrompt userId={userId} onDone={refreshProfile} />;
  }

  // Slugs are unique across the service, so "Simon" or "Acme" may already be taken: try the next candidate rather than fail.
  async function createWithFreeSlug(orgName: string) {
    if (!userId) throw new Error('not signed in');
    for (const slug of organisationSlugCandidates(orgName, userId)) {
      try {
        return await createOrganisation(orgName, slug, userId);
      } catch (e) {
        if (!(e instanceof OrganisationSlugTakenError)) throw e;
      }
    }
    throw new Error('every slug candidate was taken');
  }

  async function handleCreate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    setSubmitting(true);
    setCreateError(null);
    try {
      const created = await createWithFreeSlug(name.trim());
      setTypedName(null);
      setCreating(false);
      // The org's own creation trigger (`atlas.on_organisation_created`)
      // adds this user as its owner, which — for a first organisation —
      // is also the first time `atlas.ensure_profile` fires: re-fetch so
      // the display-name gate above picks up the freshly created profile
      // instead of the still-`null` one this page loaded with.
      refreshProfile();
      setOpenSlug(created.slug);
    } catch (e) {
      reportError("Couldn't create your organisation.", e);
      setCreateError("We couldn't create your organisation just now. Nothing was lost — please try again, and if it keeps happening let us know.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <AppHeader />
      <main className={styles.main}>
        <Text as="h1" size="2xl">
          Your organisations
        </Text>
        {loading && (
          <Text tone="muted" as="p">
            Loading…
          </Text>
        )}
        {error !== null && (
          <Text tone="default" as="p">
            {error}
          </Text>
        )}
        {!loading && organisations.length === 0 && (
          <Panel>
            <Text as="h2" size="lg">
              Create your organisation
            </Text>
            <Text as="p">{WHAT_ATLAS_IS}</Text>
            {microsoftJoin === 'unknown_tenant' && (
              <Text as="p">
                Your company hasn't set up Atlas yet. Ask your Atlas owner to add your Microsoft tenant ID in Organisation settings, then sign in again. Or start your own below.
              </Text>
            )}
            <form onSubmit={(e) => void handleCreate(e)} className={styles.createForm}>
              <label htmlFor="first-organisation-name">
                <Text as="span" size="sm">
                  Organisation name
                </Text>
              </label>
              <input
                id="first-organisation-name"
                placeholder="Organisation name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                className={styles.input}
              />
              <Text as="p" tone="muted" size="sm">
                Use your team or company name if you will invite people. You can rename it later in settings, and invite people when you are ready.
              </Text>
              <Button type="submit" variant="primary" disabled={submitting || name.trim().length === 0}>
                {submitting ? 'Creating…' : 'Create organisation'}
              </Button>
              {createError !== null && <Text tone="default">{createError}</Text>}
            </form>
          </Panel>
        )}
        {organisations.length > 0 && (
          <ul className={styles.list}>
            {organisations.map((org) => (
              <li key={org.id} className={styles.listItem}>
                <Link to={`/o/${org.slug}`}>
                  <Text size="lg">{org.name}</Text>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {organisations.length > 0 && (
          <div className={styles.createSection}>
            {creating ? (
              <form onSubmit={(e) => void handleCreate(e)} className={styles.createForm}>
                <input
                  placeholder="Organisation name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                  }}
                  className={styles.input}
                />
                <Button type="submit" variant="primary" disabled={submitting || name.trim().length === 0}>
                  Create
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setCreating(false);
                  }}
                >
                  Cancel
                </Button>
                {createError !== null && <Text tone="default">{createError}</Text>}
              </form>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setCreating(true);
                }}
              >
                New organisation
              </Button>
            )}
          </div>
        )}
        {organisations.length > 0 && <ConnectClaudeDesktop />}
      </main>
    </div>
  );
}
