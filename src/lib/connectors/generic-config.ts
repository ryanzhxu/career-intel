import { readFileSync } from 'fs';
import { resolve } from 'path';

export interface GenericSourceFieldMap {
  externalId: string; // dot path to the ID field
  title: string;
  company: string;
  location?: string;
  url?: string;
  postedAt?: string;
  description?: string;
}

export interface GenericSourceConfig {
  key: string;
  displayName: string;
  url: string;
  format: 'json' | 'rss';
  itemsPath?: string; // dot path to items array in JSON response
  fieldMap: GenericSourceFieldMap;
}

/**
 * Loads generic source configurations from environment variables.
 * Supports two sources:
 * 1. GENERIC_SOURCES: JSON array string of configs
 * 2. GENERIC_SOURCES_FILE: path to a JSON file containing an array of configs
 *
 * If neither is set, returns empty array and adds a blindSpot entry.
 */
export function loadGenericConfigs(): GenericSourceConfig[] {
  try {
    // Try GENERIC_SOURCES env var first
    const envSources = process.env.GENERIC_SOURCES;
    if (envSources && envSources.trim()) {
      const configs = JSON.parse(envSources) as GenericSourceConfig[];
      return Array.isArray(configs) ? configs : [];
    }

    // Try GENERIC_SOURCES_FILE env var
    const filePath = process.env.GENERIC_SOURCES_FILE;
    if (filePath && filePath.trim()) {
      const fullPath = resolve(filePath);
      const content = readFileSync(fullPath, 'utf-8');
      const configs = JSON.parse(content) as GenericSourceConfig[];
      return Array.isArray(configs) ? configs : [];
    }

    // Neither is set
    return [];
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`Failed to load generic sources config: ${message}`);
    return [];
  }
}

/**
 * Extracts a value from an object using a dot-separated path.
 * e.g., "data.jobs.0.title" extracts obj.data.jobs[0].title
 */
export function getValueByPath(obj: unknown, path: string): unknown {
  if (!path || typeof path !== 'string') {
    return undefined;
  }

  const parts = path.split('.');
  let current: unknown = obj;

  for (const part of parts) {
    if (current === null || current === undefined) {
      return undefined;
    }

    // Check if part looks like an array index
    const arrayMatch = part.match(/^(\w+)\[(\d+)\]$/);
    if (arrayMatch) {
      const [, key, index] = arrayMatch;
      if (typeof current === 'object') {
        const arr = (current as Record<string, unknown>)[key];
        if (Array.isArray(arr)) {
          current = arr[parseInt(index, 10)];
        } else {
          return undefined;
        }
      } else {
        return undefined;
      }
    } else {
      if (typeof current === 'object') {
        current = (current as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }
  }

  return current;
}

/**
 * Extracts items array from a JSON response using itemsPath.
 * If no itemsPath, assumes the response itself is an array.
 */
export function extractItems(data: unknown, itemsPath?: string): unknown[] {
  if (!itemsPath) {
    // Assume the data itself is an array
    return Array.isArray(data) ? data : [];
  }

  const items = getValueByPath(data, itemsPath);
  return Array.isArray(items) ? items : [];
}
