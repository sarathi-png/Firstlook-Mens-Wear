import type { ServerResponse } from 'node:http'
import { sendJson, readJsonBody, type ApiRequest } from './_utils.js'

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  const info: Record<string, unknown> = {
    method: req.method,
    bodyType: typeof req.body,
    isBuffer: Buffer.isBuffer(req.body),
    bodyCtor: req.body && typeof req.body === 'object' ? (req.body as object).constructor?.name : null,
    bodyKeys:
      req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)
        ? Object.keys(req.body as object)
        : null,
    extensible: Object.isExtensible(req),
    contentType: req.headers['content-type'] ?? null
  }
  try {
    info.parsed = await readJsonBody(req)
  } catch (err) {
    info.readError = String(err)
  }
  sendJson(res, 200, info)
}
