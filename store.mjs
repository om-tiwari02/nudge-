import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { demo, requireThat as check } from './identity.mjs'

mkdirSync('data', { recursive: true })
const db = new DatabaseSync(process.env.DB_FILE || (demo ? 'data/preview.sqlite' : 'data/live.sqlite'))
export const get = (sql, ...args) => db.prepare(sql).get(...args)
export const all = (sql, ...args) => db.prepare(sql).all(...args)
export const run = (sql, ...args) => db.prepare(sql).run(...args)
export const uid = randomUUID
export const DAY = 86400000
export const dayStart = () => Math.floor((Date.now() + 19800000) / DAY) * DAY - 19800000
export const pair = (a, b) => [a, b].sort().join(':')
export function transaction(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const value = fn()
    db.exec('COMMIT')
    return value
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
const firstStorySetup = demo && !get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='stories'")
db.exec(`
PRAGMA foreign_keys=ON;
PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS users(
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, kind TEXT DEFAULT 'member', dob TEXT, consent INTEGER,
 username TEXT COLLATE NOCASE UNIQUE, name TEXT, bio TEXT, photo BLOB, avatar TEXT, embedding BLOB,
 changed INTEGER DEFAULT 0, banned INTEGER DEFAULT 0, duration INTEGER DEFAULT 30, theme TEXT DEFAULT 'system',
 ghost INTEGER DEFAULT 0, notify INTEGER DEFAULT 0, refreshed INTEGER DEFAULT 0, refreshes INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user TEXT REFERENCES users ON DELETE CASCADE,expires INTEGER);
CREATE TABLE IF NOT EXISTS links(k TEXT PRIMARY KEY, sender TEXT REFERENCES users ON DELETE CASCADE,
 receiver TEXT REFERENCES users ON DELETE CASCADE, status TEXT, intro TEXT, created INTEGER, flagged INTEGER);
CREATE TABLE IF NOT EXISTS seen(viewer TEXT REFERENCES users ON DELETE CASCADE, target TEXT REFERENCES users ON DELETE CASCADE,
 stamp INTEGER, current INTEGER, PRIMARY KEY(viewer,target));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, sender TEXT REFERENCES users ON DELETE CASCADE,
 receiver TEXT REFERENCES users ON DELETE CASCADE, body TEXT, stamp INTEGER, unread INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY,user TEXT REFERENCES users ON DELETE CASCADE, body TEXT, image BLOB, stamp INTEGER);
CREATE TABLE IF NOT EXISTS stories(
  id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
  body TEXT NOT NULL, image BLOB, stamp INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS story_author ON stories(user,stamp);
CREATE INDEX IF NOT EXISTS story_expiry ON stories(stamp);
CREATE TABLE IF NOT EXISTS blocks(user TEXT REFERENCES users ON DELETE CASCADE, target TEXT REFERENCES users ON DELETE CASCADE,PRIMARY KEY(user,target));
CREATE TABLE IF NOT EXISTS reports(user TEXT REFERENCES users ON DELETE CASCADE, target TEXT REFERENCES users ON DELETE CASCADE,reason TEXT,stamp INTEGER,PRIMARY KEY(user,target));
CREATE INDEX IF NOT EXISTS inbox ON messages(receiver,sender,id);
CREATE INDEX IF NOT EXISTS friends ON links(receiver,status);
CREATE INDEX IF NOT EXISTS outbox ON links(sender,created);
`)
const people = [
  [
    'ananya',
    'Ananya Rao',
    'I sketch people at cafés and always order the same coffee ☕ Tell me your favourite spot.',
  ],
  [
    'kabir.jpg',
    'Kabir Shah',
    'Street photography on film. Currently looking for a good place to catch the sunset.',
  ],
  [
    'meera',
    'Meera Joshi',
    'Paperback collector 📚 What’s a book you wish you could read for the first time again?',
  ],
  ['arjun', 'Arjun Das', 'Weekend hikes, long playlists and chai breaks in between.'],
  ['ishita', 'Ishita Roy', 'Learning pottery. My first mug turned into a very cute plant pot 🌱'],
  ['dev', 'Dev Mehta', 'I play cricket on Sundays and make playlists for the walk home.'],
  ['riya', 'Riya Anand', 'Small gigs and big breakfasts. Always looking for new indie bands.'],
  ['sid.reads', 'Siddharth Iyer', 'Ask me about the three books I’m reading at once.'],
  ['tara', 'Tara Singh', 'Love old buildings, handwritten letters and slow train rides.'],
  ['yash', 'Yash Jain', 'Badminton after work. Happy to trade street food recommendations!'],
  [
    'noor',
    'Noor Khan',
    'Usually found with a book and an iced latte.',
    'Finished my third book this month. Looking for a good mystery next!',
  ],
  [
    'rohan',
    'Rohan Verma',
    'Evening walks, photography and street food.',
    'Found the best momos in the neighbourhood today.',
  ],
  [
    'aashi',
    'Aashi Kapoor',
    'Design student. Always up for live music 🎧',
    'Finally learning to play the ukulele!',
  ],
  [
    'neil',
    'Neil Kumar',
    'Weekend cyclist and coffee enthusiast.',
    'A slow Sunday ride and a very good filter coffee.',
  ],
]
if (demo)
  people.forEach(([username, name, bio, post], i) => {
    const id = 'sample-' + i
    if (get('SELECT id FROM users WHERE id=?', id)) {
      run("UPDATE users SET bio=? WHERE id=? AND kind='sample' AND COALESCE(bio,'')=''", bio, id)
      return
    }
    run(
      "INSERT INTO users(id,email,kind,username,name,bio,avatar) VALUES(?,?,'sample',?,?,?,?)",
      id,
      id + '@nudge.invalid',
      username,
      name,
      bio || '',
      '/p' + i + '.webp',
    )
    if (post) run('INSERT INTO posts VALUES(?,?,?,NULL,?)', uid(), id, post, Date.now() - DAY)
  })
// A single demo friend has a story. Never renew it on a server restart.
if (firstStorySetup) {
  run(
    'INSERT INTO stories VALUES(?,?,?,NULL,?)',
    uid(),
    'sample-12',
    'First ukulele song down! 🎶 What should I learn next?',
    Date.now(),
  )
}
export function seed(id) {
  for (const [i, intro] of [
    'Hey! Know any good cafés around here? ☕',
    'Hi! Are you heading to the open mic too?',
    'Want to join us for the gig?',
    'Coffee this weekend?',
  ].entries()) {
    const from = 'sample-' + (10 + i),
      t = Date.now() - (i + 1) * 600000
    run(
      'INSERT INTO links VALUES(?,?,?,?,?,?,0)',
      pair(from, id),
      from,
      id,
      i < 2 ? 'pending' : 'friends',
      intro,
      t,
    )
    if (i >= 2)
      run(
        'INSERT INTO messages(sender,receiver,body,stamp,unread) VALUES(?,?,?,?,?)',
        from,
        id,
        intro,
        t,
        i === 2 ? 1 : 0,
      )
  }
}
export const fields = 'id,kind,username,name,bio,avatar,banned'
export const member = (id) =>
  get('SELECT ' + fields + ' FROM users WHERE id=? AND banned=0 AND username IS NOT NULL', id)
export const relation = (a, b) => get('SELECT * FROM links WHERE k=?', pair(a, b))
export const isFriend = (a, b) => relation(a, b)?.status === 'friends'
export const card = ({ id, username, avatar }) => ({ id, username, avatar })
export const full = (u) => ({ ...card(u), name: u.name, bio: u.bio })
export const daily = (id) =>
  10 - get('SELECT count(*) AS n FROM links WHERE sender=? AND created>=?', id, dayStart()).n
export const refreshLeft = (u) => 10 - (u.refreshed >= dayStart() ? u.refreshes : 0)
export const posts = (id) =>
  all('SELECT id,body,stamp,image IS NOT NULL AS image FROM posts WHERE user=? ORDER BY stamp DESC', id)
export const stories = (id) =>
  all(
    'SELECT id,body,stamp,image IS NOT NULL AS image FROM stories WHERE user=? AND stamp>? ORDER BY stamp,rowid',
    id,
    Date.now() - DAY,
  )
export function storyImage(viewer, id) {
  const story = get('SELECT user,image FROM stories WHERE id=? AND stamp>?', id, Date.now() - DAY)
  check(
    story?.image && member(story.user) && (story.user === viewer || isFriend(viewer, story.user)),
    'Story unavailable.',
    403,
  )
  return story.image
}
export function ageDate(dob) {
  const d = new Date(dob)
  check(
    typeof dob === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(dob) &&
      !isNaN(d) &&
      d.toISOString().startsWith(dob) &&
      d.getUTCFullYear() >= 1900,
    'Enter a valid date of birth.',
  )
  d.setUTCFullYear(d.getUTCFullYear() + 18)
  check(d.getTime() <= Date.now() + 19800000, 'Nudge is for people aged 18 and over.')
}
export function nextChange(t) {
  if (!t) return 0
  const date = new Date(t),
    day = date.getUTCDate()
  date.setUTCMonth(date.getUTCMonth() + 7, 0)
  date.setUTCDate(Math.min(day, date.getUTCDate()))
  return date.getTime()
}

// Only the latest coarse cell exists, in process memory. Never stored in SQLite.
export const presence = new Map()
export function active(id) {
  const p = presence.get(id)
  if (p?.until > Date.now()) return p
  presence.delete(id)
}
function distance(a, b) {
  const rad = Math.PI / 180
  return Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(((a.lat + b.lat) * rad) / 2)) * 111195
}
export function setCell(user, b) {
  const old = active(user.id)
  const { lat, lng, minutes } = b
  check(!user.ghost, 'Turn off the ghost mode lock in Settings first.')
  check(
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180,
    'Allow location to become visible.',
  )
  const cell = {
    lat: Math.round(lat * 2000) / 2000,
    lng: Math.round(lng * 2000) / 2000,
    time: Date.now(),
  }
  if (old && distance(cell, old) > 250 + (60 * (Date.now() - old.time)) / 1000) {
    presence.delete(user.id)
    check(false, 'Location changed too quickly. Visibility paused.')
  }
  if (minutes == null) check(old, 'Your visibility session ended.')
  else check([15, 30, 60].includes(minutes))
  presence.set(user.id, { ...cell, until: minutes == null ? old.until : Date.now() + minutes * 60000 })
}
function close(u, v) {
  if (!v || u.id === v.id) return false
  if (demo && v.kind === 'sample') return true
  if (u.kind === 'guest' || v.kind === 'guest') return false
  const a = active(u.id),
    b = active(v.id)
  return Boolean(a && b && distance(a, b) <= 250)
}
export function eligible(u, v) {
  return close(u, v) && !relation(u.id, v.id)
}
export function shown(u, v) {
  return (
    eligible(u, v) &&
    !!get(
      'SELECT 1 FROM seen WHERE viewer=? AND target=? AND current=1 AND stamp>?',
      u.id,
      v.id,
      Date.now() - DAY,
    )
  )
}
function vicinity(u) {
  const records = all(
    'SELECT target,current,stamp FROM seen WHERE viewer=? AND stamp>? ORDER BY rowid',
    u.id,
    Date.now() - DAY,
  )
  const recent = new Set(records.map((x) => x.target))
  const batch = records
    .filter((x) => x.current)
    .map((x) => member(x.target))
    .filter((v) => eligible(u, v))
  const possible = active(u.id) ? [...presence.keys()] : []
  if (demo) possible.push(...people.map((_, i) => 'sample-' + i))
  const nearby = possible.map(member).filter((v) => eligible(u, v))
  return { batch, available: nearby.filter((v) => !recent.has(v.id)), count: nearby.length }
}
export function discover(u, refresh = false) {
  const { batch, available, count } = vicinity(u)
  let selected = batch
  if (refresh || (!batch.length && (!u.refreshed || u.notify || u.refreshed < Date.now() - DAY))) {
    if (refresh) {
      check(refreshLeft(u) > 0, 'No refreshes left today.')
      check(u.refreshed + 30000 <= Date.now(), 'Wait 30 seconds between refreshes.')
      run('UPDATE users SET refreshed=?,refreshes=? WHERE id=?', Date.now(), 11 - refreshLeft(u), u.id)
    }
    selected = available.slice(0, 5)
    run('UPDATE seen SET current=0 WHERE viewer=?', u.id)
    for (const v of selected) run('INSERT OR REPLACE INTO seen VALUES(?,?,?,1)', u.id, v.id, Date.now())
  }
  return { nearby: selected.map(card), count }
}
export function state(u) {
  const incoming = [],
    friends = [],
    blocked = []
  for (const r of all(
    "SELECT * FROM links WHERE (receiver=? OR sender=?) AND status IN ('pending','friends') ORDER BY created DESC",
    u.id,
    u.id,
  )) {
    const v = member(r.sender === u.id ? r.receiver : r.sender)
    if (!v) continue
    if (r.status === 'friends') {
      const last = get(
        'SELECT body,stamp FROM messages WHERE (sender=? AND receiver=?) OR (sender=? AND receiver=?) ORDER BY id DESC LIMIT 1',
        u.id,
        v.id,
        v.id,
        u.id,
      )
      const unread = get(
        'SELECT count(*) AS n FROM messages WHERE receiver=? AND sender=? AND unread=1',
        u.id,
        v.id,
      ).n
      friends.push({ ...full(v), last, unread, stories: stories(v.id) })
    } else if (r.receiver === u.id)
      incoming.push({ ...card(v), intro: r.intro, flagged: r.flagged, created: r.created })
  }
  for (const { target } of all('SELECT target FROM blocks WHERE user=?', u.id)) {
    const v = member(target)
    if (v) blocked.push(card(v))
  }
  return {
    me: {
      ...full(u),
      duration: u.duration,
      theme: u.theme,
      guest: u.kind === 'guest',
      ghost: !!u.ghost,
      notify: !!u.notify,
      until: active(u.id)?.until || 0,
      nextChange: nextChange(u.changed),
      posts: posts(u.id),
      stories: stories(u.id),
    },
    ...discover(u),
    incoming,
    friends: friends.sort((a, b) => (b.last?.stamp || 0) - (a.last?.stamp || 0)),
    blocked,
    remaining: daily(u.id),
    refreshes: refreshLeft(u),
    cooldown: u.refreshed + 30000,
  }
}
