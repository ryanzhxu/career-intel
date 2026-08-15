'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Trash2, Loader2 } from 'lucide-react';

interface DeleteAccountProps {
  userEmail: string;
}

export function DeleteAccount({ userEmail }: DeleteAccountProps) {
  const router = useRouter();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEmailCorrect = emailInput === userEmail;
  const isDeleteButtonEnabled = isEmailCorrect && !loading;

  const handleOpenDialog = () => {
    setIsDialogOpen(true);
    setEmailInput('');
    setError(null);
  };

  const handleDelete = async () => {
    setLoading(true);
    setError(null);

    // Validate email one more time
    if (emailInput !== userEmail) {
      setError('Email does not match');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/privacy/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete account');
      }

      // Account deleted successfully, sign out the user
      // Redirect to signin page
      await new Promise((resolve) => setTimeout(resolve, 500));
      router.push('/signin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setLoading(false);
    }
  };

  return (
    <>
      <Button
        onClick={handleOpenDialog}
        variant="destructive"
        className="gap-2"
      >
        <Trash2 className="size-4" />
        Delete Account
      </Button>

      <AlertDialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-600 dark:text-red-400">
              Delete Your Account
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-4">
              <p>
                This action cannot be undone. Deleting your account will permanently remove all of your data from our systems, including:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-sm">
                <li>Your profile and personal information</li>
                <li>All saved searches and job opportunities</li>
                <li>Generated documents</li>
                <li>All other data associated with your account</li>
              </ul>
              <p className="font-semibold">
                To confirm deletion, please type your exact email address below:
              </p>
              <div className="space-y-2">
                <Label htmlFor="email-confirm" className="text-sm font-medium">
                  Email Address
                </Label>
                <Input
                  id="email-confirm"
                  type="email"
                  placeholder={userEmail}
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    setError(null);
                  }}
                  className="font-mono text-sm"
                  autoComplete="off"
                />
                {!isEmailCorrect && emailInput && (
                  <p className="text-xs text-red-600 dark:text-red-400">
                    Email does not match
                  </p>
                )}
              </div>
              {error && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {error}
                </p>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={!isDeleteButtonEnabled}
              className="bg-red-600 hover:bg-red-700 disabled:bg-gray-300 dark:disabled:bg-gray-700"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" />
                  Deleting...
                </>
              ) : (
                'Delete Account'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
