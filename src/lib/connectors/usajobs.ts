import type {
  ConnectorQuery,
  FetchMeta,
  RawListingInput,
  SourceConnector,
} from './types';

interface USAJobsItem {
  MatchedObjectId: number | string;
  [key: string]: unknown;
}

/**
 * Fetch jobs from USAJOBS API with a 10-second timeout.
 * Returns the parsed JSON if successful, null if rate-limited, or throws on error.
 */
async function fetchUSAJobs(
  keywords: string[],
  location?: string,
  limit?: number,
  signal?: AbortSignal
): Promise<{ SearchResult: unknown[] } | null> {
  const apiKey = process.env.USAJOBS_API_KEY;
  const userAgent = process.env.USAJOBS_USER_AGENT;

  // If no API key is configured, return null to signal degraded mode
  if (!apiKey) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, 10000);

  try {
    const url = new URL('https://data.usajobs.gov/api/search');
    if (keywords.length > 0) {
      url.searchParams.append('Keyword', keywords.join(' '));
    }
    if (location) {
      url.searchParams.append('LocationName', location);
    }
    if (limit) {
      url.searchParams.append('ResultsPerPage', String(limit));
    }

    const headers: HeadersInit = {
      'Host': 'data.usajobs.gov',
      'User-Agent': userAgent || '',
      'Authorization-Key': apiKey,
    };

    const response = await fetch(url.toString(), {
      signal: signal || controller.signal,
      headers,
    });

    if (response.status === 429) {
      // Rate limited
      return null;
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from USAJOBS`);
    }

    const data = (await response.json()) as { SearchResult: unknown[] };
    return data;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to fetch from USAJOBS: ${message}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

export const usajobsConnector: SourceConnector = {
  key: 'usajobs',
  authBasis: 'api-key',

  async search(q: ConnectorQuery) {
    const blindSpots: string[] = [];
    const rawJobs: unknown[] = [];
    let queriesIssued = 0;
    let rateLimited = false;
    let truncated = false;

    // Check for missing API key upfront
    if (!process.env.USAJOBS_API_KEY) {
      blindSpots.push(
        'USAJOBS was not searched: no API key configured.'
      );
      const meta: FetchMeta = {
        queriesIssued: 0,
        itemsReturned: 0,
        rateLimited: false,
        truncated: false,
        fetchedAt: new Date().toISOString(),
        blindSpots,
      };
      return {
        raw: [],
        meta,
      };
    }

    try {
      queriesIssued++;
      const result = await fetchUSAJobs(
        q.keywords,
        q.location,
        q.limit
      );

      if (result === null) {
        // Rate limited
        rateLimited = true;
        blindSpots.push(
          'USAJOBS returned 429 (rate limited); jobs were not fetched.'
        );
      } else if (result && Array.isArray(result.SearchResult)) {
        let count = 0;
        for (const job of result.SearchResult) {
          if (count >= q.limit) {
            truncated = true;
            break;
          }
          rawJobs.push(job);
          count++;
        }

        // Check if there were more results than we fetched
        if (result.SearchResult.length > q.limit) {
          truncated = true;
          blindSpots.push(
            `USAJOBS has more matching jobs available; stopped at limit of ${q.limit}.`
          );
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      blindSpots.push(`Failed to fetch USAJOBS: ${message}`);
    }

    // Add structural limitation blindspot
    blindSpots.push(
      'USAJOBS covers US federal government positions only; private-sector and non-US roles were not searched.'
    );

    const meta: FetchMeta = {
      queriesIssued,
      itemsReturned: rawJobs.length,
      rateLimited,
      truncated,
      fetchedAt: new Date().toISOString(),
      blindSpots,
    };

    return {
      raw: rawJobs,
      meta,
    };
  },

  toRawListing(item: unknown): RawListingInput {
    const job = item as USAJobsItem;
    return {
      externalId: String(job.MatchedObjectId),
      payload: item,
    };
  },
};
