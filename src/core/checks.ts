// @ts-nocheck - Warden's checks are plain CommonJS
import secrets from '../../vendor/warden/secrets.js';
import data from '../../vendor/warden/dataAccess.js';
import uploads from '../../vendor/warden/uploads.js';
import paid from '../../vendor/warden/paidFeatures.js';
import ai from '../../vendor/warden/aiEndpoints.js';
export type File = { relPath: string; content: string };
export type Finding = { check: string; severity: string; file: string; line: number; detail: string };
export const CHECKS: Record<string, (f: File[]) => Finding[]> = {
  'secrets-in-frontend-code': secrets.scanSecrets, 'data-access-without-rules': data.scanDataAccess, 'unlimited-uploads': uploads.scanUploads,
  'paid-features-unchecked-on-server': paid.scanPaidFeatures, 'uncapped-ai-endpoint': ai.scanAiEndpoints,
};
