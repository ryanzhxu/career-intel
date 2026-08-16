import { requireTenant } from '@/lib/tenant';
import { listSavedSearches } from '@/lib/search/saved';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SavedSearchForm } from './saved-search-form';
import { RunSearchButton } from './run-search-button';
import type { SavedSearchResponse } from '@/lib/contracts/search';
import { EditSearchButton } from './edit-search-button';

export default async function SearchesPage() {
  const { tenantId, userId } = await requireTenant();
  const savedSearches = await listSavedSearches(tenantId, userId);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Saved Searches</h1>
            <p className="text-muted-foreground mt-2">
              Create and manage saved job searches. Run searches manually or set them to refresh automatically.
            </p>
          </div>
          <SavedSearchForm trigger={<Button>New Search</Button>} />
        </header>

        {savedSearches.length === 0 ? (
          <Card className="p-12 text-center">
            <h2 className="text-lg font-semibold mb-2">No saved searches yet</h2>
            <p className="text-muted-foreground mb-6">
              Create your first saved search to start tracking job opportunities.
            </p>
            <SavedSearchForm trigger={<Button>Create Your First Search</Button>} />
          </Card>
        ) : (
          <div className="space-y-4">
            {savedSearches.map((search) => (
              <SearchCard key={search.id} search={search} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SearchCard({ search }: { search: SavedSearchResponse }) {
  const keywords = search.criteria.keywords.join(', ');
  const location = search.criteria.location || '(Anywhere)';

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-semibold mb-2">{search.name}</h3>
          <div className="text-sm text-muted-foreground space-y-1">
            <p>
              <span className="font-medium">Keywords:</span> {keywords}
            </p>
            <p>
              <span className="font-medium">Location:</span> {location}
            </p>
            <p>
              <span className="font-medium">Mode:</span>{' '}
              <span className="capitalize">{search.mode}</span>
            </p>
            <p>
              <span className="font-medium">Refresh:</span>{' '}
              <span className="capitalize">{search.refreshCadence}</span>
            </p>
            <p>
              <span className="font-medium">Status:</span>{' '}
              <span className={search.active ? 'text-green-600 dark:text-green-400' : 'text-muted-foreground'}>
                {search.active ? 'Active' : 'Inactive'}
              </span>
            </p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <RunSearchButton search={search} />
          <EditSearchButton search={search} />
        </div>
      </div>
    </Card>
  );
}
