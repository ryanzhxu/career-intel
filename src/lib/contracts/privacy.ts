// Zod contracts for the privacy API area:
// api/privacy/export, api/privacy/delete, api/privacy/consent
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import { z } from 'zod';
import { CONSENT_SCOPES } from '../types';

// POST /api/privacy/export — request an export of the user's data.
export const PrivacyExportRequestSchema = z.object({});
export type PrivacyExportRequest = z.infer<typeof PrivacyExportRequestSchema>;

export const PrivacyExportResponseSchema = z.object({
  id: z.string(),
  requestedAt: z.string(),
  completedAt: z.string().nullable(),
  fileUrl: z.string().nullable(),
});
export type PrivacyExportResponse = z.infer<typeof PrivacyExportResponseSchema>;

// POST /api/privacy/delete — request deletion of the user's data.
export const PrivacyDeleteRequestSchema = z.object({});
export type PrivacyDeleteRequest = z.infer<typeof PrivacyDeleteRequestSchema>;

export const PrivacyDeleteResponseSchema = z.object({
  id: z.string(),
  requestedAt: z.string(),
  completedAt: z.string().nullable(),
});
export type PrivacyDeleteResponse = z.infer<typeof PrivacyDeleteResponseSchema>;

// POST /api/privacy/consent — grant or revoke a consent scope.
export const PrivacyConsentRequestSchema = z.object({
  scope: z.enum(CONSENT_SCOPES),
  grant: z.boolean(),
});
export type PrivacyConsentRequest = z.infer<typeof PrivacyConsentRequestSchema>;

export const PrivacyConsentResponseSchema = z.object({
  id: z.string(),
  scope: z.enum(CONSENT_SCOPES),
  grantedAt: z.string(),
  revokedAt: z.string().nullable(),
});
export type PrivacyConsentResponse = z.infer<typeof PrivacyConsentResponseSchema>;

// Primary export for this API area, per the file-naming convention used across
// src/lib/contracts/ — aliases the consent schemas as the main entry point.
export const PrivacyRequestSchema = PrivacyConsentRequestSchema;
export type PrivacyRequest = PrivacyConsentRequest;
export const PrivacyResponseSchema = PrivacyConsentResponseSchema;
export type PrivacyResponse = PrivacyConsentResponse;
