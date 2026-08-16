'use client';

import { ReactNode, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { SEARCH_MODES, REFRESH_CADENCES } from '@/lib/types';
import type { SavedSearchResponse } from '@/lib/contracts/search';

interface SavedSearchFormProps {
  trigger?: ReactNode;
  render?: React.ReactElement;
  search?: SavedSearchResponse;
}

export function SavedSearchForm({ trigger, render, search }: SavedSearchFormProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: search?.name || '',
    mode: search?.mode || 'local',
    keywords: search?.criteria.keywords.join(', ') || '',
    location: search?.criteria.location || '',
    countryCode: search?.criteria.countryCode || '',
    refreshCadence: search?.refreshCadence || 'weekly',
    active: search?.active ?? true,
  });

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Parse keywords from comma-separated input
      const keywords = formData.keywords
        .split(',')
        .map((k) => k.trim())
        .filter((k) => k.length > 0);

      if (keywords.length === 0) {
        toast.error('Please enter at least one keyword');
        setIsSubmitting(false);
        return;
      }

      const body = {
        ...(search && { id: search.id }),
        name: formData.name,
        mode: formData.mode,
        criteria: {
          keywords,
          location: formData.location || undefined,
          countryCode: formData.countryCode || undefined,
        },
        refreshCadence: formData.refreshCadence,
        active: formData.active,
      };

      const response = await fetch('/api/search/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to save search');
      }

      toast.success(
        search
          ? 'Search updated successfully'
          : 'Search created successfully'
      );

      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to save search'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={render || <Button />}>
        {trigger || 'New Search'}
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            {search ? 'Edit Search' : 'Create New Search'}
          </SheetTitle>
          <SheetDescription>
            {search
              ? 'Update your saved search parameters.'
              : 'Create a new saved search to track job opportunities.'}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="space-y-6 py-6">
          {/* Name */}
          <div className="space-y-2">
            <Label htmlFor="name">Search Name</Label>
            <Input
              id="name"
              placeholder="e.g., Senior React in NYC"
              value={formData.name}
              onChange={(e) => handleInputChange('name', e.target.value)}
              required
            />
          </div>

          {/* Keywords */}
          <div className="space-y-2">
            <Label htmlFor="keywords">Keywords</Label>
            <Input
              id="keywords"
              placeholder="e.g., React, TypeScript, Senior"
              value={formData.keywords}
              onChange={(e) => handleInputChange('keywords', e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">
              Separate multiple keywords with commas
            </p>
          </div>

          {/* Location */}
          <div className="space-y-2">
            <Label htmlFor="location">Location (Optional)</Label>
            <Input
              id="location"
              placeholder="e.g., New York, San Francisco"
              value={formData.location}
              onChange={(e) => handleInputChange('location', e.target.value)}
            />
          </div>

          {/* Country Code */}
          <div className="space-y-2">
            <Label htmlFor="countryCode">Country Code (Optional)</Label>
            <Input
              id="countryCode"
              placeholder="e.g., US, UK, CA"
              value={formData.countryCode}
              onChange={(e) => handleInputChange('countryCode', e.target.value)}
              maxLength={2}
            />
          </div>

          {/* Mode */}
          <div className="space-y-2">
            <Label htmlFor="mode">Search Mode</Label>
            <Select value={formData.mode} onValueChange={(value: string | null) => {
              if (value) handleInputChange('mode', value);
            }}>
              <SelectTrigger id="mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SEARCH_MODES.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    <span className="capitalize">{mode}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Local: jobs in specified location only. Relocation: remote + willing to relocate. Dual: both modes compared.
            </p>
          </div>

          {/* Refresh Cadence */}
          <div className="space-y-2">
            <Label htmlFor="refreshCadence">Auto-Refresh Cadence</Label>
            <Select
              value={formData.refreshCadence}
              onValueChange={(value: string | null) => {
                if (value) handleInputChange('refreshCadence', value);
              }}
            >
              <SelectTrigger id="refreshCadence">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REFRESH_CADENCES.map((cadence) => (
                  <SelectItem key={cadence} value={cadence}>
                    <span className="capitalize">{cadence}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Active Status */}
          <div className="flex items-center justify-between">
            <Label htmlFor="active">Keep This Search Active</Label>
            <Switch
              id="active"
              checked={formData.active}
              onCheckedChange={(value) => handleInputChange('active', value)}
            />
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting
              ? search
                ? 'Updating...'
                : 'Creating...'
              : search
              ? 'Update Search'
              : 'Create Search'}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
