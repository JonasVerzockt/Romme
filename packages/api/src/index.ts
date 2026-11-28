/**
 * Shared API contract between the app and the server.
 * Both sides validate with the same schemas.
 */
import { z } from 'zod';

/** Version of the HTTP API; part of every path (`/api/v1/...`). */
export const API_VERSION = 1;
export const API_PREFIX = `/api/v${API_VERSION}`;

/** Default HTTPS port of the server (not 443, 8443 or 4443). */
export const DEFAULT_PORT = 7843;

export const RegistrationMode = z.enum(['open', 'invite', 'closed']);
export type RegistrationMode = z.infer<typeof RegistrationMode>;

export const HealthResponse = z.object({
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['ok', 'unavailable']),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

export const InfoResponse = z.object({
  name: z.literal('romme-server'),
  version: z.string(),
  apiVersion: z.literal(API_VERSION),
  registration: RegistrationMode,
});
export type InfoResponse = z.infer<typeof InfoResponse>;

export const ErrorResponse = z.object({
  error: z.string(),
  message: z.string().optional(),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;
