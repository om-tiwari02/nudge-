import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
Object.assign(process.env, {
  NUDGE_MODE: 'live',
  SMTP_URL: 'smtps://example.invalid',
  MAIL_FROM: 'test@example.invalid',
  PUBLIC_ORIGIN: 'https://example.invalid',
  VERIFY_URL: 'https://example.invalid/verify',
  VERIFY_TOKEN: 'fixture',
  EMBEDDING_KEY: randomBytes(32).toString('base64'),
  FACE_THRESHOLD: '0.95',
  PRIVACY_CONTACT: 'test@example.invalid',
})
const { verify, protect } = await import('../identity.mjs')
const v = Array.from({ length: 64 }, () => 0.125)
test('live gate rejects missing, failed and underage provider results', async (t) => {
  const success = {
    age: 25,
    liveness: true,
    match: true,
    clearSingleFace: true,
    noSunglasses: true,
    embedding: v,
  }
  let response
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => response }))
  const call = () =>
    verify(Buffer.from('placeholder'), 'data:video/webm;base64,AAAA', { nonce: 'abc', motion: 'left' })
  for (const patch of [
    { age: 17 },
    { liveness: false },
    { match: false },
    { clearSingleFace: false },
    { noSunglasses: false },
    { embedding: null },
  ]) {
    response = { ...success, ...patch }
    await assert.rejects(call())
  }
  response = null
  await assert.rejects(call())
  response = success
  assert.deepEqual(await call(), v)
})
test('encrypted templates enforce uniqueness and preserve identity on edits', () => {
  const embedding = protect('a', v, [])
  const users = [{ id: 'a', embedding }]
  assert.equal(embedding.includes(Buffer.from(JSON.stringify(v))), false)
  assert.throws(() => protect('b', v, users), /already registered/)
  assert.doesNotThrow(() => protect('a', v, users))
  assert.throws(
    () =>
      protect(
        'a',
        v.map((n) => -n),
        users,
      ),
    /match/,
  )
  assert.doesNotThrow(() =>
    protect(
      'b',
      v.map((n) => -n),
      users,
    ),
  )
})
