import type { StartPage } from '../../contracts/userPreferences';

/** Plain-English names for the start pages, shared by the profile setting and the "Make this my start page" buttons. */
export const START_PAGE_LABELS: Record<StartPage, string> = {
  home: 'Capability map', // retired Home: a saved Home opens the capability map
  'capability-map': 'Capability map',
  landscape: 'Landscape',
  portfolio: 'Portfolio',
  projects: 'Projects',
};

/** The path under a model for each start page. */
/** The start pages a person can choose from (Home is retired). */
export const START_PAGE_CHOICES = ['capability-map', 'landscape', 'portfolio', 'projects'] as const satisfies readonly StartPage[];

export const START_PAGE_PATHS: Record<StartPage, string> = {
  home: '/capability-map',
  'capability-map': '/capability-map',
  landscape: '/landscape',
  portfolio: '/portfolio',
  projects: '/projects',
};
