// STUB — no business logic. A later task replaces this file's search()/toRawListing()
// implementation. Do not touch registry.ts to wire this in; it is already registered.
import type { ConnectorQuery, SourceConnector } from './types';

export const genericConnector: SourceConnector = {
  key: 'generic',
  authBasis: 'public-api',
  async search(_q: ConnectorQuery) {
    throw new Error('not implemented');
  },
  toRawListing(_item: unknown) {
    throw new Error('not implemented');
  },
};
