'use client';

import { Button } from '@/components/ui/button';
import { SavedSearchForm } from './saved-search-form';
import type { SavedSearchResponse } from '@/lib/contracts/search';

interface EditSearchButtonProps {
  search: SavedSearchResponse;
}

export function EditSearchButton({ search }: EditSearchButtonProps) {
  return (
    <SavedSearchForm
      trigger="Edit"
      render={<Button variant="outline" size="sm" />}
      search={search}
    />
  );
}
