import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import sharp from 'sharp'

export const demo = (process.env.NUDGE_MODE || 'demo') === 'demo'
const env = process.env
const key = Buffer.from(env.EMBEDDING_KEY || '', 'base64')
const threshold = Number(env.FACE_THRESHOLD)

if (
  !demo &&
  (env.NUDGE_MODE !== 'live' ||
    !env.SMTP_URL ||
    !env.MAIL_FROM ||
    !env.PUBLIC_ORIGIN?.startsWith('https://') ||
    !env.VERIFY_URL?.startsWith('https://') ||
    !env.VERIFY_TOKEN ||
    key.length !== 32 ||
    !(threshold > 0 && threshold < 1) ||
    !env.PRIVACY_CONTACT)
) {
  throw Error('Incomplete live configuration. Check .env.example.')
}
export function requireThat(condition, message = 'That action is unavailable.', status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}

export async function cleanImage(data) {
  requireThat(
    typeof data === 'string' &&
      data.length < 3200000 &&
      /^data:image\/(webp|jpeg|png);base64,/.test(data),
    'Choose a smaller JPG, PNG or WebP image.',
  )
  try {
    const image = sharp(Buffer.from(data.split(',')[1], 'base64'), { limitInputPixels: 25000000 })
    const meta = await image.metadata()
    requireThat(['jpeg', 'webp', 'png'].includes(meta.format) && meta.width >= 128 && meta.height >= 128)
    return await image
      .rotate()
      .resize(1100, 1100, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer()
  } catch {
    requireThat(false, 'Choose a clear image at least 128 pixels wide and tall.')
  }
}

// The trusted verifier processes the live clip in memory and returns a normalized
// model vector. Never accept client scores or client-generated embeddings.
export async function verify(photo, clip, challenge) {
  if (demo) return null
  requireThat(
    typeof clip === 'string' && /^data:video\/(webm|mp4)[^,]*;base64,/.test(clip),
    'Record a live video to continue.',
  )
  let result
  try {
    const res = await fetch(env.VERIFY_URL, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.VERIFY_TOKEN },
      body: JSON.stringify({ photo: photo.toString('base64'), clip, challenge }),
    })
    if (res.ok) result = await res.json()
  } catch {}
  requireThat(result, 'Face verification could not connect. Please retry.', 503)
  const { age, liveness, match, clearSingleFace, noSunglasses, embedding: v } = result
  requireThat(
    liveness === true && match === true && clearSingleFace === true && noSunglasses === true,
    'We could not verify your face. Use a clear solo photo and follow the motion prompt.',
  )
  requireThat(Number.isFinite(age) && age >= 18, 'You must be verified as 18 or older.')
  requireThat(
    Array.isArray(v) &&
      v.length >= 32 &&
      v.length <= 4096 &&
      v.every(Number.isFinite) &&
      Math.abs(Math.hypot(...v) - 1) < 0.001,
    'Invalid verification result.',
  )
  return v
}

function decrypt(id, blob) {
  const data = Buffer.from(blob)
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
  cipher.setAAD(Buffer.from(id))
  cipher.setAuthTag(data.subarray(12, 28))
  return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString())
}

export function protect(id, v, accounts) {
  if (demo) return null
  for (const account of accounts) {
    const other = decrypt(account.id, account.embedding)
    requireThat(other.length === v.length, 'Face model mismatch.', 503)
    const similar = v.reduce((total, x, i) => total + x * other[i], 0) >= threshold
    if (account.id === id) requireThat(similar, 'Your new photo must match your verified face.')
    else requireThat(!similar, 'This face is already registered.')
  }
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(id))
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(v)), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted])
}
