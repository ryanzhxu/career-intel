// Zod contracts for the documents API area: api/documents
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
import { z } from 'zod';
import { TRANSFORMATIONS } from '../types';

// POST /api/documents — generate a document (e.g. resume, cover letter) built
// only from claims traceable to specific EvidenceItem records.
export const DocumentsRequestSchema = z.object({
  kind: z.string(),
  title: z.string().min(1),
  evidenceItemIds: z.array(z.string()).min(1),
});
export type DocumentsRequest = z.infer<typeof DocumentsRequestSchema>;

const documentClaimSchema = z.object({
  claimText: z.string(),
  evidenceItemId: z.string(),
  transformation: z.enum(TRANSFORMATIONS),
});

export const DocumentsResponseSchema = z.object({
  id: z.string(),
  kind: z.string(),
  title: z.string(),
  body: z.string(),
  generatedAt: z.string(),
  staleFlag: z.boolean(),
  claims: z.array(documentClaimSchema),
});
export type DocumentsResponse = z.infer<typeof DocumentsResponseSchema>;
