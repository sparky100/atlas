import { Navigate, useLocation, useParams } from 'react-router';
import { resolveStartPage } from '../../contracts/userPreferences';
import { useAuth } from '../auth/useAuth';
import { Loading } from '../components/Loading/Loading';
import { useModels } from '../models/useModels';
import { useOrganisationBySlug } from '../orgs/useOrganisationBySlug';
import { START_PAGE_PATHS } from '../profile/startPageLabels';
import { useStartPage } from '../profile/useStartPage';

/**
 * `/o/:org/m/:model` (the model's own address, formerly Home) and `/o/:org/m/:model/start` — where the model list sends you when you open a model: straight to your own start page (a saved choice, else the capability map
 */
export function StartRedirect() {
  const { search } = useLocation();
  const { orgSlug, modelSlug } = useParams<{ orgSlug: string; modelSlug: string }>();
  const { userId } = useAuth();
  const { organisation, loading: orgLoading } = useOrganisationBySlug(orgSlug ?? '');
  const { models, loading: modelsLoading } = useModels(organisation?.id ?? null);
  const { saved, loading: startLoading } = useStartPage(userId);
  const model = models.find((m) => m.slug === modelSlug);

  if (orgLoading || modelsLoading || startLoading || !model) return <Loading />;
  // An old "add an application" link (`?add=system|module…`) lands where applications are added, Portfolio, and keeps its query.
  const addsAnApplication = new URLSearchParams(search).has('add');
  const page = addsAnApplication ? 'portfolio' : resolveStartPage(saved);
  return <Navigate to={`/o/${orgSlug ?? ''}/m/${model.slug}${START_PAGE_PATHS[page]}${search}`} replace />;
}
