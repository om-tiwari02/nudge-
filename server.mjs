import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { randomInt, randomBytes, createHash } from 'node:crypto'
import nodemailer from 'nodemailer'
import { demo, requireThat as check, cleanImage, verify, protect } from './identity.mjs'
import {
  get,
  all,
  run,
  uid,
  transaction,
  DAY,
  pair,
  seed,
  ageDate,
  nextChange,
  member,
  card,
  full,
  relation,
  isFriend,
  posts,
  storyImage,
  daily,
  shown,
  discover,
  state,
  presence,
  active,
  setCell,
} from './store.mjs'
if (process.argv.includes('--dev')) await import('./build.mjs')

const mail = process.env.SMTP_URL && nodemailer.createTransport(process.env.SMTP_URL)
const codes = new Map(),
  streams = new Map(),
  challenges = new Map(),
  limits = new Map()
const port = Number(process.env.PORT || 5173)
const origin = process.env.PUBLIC_ORIGIN
const hash = (t) => createHash('sha256').update(t).digest('hex')
const user = (id) =>
  get(
    'SELECT id,email,username,name,bio,avatar,kind,duration,theme,ghost,notify,refreshed,refreshes,changed,banned FROM users WHERE id=?',
    id,
  )
const describe = (data) => ({ demo, contact: process.env.PRIVACY_CONTACT, now: Date.now(), ...data })
function publish(id) {
  for (const [res, who] of streams) if (who === id) res.write('data: update\n\n')
}
function notifyArea() {
  for (const id of new Set(streams.values())) if (active(id)) publish(id)
}
function publishToFriends(id) {
  const connections = all(
    "SELECT sender,receiver FROM links WHERE status='friends' AND (sender=? OR receiver=?)",
    id,
    id,
  )
  for (const link of connections) publish(link.sender === id ? link.receiver : link.sender)
}
setInterval(() => {
  for (const [res] of streams) res.write(': ping\n\n')
  for (const map of [codes, challenges, limits])
    for (const [key, v] of map) if (v.expires < Date.now()) map.delete(key)
  run('DELETE FROM sessions WHERE expires<?', Date.now())
  run('DELETE FROM seen WHERE stamp<?', Date.now() - DAY)
  run('DELETE FROM stories WHERE stamp<=?', Date.now() - DAY)
  run(
    "DELETE FROM users WHERE (kind='guest' OR username IS NULL) AND NOT EXISTS(SELECT 1 FROM sessions WHERE user=users.id)",
  )
}, 30000).unref()
setInterval(() => {
  for (const [id, p] of presence)
    if (p.until <= Date.now()) {
      presence.delete(id)
      publish(id)
      notifyArea()
    }
}, 1000).unref()
function login(res, id) {
  const token = randomBytes(32).toString('hex')
  run('INSERT INTO sessions VALUES(?,?,?)', hash(token), id, Date.now() + DAY * 14)
  res.setHeader(
    'Set-Cookie',
    'nudge=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=1209600' + (demo ? '' : '; Secure'),
  )
}
function text(v, max, min = 1) {
  check(
    typeof v === 'string' && v.trim().length >= min && v.trim().length <= max,
    'Enter between ' + min + ' and ' + max + ' characters.',
  )
  return v.trim()
}
function flagged(s) {
  return /\b(fuck\w*|bitch\w*|asshole|slut|whore|nudes?|chutiya|madarchod|bhenchod|bhosdi\w*|gandu|randi)\b|चूतिया|मादरचोद/i.test(
    s.normalize('NFKC'),
  )
}
function available(u) {
  check(u && !u.banned, 'Sign in to continue.', 401)
}
function readState(u) {
  if (!u) return { welcome: true }
  if (u.banned) return { banned: true }
  if (!u.username) return { setup: true }
  return state(u)
}
function removeAccount(u) {
  presence.delete(u.id)
  challenges.delete(u.id)
  codes.delete(u.email)
  const others = all('SELECT sender,receiver FROM links WHERE sender=? OR receiver=?', u.id, u.id)
  run('DELETE FROM users WHERE id=?', u.id)
  for (const link of others) publish(link.sender === u.id ? link.receiver : link.sender)
  publish(u.id)
  notifyArea()
}

async function action(b, u, session, res, ip) {
  const a = b.action,
    now = Date.now()
  if (a === 'init') return readState(u)
  if (a === 'demo') {
    check(demo && !u)
    const id = uid()
    transaction(() => {
      run(
        "INSERT INTO users(id,email,kind,username,name,bio,avatar) VALUES(?,?,'guest',?,?,?,?)",
        id,
        id + '@nudge.invalid',
        'diya_' + id.slice(0, 4),
        'Diya Sharma',
        'Long walks, little bookshops and masala chai.',
        '/p14.webp',
      )
      seed(id)
      login(res, id)
    })
    return state(user(id))
  }
  if (a === 'otp' || a === 'login') {
    check(!u, 'Sign out before changing accounts.')
    const email = text(b.email, 254).toLowerCase()
    check(
      /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) && !email.endsWith('.invalid'),
      'Enter a valid email address.',
    )
    const record = codes.get(email)
    if (a === 'otp') {
      check(!record || now >= record.sent + 30000, 'Wait 30 seconds before resending.')
      const rate = limits.get(ip) || { n: 0, expires: now + 600000 }
      limits.set(ip, rate)
      check(++rate.n <= 20, 'Too many code requests. Try again in 10 minutes.', 429)
      const code = String(randomInt(100000, 1000000))
      codes.set(email, { code, sent: now, expires: now + 300000, attempts: 0 })
      if (!demo) {
        try {
          await mail.sendMail({
            from: process.env.MAIL_FROM,
            to: email,
            subject: 'Your Nudge login code',
            text: 'Use ' + code + ' to sign in to Nudge. It expires in five minutes.',
          })
        } catch {
          codes.delete(email)
          check(false, 'Email delivery failed. Please try again later.', 503)
        }
      }
      return { preview: demo ? code : null, resend: now + 30000 }
    }
    check(
      record && record.expires > now && ++record.attempts <= 5 && b.code === record.code,
      'Incorrect or expired code. Check the code or request another.',
    )
    codes.delete(email)
    const id = get('SELECT id FROM users WHERE email=?', email)?.id || uid()
    run('INSERT OR IGNORE INTO users(id,email) VALUES(?,?)', id, email)
    login(res, id)
    return readState(user(id))
  }
  if (a === 'logout' || a === 'delete') {
    if (u) {
      presence.delete(u.id)
      if (a === 'delete' || u.kind === 'guest') removeAccount(u)
      else {
        run('DELETE FROM sessions WHERE token=?', session)
        publish(u.id)
        notifyArea()
      }
    }
    res.setHeader(
      'Set-Cookie',
      'nudge=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict' + (demo ? '' : '; Secure'),
    )
    return { welcome: true }
  }
  available(u)
  const id = u.id
  if (a === 'challenge') {
    if (!u.username) {
      ageDate(b.dob)
      check(b.consent === true && b.adult === true, 'Confirm your age and privacy choices.')
    }
    const challenge = { motion: randomInt(2) ? 'left' : 'right', nonce: uid() }
    challenges.set(id, { challenge, expires: now + 300000, dob: b.dob })
    return { challenge }
  }
  if (a === 'profile') {
    const username = text(b.username, 20, 2),
      name = text(b.name, 60, 2),
      bio = text(b.bio, 180, 0)
    check(/^[A-Za-z0-9._]+$/.test(username), 'Use letters, numbers, dots and underscores.')
    const setup = !u.username
    let photo, embedding
    if (setup || b.photo) {
      const record = challenges.get(id)
      check(
        record && record.expires > now && record.challenge.nonce === b.nonce,
        'Restart verification to get a new prompt.',
      )
      if (setup) {
        ageDate(b.dob)
        check(b.dob === record.dob && b.consent === true && b.adult === true)
      }
      photo = await cleanImage(b.photo)
      const vector = await verify(photo, b.clip, record.challenge)
      check(record === challenges.get(id), 'Request a fresh verification.')
      embedding = protect(id, vector, all('SELECT id,embedding FROM users WHERE embedding IS NOT NULL'))
    }
    const latest = user(id)
    available(latest)
    check(!!latest.username === !!u.username)
    check(
      !get('SELECT 1 FROM users WHERE username=? AND id<>?', username, id),
      'That username is already taken.',
    )
    const change = !setup && name !== latest.name
    check(
      !change || nextChange(latest.changed) <= now,
      'You can change your real name once every six months.',
    )
    transaction(() => {
      if (photo)
        run(
          'UPDATE users SET photo=?,avatar=?,embedding=? WHERE id=?',
          photo,
          '/avatar/' + id + '?v=' + uid(),
          embedding,
          id,
        )
      run(
        'UPDATE users SET username=?,name=?,bio=?,changed=? WHERE id=?',
        username,
        name,
        bio,
        change ? now : latest.changed,
        id,
      )
      if (setup) run('UPDATE users SET dob=?,consent=? WHERE id=?', b.dob, now, id)
    })
    challenges.delete(id)
    publish(id)
    notifyArea()
    return state(user(id))
  }
  check(u.username, 'Finish setting up your profile.')
  if (a === 'story') {
    const body = text(b.body, 280, 0)
    check(body || b.image, 'Write something or choose a photo.')
    const img = b.image ? await cleanImage(b.image) : null
    available(user(id))
    run('INSERT INTO stories VALUES(?,?,?,?,?)', uid(), id, body, img, Date.now())
    publishToFriends(id)
  } else if (a === 'removeStory') {
    const result = run('DELETE FROM stories WHERE user=? AND id=?', id, text(b.story, 64))
    check(result.changes, 'Story unavailable.', 403)
    publishToFriends(id)
  } else if (a === 'post') {
    const body = text(b.body, 700, 0)
    check(body || b.image, 'Write a post or add a photo.')
    const img = b.image ? await cleanImage(b.image) : null
    run('INSERT INTO posts VALUES(?,?,?,?,?)', uid(), id, body, img, now)
  } else if (a === 'removePost') run('DELETE FROM posts WHERE user=? AND id=?', id, text(b.post, 64))
  else if (a === 'settings') {
    check(['system', 'dark', 'light'].includes(b.theme) && [15, 30, 60].includes(b.duration))
    run(
      'UPDATE users SET theme=?,duration=?,ghost=?,notify=? WHERE id=?',
      b.theme,
      b.duration,
      +!!b.ghost,
      +!!b.notify,
      id,
    )
    if (b.ghost) {
      presence.delete(id)
      notifyArea()
    }
  } else if (a === 'visible' || a === 'cell') {
    const was = active(id)
    try {
      setCell(u, { lat: b.lat, lng: b.lng, minutes: a === 'visible' ? b.minutes : null })
    } finally {
      if (!was || !active(id) || was.lat !== active(id)?.lat || was.lng !== active(id)?.lng) notifyArea()
    }
    if (!was && !demo) run('UPDATE users SET refreshed=0 WHERE id=? AND refreshes=0', id)
  } else if (a === 'hide') {
    presence.delete(id)
    notifyArea()
  } else if (a === 'refresh') {
    discover(u, true)
  } else {
    const target = text(b.target, 64),
      v = member(target)
    check(v && target !== id, 'This profile is no longer available.')
    const k = pair(id, target),
      link = relation(id, target)
    if (a === 'preview') {
      const received = link?.status === 'pending' && link.receiver === id
      check(received || shown(u, v), 'This profile is no longer available.', 403)
      return { ...card(v), bio: v.bio }
    }
    if (a === 'request') {
      check(!link && shown(u, v), 'This person is no longer available.')
      const intro = text(b.body, 140)
      check(daily(id) > 0, 'You’ve sent all 10 nudges for today.')
      run("INSERT INTO links VALUES(?,?,?,'pending',?,?,?)", k, id, target, intro, now, +flagged(intro))
    } else if (a === 'accept' || a === 'reject') {
      check(link?.status === 'pending' && link.receiver === id)
      transaction(() => {
        run('UPDATE links SET status=?,intro=NULL WHERE k=?', a === 'accept' ? 'friends' : 'closed', k)
        if (a === 'accept')
          run(
            'INSERT INTO messages(sender,receiver,body,stamp,unread) VALUES(?,?,?,?,0)',
            target,
            id,
            link.intro,
            link.created,
          )
      })
    } else if (a === 'unblock') {
      run('DELETE FROM blocks WHERE user=? AND target=?', id, target)
    } else if (a === 'block' || a === 'report') {
      check((link && ['friends', 'pending'].includes(link.status)) || shown(u, v))
      transaction(() => {
        if (a === 'report') {
          run('INSERT OR IGNORE INTO reports VALUES(?,?,?,?)', id, target, text(b.reason, 300), now)
          if (
            get('SELECT count(*) AS n FROM reports WHERE target=?', target).n >= 3 &&
            v.kind !== 'sample'
          ) {
            run('UPDATE users SET banned=1 WHERE id=?', target)
            presence.delete(target)
            notifyArea()
          }
        }
        run('INSERT OR IGNORE INTO blocks VALUES(?,?)', id, target)
        run(
          "INSERT INTO links VALUES(?,?,?,'closed',NULL,0,0) ON CONFLICT(k) DO UPDATE SET status='closed',intro=NULL",
          k,
          id,
          target,
        )
      })
    } else {
      check(isFriend(id, target), 'Only friends can access this.', 403)
      if (a === 'friend') return { ...full(v), posts: posts(target) }
      if (a === 'chat') {
        run('UPDATE messages SET unread=0 WHERE sender=? AND receiver=? AND unread=1', target, id)
        return {
          messages: all(
            'SELECT id,sender,body,stamp FROM messages WHERE (sender=? AND receiver=?) OR (sender=? AND receiver=?) ORDER BY id',
            id,
            target,
            target,
            id,
          ),
        }
      }
      if (a === 'message')
        run(
          'INSERT INTO messages(sender,receiver,body,stamp) VALUES(?,?,?,?)',
          id,
          target,
          text(b.body, 2000),
          now,
        )
      else if (a === 'unfriend') run("UPDATE links SET status='closed' WHERE k=?", k)
      else check(false)
    }
    if (a !== 'reject') publish(target)
  }
  publish(id)
  return state(user(id))
}

const mime = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
}
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'",
  )
  try {
    const path = req.url.split('?')[0]
    if (demo)
      check(
        ['localhost:' + port, '127.0.0.1:' + port].includes(req.headers.host),
        'Local preview only.',
        403,
      )
    if (
      req.method === 'GET' &&
      (/^\/(p\d+\.webp|sky\.webp|nudge\.svg|index\.html|dm\.woff2|app\.(js|css))$/.test(path) ||
        path === '/')
    ) {
      const file = path === '/' ? '/index.html' : path
      const data = readFileSync((/^\/(app\.|dm\.)/.test(file) ? 'dist' : 'public') + file)
      res.setHeader('Content-Type', mime[file.split('.').pop()])
      if (file.endsWith('webp') || file.endsWith('woff2'))
        res.setHeader('Cache-Control', 'public,max-age=86400')
      return res.end(data)
    }
    const token = hash(req.headers.cookie?.match(/(?:^|; )nudge=([a-f0-9]{64})/)?.[1] || '')
    const session = get('SELECT user FROM sessions WHERE token=? AND expires>?', token, Date.now())
    const u = session ? user(session.user) : null
    if (req.method === 'GET' && path === '/events') {
      available(u)
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
      streams.set(res, u.id)
      res.write(': ready\n\n')
      res.on('close', () => streams.delete(res))
      return
    }
    if (req.method === 'GET' && /^\/(avatar|image|story)\/[a-z\d-]+$/.test(path)) {
      available(u)
      const [, type, id] = path.split('/')
      let img
      if (type === 'story') {
        img = storyImage(u.id, id)
      } else if (type === 'avatar') {
        const v = member(id),
          l = relation(id, u.id)
        check(
          v &&
            (id === u.id ||
              l?.status === 'friends' ||
              (l?.status === 'pending' && l.receiver === u.id) ||
              shown(u, v) ||
              get('SELECT 1 FROM blocks WHERE user=? AND target=?', u.id, id)),
          'Private photo.',
          403,
        )
        img = get('SELECT photo FROM users WHERE id=?', id)?.photo
      } else {
        const post = get('SELECT user,image FROM posts WHERE id=?', id)
        check(post && (post.user === u.id || isFriend(post.user, u.id)), 'Private post.', 403)
        img = post.image
      }
      check(img)
      res.setHeader('Content-Type', 'image/webp')
      return res.end(img)
    }
    check(
      req.method === 'POST' && path === '/api' && req.headers['content-type'] === 'application/json',
      'Unavailable.',
      404,
    )
    check(req.headers.origin === (demo ? 'http://' + req.headers.host : origin), 'Invalid origin.', 403)
    let size = 0,
      parts = []
    for await (const chunk of req) {
      size += chunk.length
      check(size < 14000000, 'File too large.', 413)
      parts.push(chunk)
    }
    const data = JSON.parse(Buffer.concat(parts).toString())
    const result = await action(data, u && user(u.id), token, res, req.socket.remoteAddress)
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(describe(result)))
  } catch (e) {
    if (!e.status) console.error(e.code || e.name)
    res.writeHead(e.status || 500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: e.status ? e.message : 'Something went wrong. Try again.' }))
  }
})
server.listen(port, '127.0.0.1', () =>
  console.log('Nudge ' + (demo ? 'local preview' : 'live') + ' http://127.0.0.1:' + port),
)
