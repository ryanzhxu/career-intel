// Connector contract shared by every job source integration.
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import type { AuthBasis } from '../types';

export interface FetchMeta {
  queriesIssued: number;
  itemsReturned: number;
  rateLimited: boolean;
  truncated: boolean;
  fetchedAt: string;
  blindSpots: string[];
}

export interface ConnectorQuery {
  keywords: string[];
  location?: string;
  countryCode?: string;
  limit: number;
}

export interface RawListingInput {
  externalId: string;
  payload: unknown;
}

export interface SourceConnector {
  key: string;
  authBasis: AuthBasis;
  search(q: ConnectorQuery): Promise<{ raw: unknown[]; meta: FetchMeta }>;
  toRawListing(item: unknown): RawListingInput;
}
