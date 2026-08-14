import type { ConnectorQuery, FetchMeta, RawListingInput, SourceConnector } from './types';

/**
 * Default list of public Lever company handles to search if none are provided.
 * These are real, well-known public companies that host their job boards on Lever.
 * Defaults chosen: anthropic (AI safety), figma (design), stripe (payments), slack (collaboration), databricks (data).
 */
const DEFAULT_COMPANIES = ['anthropic', 'figma', 'stripe', 'slack', 'databricks'];

/**
 * Fetches company handles from the environment variable LEVER_COMPANIES
 * (comma-separated) or uses the hardcoded default list.
 */
function getCompanyHandles(): string[] {
  const env = process.env.LEVER_COMPANIES;
  if (env && env.trim()) {
    return env.split(',').map((handle) => handle.trim()).filter(Boolean);
  }
  return DEFAULT_COMPANIES;
}

/**
 * Fetch a single company's job postings with a 10-second timeout.
 * Uses the public Lever Postings API which requires no authentication.
 */
async function fetchCompanyPostings(
  companyHandle: string,
  limit: number,
  signal?: AbortSignal
): Promise<{ postings: unknown[] } | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(
      `https://api.lever.co/v0/postings/${companyHandle}?mode=json`,
      {
        signal: signal || controller.signal,
      }
    );

    if (response.status === 429) {
      return null; // Signal rate limit without throwing
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from Lever`);
    }

    const data = (await response.json()) as { postings: unknown[] };
    return data;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to fetch Lever postings for "${companyHandle}": ${message}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

interface LeverPosting {
  id: string | number;
  [key: string]: unknown;
}

export const leverConnector: SourceConnector = {
  key: 'lever',
  authBasis: 'public-api',

  async search(q: ConnectorQuery) {
    const companyHandles = getCompanyHandles();
    const blindSpots: string[] = [];
    const rawPostings: unknown[] = [];
    let queriesIssued = 0;
    let rateLimited = false;
    let truncated = false;

    // Fetch from each company handle.
    for (const companyHandle of companyHandles) {
      try {
        queriesIssued++;
        const result = await fetchCompanyPostings(companyHandle, q.limit);

        if (result === null) {
          // Rate limited
          rateLimited = true;
          blindSpots.push(
            `Lever company "${companyHandle}" returned 429 (rate limited); postings from this company were not fetched.`
          );
          continue;
        }

        const postings = result.postings || [];
        let takenFromThisCompany = 0;

        // q.limit is a GLOBAL cap across every company, not a per-company cap.
        // Counting per company let two companies each contribute q.limit items,
        // so search() returned more than the caller asked for and `truncated`
        // no longer meant what it claims.
        for (const posting of postings) {
          if (rawPostings.length >= q.limit) break;
          rawPostings.push(posting);
          takenFromThisCompany++;
        }

        if (postings.length > takenFromThisCompany) {
          truncated = true;
          blindSpots.push(
            `Lever company "${companyHandle}" has more postings available; stopped at the requested limit.`
          );
        }

        if (rawPostings.length >= q.limit) {
          truncated = true;
          const remaining = companyHandles.slice(
            companyHandles.indexOf(companyHandle) + 1
          );
          if (remaining.length > 0) {
            blindSpots.push(
              `Reached the requested limit before querying these Lever companies: ${remaining.join(', ')}.`
            );
          }
          break;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        blindSpots.push(
          `Failed to fetch Lever postings for "${companyHandle}": ${message}`
        );
      }
    }

    // Add structural limitation blindspot
    blindSpots.push(
      'Lever connector only covers companies that host their job board on the Lever platform; other employers are not searched.'
    );

    const meta: FetchMeta = {
      queriesIssued,
      itemsReturned: rawPostings.length,
      rateLimited,
      truncated,
      fetchedAt: new Date().toISOString(),
      blindSpots,
    };

    return {
      raw: rawPostings,
      meta,
    };
  },

  toRawListing(item: unknown): RawListingInput {
    const posting = item as LeverPosting;
    return {
      externalId: String(posting.id),
      payload: item,
    };
  },
};
