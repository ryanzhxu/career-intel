// THE PARALLELISM GUARANTEE: four later agents each replace exactly ONE of
// greenhouse.ts / lever.ts / usajobs.ts / generic.ts and never touch this file.
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import type { SourceConnector } from './types';
import { greenhouseConnector } from './greenhouse';
import { leverConnector } from './lever';
import { usajobsConnector } from './usajobs';
import { genericConnector } from './generic';

export const registry = new Map<string, SourceConnector>([
  [greenhouseConnector.key, greenhouseConnector],
  [leverConnector.key, leverConnector],
  [usajobsConnector.key, usajobsConnector],
  [genericConnector.key, genericConnector],
]);

export function getConnector(key: string): SourceConnector {
  const connector = registry.get(key);
  if (!connector) {
    throw new Error(`Unknown connector: ${key}`);
  }
  return connector;
}
