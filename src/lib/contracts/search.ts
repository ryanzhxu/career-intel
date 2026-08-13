// Zod contracts for the search API area: api/search/run, api/search/saved
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import { z } from 'zod';
import { SEARCH_MODES, REFRESH_CADENCES } from '../types';

const criteriaSchema = z.object({
  keywords: z.array(z.string()).min(1),
  location: z.string().optional(),
  countryCode: z.string().optional(),
});

// POST /api/search/run — kick off a search run from a saved search or ad-hoc criteria.
export const SearchRequestSchema = z.object({
  savedSearchId: z.string().optional(),
  mode: z.enum(SEARCH_MODES),
  criteria: criteriaSchema,
});
export type SearchRequest = z.infer<typeof SearchRequestSchema>;

export const SearchResponseSchema = z.object({
  searchRunId: z.string(),
  status: z.string(),
  listingsRetrieved: z.number().int().nonnegative(),
  listingsNew: z.number().int().nonnegative(),
  saturationReached: z.boolean(),
});
export type SearchResponse = z.infer<typeof SearchResponseSchema>;

// POST /api/search/saved — create or update a saved search.
export const SavedSearchRequestSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  mode: z.enum(SEARCH_MODES),
  criteria: criteriaSchema,
  refreshCadence: z.enum(REFRESH_CADENCES),
  active: z.boolean().default(true),
});
export type SavedSearchRequest = z.infer<typeof SavedSearchRequestSchema>;

export const SavedSearchResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  mode: z.enum(SEARCH_MODES),
  criteria: criteriaSchema,
  refreshCadence: z.enum(REFRESH_CADENCES),
  active: z.boolean(),
});
export type SavedSearchResponse = z.infer<typeof SavedSearchResponseSchema>;
