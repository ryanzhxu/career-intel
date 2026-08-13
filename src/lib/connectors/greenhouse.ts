import type { ConnectorQuery, FetchMeta, RawListingInput, SourceConnector } from './types';

/**
 * Default list of public Greenhouse board tokens to search if none are provided.
 * These are real, well-known public company job boards on Greenhouse.
 */
const DEFAULT_BOARDS = ['anthropic', 'figma', 'stripe'];

/**
 * Fetches board tokens from the environment variable GREENHOUSE_BOARDS
 * (comma-separated) or uses the hardcoded default list.
 */
function getBoardTokens(): string[] {
  const env = process.env.GREENHOUSE_BOARDS;
  if (env && env.trim()) {
    return env.split(',').map((token) => token.trim()).filter(Boolean);
  }
  return DEFAULT_BOARDS;
}

/**
 * Fetch a single board's jobs with a 10-second timeout.
 */
async function fetchBoardJobs(
  boardToken: string,
  limit: number,
  signal?: AbortSignal
): Promise<{ jobs: unknown[] } | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(
      `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs?content=true`,
      {
        signal: signal || controller.signal,
      }
    );

    if (response.status === 429) {
      return null; // Signal rate limit without throwing
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from Greenhouse`);
    }

    const data = (await response.json()) as { jobs: unknown[] };
    return data;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to fetch board ${boardToken}: ${message}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

interface GreenhouseJob {
  id: string | number;
  [key: string]: unknown;
}

export const greenhouseConnector: SourceConnector = {
  key: 'greenhouse',
  authBasis: 'public-api',

  async search(q: ConnectorQuery) {
    const boardTokens = getBoardTokens();
    const blindSpots: string[] = [];
    const rawJobs: unknown[] = [];
    let queriesIssued = 0;
    let rateLimited = false;
    let truncated = false;

    // Fetch from each board token.
    for (const boardToken of boardTokens) {
      try {
        queriesIssued++;
        const result = await fetchBoardJobs(boardToken, q.limit);

        if (result === null) {
          // Rate limited
          rateLimited = true;
          blindSpots.push(
            `Greenhouse board "${boardToken}" returned 429 (rate limited); jobs from this board were not fetched.`
          );
          continue;
        }

        const jobs = result.jobs || [];
        let count = 0;

        for (const job of jobs) {
          if (count >= q.limit) {
            truncated = true;
            break;
          }
          rawJobs.push(job);
          count++;
        }

        if (count >= q.limit) {
          truncated = true;
          // Check if there were more jobs we didn't fetch from this board
          if (jobs.length > q.limit) {
            blindSpots.push(
              `Greenhouse board "${boardToken}" has more jobs available; stopped at limit.`
            );
          }
          break; // Stop processing remaining boards since we hit the limit
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        blindSpots.push(
          `Failed to fetch Greenhouse board "${boardToken}": ${message}`
        );
      }
    }

    // Add structural limitation blindspot
    blindSpots.push(
      'Greenhouse connector only covers companies that host their job board on the Greenhouse platform; other employers are not searched.'
    );

    // If we haven't hit the limit but processed all boards, still mark as truncated
    // if we know there could be more boards or data
    if (rawJobs.length < q.limit && boardTokens.length > 0) {
      // We didn't hit the limit, so not truncated from that perspective
      // But we may have only checked a small default set
    }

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
    const job = item as GreenhouseJob;
    return {
      externalId: String(job.id),
      payload: item,
    };
  },
};
