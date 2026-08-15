import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { requireTenant } from '@/lib/tenant';
import { listConsents } from '@/lib/consent';
import { CONSENT_SCOPES } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { ConsentToggleList } from './consent-toggle-list';
import { ExportData } from './export-data';
import { DeleteAccount } from './delete-account';

export default async function PrivacyPage() {
  const session = await getServerSession(authOptions);
  const { tenantId, userId } = await requireTenant();

  // Fetch current consent state from the database
  const consentRecords = await listConsents(tenantId, userId);

  // Create a map of scope -> consent state with dates
  const consentMap = new Map<string, { grantedAt: Date; revokedAt: Date | null }>();
  for (const record of consentRecords) {
    consentMap.set(record.scope, { grantedAt: record.grantedAt, revokedAt: record.revokedAt });
  }

  // Build consent data including dates for each scope
  const consentData: Record<string, { granted: boolean; grantedAt?: Date; revokedAt?: Date | null }> = {};
  for (const scope of CONSENT_SCOPES) {
    const record = consentMap.get(scope);
    consentData[scope] = {
      granted: record ? record.revokedAt === null : false,
      grantedAt: record?.grantedAt,
      revokedAt: record?.revokedAt,
    };
  }

  // Get user email for the delete confirmation
  const userEmail = session?.user?.email || '';

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Privacy & Data</h1>
          <p className="text-muted-foreground mt-2">
            Manage your data, consent preferences, and account settings.
          </p>
        </header>

        {/* Consent Preferences Section */}
        <Card className="mb-8 p-6">
          <h2 className="text-xl font-semibold mb-4">Data Usage Consent</h2>
          <p className="text-sm text-muted-foreground mb-6">
            You control how your data is used. Toggle each option below to grant or revoke consent.
          </p>
          <ConsentToggleList consentData={consentData} />
        </Card>

        {/* Data Export Section */}
        <Card className="mb-8 p-6">
          <h2 className="text-xl font-semibold mb-4">Export Your Data</h2>
          <p className="text-sm text-muted-foreground mb-6">
            Download a copy of all your data in JSON format. This includes your profile, searches, documents, and more.
          </p>
          <ExportData />
        </Card>

        {/* Data Retention & Deletion Section */}
        <Card className="mb-8 p-6 border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950">
          <h2 className="text-xl font-semibold mb-2">Delete Your Account</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Permanently delete your account and all associated data. This action is irreversible.
          </p>
          <p className="text-sm text-muted-foreground mb-6">
            When you delete your account, all your data is immediately removed from our systems. You will be signed out and will need to create a new account to use the platform again.
          </p>
          <DeleteAccount userEmail={userEmail} />
        </Card>

        {/* Data Retention Policy */}
        <Card className="p-6 bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-900">
          <h2 className="text-sm font-semibold mb-2">Data Retention</h2>
          <p className="text-sm text-muted-foreground">
            Your data is retained as long as your account is active. If your account is deleted, all data is permanently removed. You can export your data at any time before deletion.
          </p>
        </Card>
      </div>
    </div>
  );
}
