/**
 * Image upload endpoint.
 *
 * Supports two modes:
 *  1. Presigned URL (Supabase Storage / S3) — client uploads directly to storage.
 *  2. Direct multipart — server receives and forwards to storage.
 *
 * Production wiring: connect to Supabase Storage or S3. This file currently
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
    sendJson(res, admin.status, { error: admin.error })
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
      const { createClient } = require('@supabase/supabase-js')
      const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
      const path = `products/${body.productId || 'temp'}/${Date.now()}_${body.filename}`
      const { data, error } = await supabase.storage.from('product-images').createSignedUploadUrl(path)
      if (error) throw error
      */

      sendJson(res, 200, {
        uploadUrl: null, // set presigned URL here
        fields: {},
        assetUrl: null, // public CDN URL after upload
        message: 'Configure Supabase Storage / S3 to enable image uploads'
      })
      return
    } catch {
      sendJson(res, 400, { error: 'Invalid upload request' })
      return
    }
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}
