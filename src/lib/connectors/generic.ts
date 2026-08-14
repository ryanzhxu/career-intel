import type { ConnectorQuery, FetchMeta, RawListingInput, SourceConnector } from './types';
import { loadGenericConfigs, extractItems, getValueByPath } from './generic-config';

interface MappedItem {
  externalId: string;
  title?: string;
  company?: string;
  location?: string;
  url?: string;
  postedAt?: string;
  description?: string;
  [key: string]: unknown;
}

/**
 * Fetches a single source with a 10-second timeout.
 */
async function fetchSource(
  url: string,
  sourceKey: string,
  blindSpots: string[]
): Promise<unknown | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.status === 429) {
      blindSpots.push(
        `Generic source "${sourceKey}" returned 429 (rate limited); items from this source were not fetched.`
      );
      return null; // Signal rate limit
    }

    if (!response.ok) {
      blindSpots.push(
        `Generic source "${sourceKey}" returned HTTP ${response.status}; items from this source were not fetched.`
      );
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    return data;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      blindSpots.push(
        `Generic source "${sourceKey}" timed out after 10 seconds; items from this source were not fetched.`
      );
    } else {
      const message = err instanceof Error ? err.message : String(err);
      blindSpots.push(
        `Failed to fetch generic source "${sourceKey}": ${message}`
      );
    }
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Maps a raw item using the field configuration.
 * Records blindSpots for missing fields instead of fabricating values.
 */
function mapItem(
  item: unknown,
  sourceKey: string,
  fieldMap: any,
  blindSpots: string[]
): MappedItem | null {
  if (typeof item !== 'object' || item === null) {
    return null;
  }

  const externalIdValue = getValueByPath(item, fieldMap.externalId);
  if (externalIdValue === undefined) {
    blindSpots.push(
      `Generic source "${sourceKey}" is missing externalId field at path "${fieldMap.externalId}".`
    );
    return null;
  }

  const mapped: MappedItem = {
    externalId: String(externalIdValue),
  };

  // Map each optional field
  const optionalFields = ['title', 'company', 'location', 'url', 'postedAt', 'description'];
  for (const field of optionalFields) {
    if (fieldMap[field]) {
      const value = getValueByPath(item, fieldMap[field]);
      if (value !== undefined) {
        mapped[field] = value;
      } else {
        // Record blindSpot but don't fabricate
        blindSpots.push(
          `Generic source "${sourceKey}" item ${mapped.externalId} is missing ${field} field at path "${fieldMap[field]}".`
        );
        // Leave field undefined rather than fabricating
      }
    }
  }

  // Preserve the original item as payload
  mapped._original = item;

  return mapped;
}

export const genericConnector: SourceConnector = {
  key: 'generic',
  authBasis: 'public-api',

  async search(q: ConnectorQuery) {
    const configs = loadGenericConfigs();
    const blindSpots: string[] = [];
    const rawItems: unknown[] = [];
    let queriesIssued = 0;
    let rateLimited = false;
    let truncated = false;

    // If no configs, return empty with blindSpot
    if (configs.length === 0) {
      blindSpots.push('No generic sources configured.');
      const meta: FetchMeta = {
        queriesIssued: 0,
        itemsReturned: 0,
        rateLimited: false,
        truncated: false,
        fetchedAt: new Date().toISOString(),
        blindSpots,
      };
      return { raw: [], meta };
    }

    // Fetch from each configured source
    for (const config of configs) {
      try {
        queriesIssued++;
        const data = await fetchSource(config.url, config.key, blindSpots);

        if (data === null) {
          // Fetch failed or rate limited; blindSpot already recorded
          if (blindSpots.some((s) => s.includes('429'))) {
            rateLimited = true;
          }
          continue;
        }

        // Extract items array
        const items = extractItems(data, config.itemsPath);
        let count = 0;

        for (const item of items) {
          if (count >= q.limit) {
            truncated = true;
            break;
          }

          const mapped = mapItem(item, config.key, config.fieldMap, blindSpots);
          if (mapped) {
            rawItems.push(mapped);
            count++;
          }
        }

        // Check if we exceeded limit
        if (count >= q.limit) {
          truncated = true;
          if (items.length > q.limit) {
            blindSpots.push(
              `Generic source "${config.key}" has more items available; stopped at limit.`
            );
          }
          break; // Stop processing remaining sources
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        blindSpots.push(
          `Failed to process generic source "${config.key}": ${message}`
        );
      }
    }

    // Add structural blindSpot listing which sources were searched
    const searchedSources = configs.map((c) => c.displayName || c.key).join(', ');
    blindSpots.push(
      `Only these configured sources were searched: ${searchedSources}. No other job board was queried.`
    );

    const meta: FetchMeta = {
      queriesIssued,
      itemsReturned: rawItems.length,
      rateLimited,
      truncated,
      fetchedAt: new Date().toISOString(),
      blindSpots,
    };

    return {
      raw: rawItems,
      meta,
    };
  },

  toRawListing(item: unknown): RawListingInput {
    const mappedItem = item as any;
    // Use the externalId from the mapped item
    const externalId = String(mappedItem.externalId || '');
    // Return the original payload if available, otherwise the full item
    const payload = mappedItem._original || item;
    return {
      externalId,
      payload,
    };
  },
};
