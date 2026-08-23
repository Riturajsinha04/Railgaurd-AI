import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { config } from '../config';

/**
 * Constant-time comparison between two strings to prevent timing attacks.
 * Uses SHA-256 hashes so that inputs of unequal lengths can still be safely compared.
 */
function timingSafeKeyCompare(submittedKey: string, actualKey: string): boolean {
  if (!submittedKey || !actualKey) return false;
  
  const hashA = crypto.createHash('sha256').update(submittedKey).digest();
  const hashB = crypto.createHash('sha256').update(actualKey).digest();
  
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Extracts API key from either X-API-Key header or Authorization: Bearer <key> header.
 */
export function extractApiKey(req: Request): string | null {
  const headerKey = req.header('x-api-key');
  if (headerKey && headerKey.trim()) {
    return headerKey.trim();
  }

  const authHeader = req.header('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }

  return null;
}

/**
 * Validates whether the submitted key matches any of the comma-separated configured keys (supporting key rotation).
 */
function isValidKey(submittedKey: string, configuredKeysCsv: string): boolean {
  if (!configuredKeysCsv || !configuredKeysCsv.trim()) return false;
  
  const validKeys = configuredKeysCsv.split(',').map((k) => k.trim()).filter(Boolean);
  for (const validKey of validKeys) {
    if (timingSafeKeyCompare(submittedKey, validKey)) {
      return true;
    }
  }
  return false;
}

/**
 * Middleware for Transmitter Packet Ingestion.
 * Protects POST /api/v1/ingest/packet.
 */
export function requireTransmitterAuth(req: Request, res: Response, next: NextFunction): void {
  // If no transmitter API key is configured and not in production, allow open access (dev mode)
  if (!config.transmitterApiKey || config.transmitterApiKey.trim() === '') {
    return next();
  }

  const submittedKey = extractApiKey(req);

  if (!submittedKey) {
    res.status(401).json({
      success: false,
      error: {
        code: 'MISSING_CREDENTIALS',
        message: 'Authentication required. Provide your transmitter API key in X-API-Key or Authorization header'
      }
    });
    return;
  }

  if (!isValidKey(submittedKey, config.transmitterApiKey)) {
    res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Unauthorized: The provided transmitter API key is invalid'
      }
    });
    return;
  }

  next();
}

/**
 * Middleware for Receiver Queries (e.g. GET /api/v1/signals/:signalId/status).
 * Only enforces authentication if RECEIVER_API_KEY is configured in the environment.
 */
export function requireReceiverAuth(req: Request, res: Response, next: NextFunction): void {
  if (!config.receiverApiKey || config.receiverApiKey.trim() === '') {
    return next();
  }

  const submittedKey = extractApiKey(req);

  if (!submittedKey) {
    res.status(401).json({
      success: false,
      error: {
        code: 'MISSING_CREDENTIALS',
        message: 'Authentication required. Provide your receiver API key in X-API-Key or Authorization header'
      }
    });
    return;
  }

  if (!isValidKey(submittedKey, config.receiverApiKey)) {
    res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Unauthorized: The provided receiver API key is invalid'
      }
    });
    return;
  }

  next();
}
