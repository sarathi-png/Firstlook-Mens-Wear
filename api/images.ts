/**
 * Image upload endpoint.
 *
 * Supports two modes:
 *  1. Presigned URL (S3 / Neon-adjacent storage) — client uploads directly to storage.
 *  2. Direct multipart — server receives and forwards to storage.
 *
 * Production wiring: connect to S3 or your object storage. This file currently
 * returns a presigned-URL placeholder so the frontend can be built against it.
 */
import type { ServerResponse } from 'node:http'
import {
  sendJson,
  readJsonBody,
  requireAdmin,
  handleCorsPreflight,
  rateLimit,
  type ApiRequest
} from './_utils.js'

export default async function handler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || 'unknown'
  const { allowed } = rateLimit(ip, { limit: 30, windowMs: 60_000 })
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  const admin = requireAdmin(req)
  if (!admin.ok) {
    const err = admin as { ok: false; status: number; error: string }
    sendJson(res, err.status, { error: err.error })
    return
  }

  if (req.method === 'POST') {
    try {
      const body = await readJsonBody<{
        filename: string
        contentType: string
        productId?: string
      }>(req)

      if (!body.filename || !body.contentType) {
        sendJson(res, 400, { error: 'filename and contentType are required' })
        return
      }

      /* ---- TODO: real storage integration ---- */
      /*
      // const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3')
      // const s3 = new S3Client({ region: process.env.S3_REGION })
      // const path = `products/${body.productId || 'temp'}/${Date.now()}_${body.filename}`
      // ...
      */

      sendJson(res, 200, {
        uploadUrl: null, // set presigned URL here
        fields: {},
        assetUrl: null, // public CDN URL after upload
        message: 'Configure S3 / object storage to enable image uploads'
      })
      return
    } catch {
      sendJson(res, 400, { error: 'Invalid upload request' })
      return
    }
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}
