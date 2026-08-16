'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Loader2 } from 'lucide-react';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Sparkles } from 'lucide-react';
import { ListingsResponseSchema, type ListingsResponse } from '@/lib/contracts/listings';

const PAGE_SIZE = 20;

interface OpportunitiesTableProps {
  initialSearchRunId?: string;
  initialCountryCode?: string;
  initialEmploymentType?: string;
  initialPage?: string;
}

export function OpportunitiesTable({
  initialSearchRunId,
  initialCountryCode,
  initialEmploymentType,
  initialPage,
}: OpportunitiesTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // The URL is the single source of truth for filters/page, so back,
  // forward, and refresh all land on the same results. The server-provided
  // initial* props are only a fallback for the very first client render,
  // before useSearchParams has anything of its own to report.
  const searchRunId = searchParams.get('searchRunId') ?? initialSearchRunId ?? '';
  const countryCode = searchParams.get('countryCode') ?? initialCountryCode ?? '';
  const employmentType = searchParams.get('employmentType') ?? initialEmploymentType ?? '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? initialPage ?? '1', 10) || 1);

  // Fetch state is keyed by the exact filter/page combination it was fetched
  // for. "Loading" and "error" are derived from comparing that key to the
  // current one during render, rather than reset with a separate setState
  // call at the top of the effect — an effect should only call setState from
  // inside an async callback (the .then/.catch below), never synchronously
  // in its own body.
  const requestKey = JSON.stringify({ searchRunId, countryCode, employmentType, page });
  const [result, setResult] = useState<{
    key: string;
    data: ListingsResponse | null;
    error: string | null;
  }>({ key: '', data: null, error: null });

  useEffect(() => {
    let cancelled = false;

    const query = new URLSearchParams();
    if (searchRunId) query.set('searchRunId', searchRunId);
    if (countryCode) query.set('countryCode', countryCode);
    if (employmentType) query.set('employmentType', employmentType);
    query.set('page', String(page));
    query.set('pageSize', String(PAGE_SIZE));

    fetch(`/api/listings?${query.toString()}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body?.error ?? `Failed to load opportunities (${res.status})`);
        }
        return ListingsResponseSchema.parse(body);
      })
      .then((parsed) => {
        if (!cancelled) setResult({ key: requestKey, data: parsed, error: null });
      })
      .catch((err) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            data: null,
            error: err instanceof Error ? err.message : 'Failed to load opportunities',
          });
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- requestKey is derived from these same values
  }, [searchRunId, countryCode, employmentType, page]);

  const loading = result.key !== requestKey;
  const data = result.key === requestKey ? result.data : null;
  const error = result.key === requestKey ? result.error : null;

  const navigate = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value) {
          next.set(key, value);
        } else {
          next.delete(key);
        }
      }
      router.push(`${pathname}?${next.toString()}`);
    },
    [router, pathname, searchParams]
  );

  const handleApplyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nextCountryCode = String(formData.get('countryCode') ?? '').trim();
    const nextEmploymentType = String(formData.get('employmentType') ?? '').trim();
    // Any filter change starts back at page 1 — the old page number may not
    // exist under the new filters.
    navigate({
      countryCode: nextCountryCode || null,
      employmentType: nextEmploymentType || null,
      page: null,
    });
  };

  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? PAGE_SIZE;
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1;

  return (
    <div className="space-y-4">
      <form onSubmit={handleApplyFilters} className="flex flex-wrap items-end gap-grid-gap">
        <div className="flex flex-col gap-1">
          <Label htmlFor="opportunities-country">Country code</Label>
          <Input
            // Remounts (resetting the field to the URL's current value)
            // whenever the URL's countryCode changes from elsewhere — e.g.
            // browser back/forward — without needing an effect to sync it.
            key={countryCode}
            id="opportunities-country"
            name="countryCode"
            defaultValue={countryCode}
            placeholder="e.g. US"
            className="h-8 w-32"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="opportunities-employment-type">Employment type</Label>
          <Input
            key={employmentType}
            id="opportunities-employment-type"
            name="employmentType"
            defaultValue={employmentType}
            placeholder="e.g. full-time"
            className="h-8 w-40"
          />
        </div>
        <Button type="submit" size="sm">
          Apply filters
        </Button>
      </form>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Could not load opportunities</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg ring-1 ring-foreground/10 overflow-hidden">
        <Table className="text-small">
          <TableHeader>
            <TableRow className="h-table-row-height">
              <TableHead>Title</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Country</TableHead>
              <TableHead>Posted</TableHead>
              <TableHead>Last seen</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && !data && (
              <TableRow>
                <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                  <Loader2 className="mx-auto size-4 animate-spin" />
                </TableCell>
              </TableRow>
            )}
            {!loading && data && data.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                  No opportunities match these filters.
                </TableCell>
              </TableRow>
            )}
            {data?.items.map((item) =>
              item.masked ? (
                <TableRow key={item.id} className="h-table-row-height bg-muted/40">
                  <TableCell className="font-medium">
                    <span className="select-none blur-[3px]" aria-hidden="true">
                      {item.title}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="select-none blur-[3px]" aria-hidden="true">
                      {item.companyName}
                    </span>
                  </TableCell>
                  <TableCell colSpan={4}>
                    <Link
                      href="/settings"
                      className="inline-flex items-center gap-1 text-small font-medium text-primary hover:underline"
                    >
                      <Sparkles className="size-3.5" />
                      Exceptional match — upgrade to view
                    </Link>
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={item.id} className="h-table-row-height">
                  <TableCell className="font-medium">
                    <Link
                      href={`/opportunities/${item.id}${searchRunId ? `?searchRunId=${encodeURIComponent(searchRunId)}` : ''}`}
                      className="hover:underline"
                    >
                      {item.title}
                    </Link>
                  </TableCell>
                  <TableCell>{item.companyName}</TableCell>
                  <TableCell>{item.locationText ?? '—'}</TableCell>
                  <TableCell>{item.countryCode ?? '—'}</TableCell>
                  <TableCell>
                    {item.postedAt ? new Date(item.postedAt).toLocaleDateString() : '—'}
                  </TableCell>
                  <TableCell>{new Date(item.lastSeenAt).toLocaleDateString()}</TableCell>
                </TableRow>
              )
            )}
          </TableBody>
        </Table>
      </div>

      {data && (
        <div className="flex items-center justify-between">
          <p className="text-small text-muted-foreground">
            Page {data.page} of {totalPages} · {data.total} total
          </p>
          <Pagination className="mx-0 w-auto justify-end">
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  href="#"
                  aria-disabled={page <= 1}
                  className={page <= 1 ? 'pointer-events-none opacity-50' : ''}
                  onClick={(event) => {
                    event.preventDefault();
                    if (page > 1) navigate({ page: String(page - 1) });
                  }}
                />
              </PaginationItem>
              <PaginationItem>
                <PaginationNext
                  href="#"
                  aria-disabled={page >= totalPages}
                  className={page >= totalPages ? 'pointer-events-none opacity-50' : ''}
                  onClick={(event) => {
                    event.preventDefault();
                    if (page < totalPages) navigate({ page: String(page + 1) });
                  }}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}
    </div>
  );
}
