import { useEffect, useState, useRef, createContext, useContext } from 'react'
import {
  Compass,
  Inbox,
  Users,
  Bell,
  ChevronDown,
  SquarePlus,
  Grid3X3,
  Settings,
  LogOut,
  Eye,
  EyeOff,
  Clock3,
  Ghost,
  ShieldCheck,
  RefreshCw,
  MapPin,
  Ellipsis,
  Radio,
  Lock,
  MapPinOff,
  ArrowRight,
  Navigation,
  Check,
  ArrowLeft,
  MessageCircle,
  Send,
  Plus,
  Trash2,
  Flag,
  Ban,
  UserMinus,
  UserRoundPen,
  SunMoon,
  Shield,
  CircleHelp,
  Sparkles,
} from 'lucide-react'
import {
  Logo,
  Alert,
  Modal,
  IconButton,
  Row,
  Identity,
  Guide,
  Privacy,
  Verified,
  Upload,
  Avatar,
  stamp,
  time,
  api,
  useApp,
} from './ui'
import { Setup } from './account'
import { FriendStories } from './stories'

const Nav = createContext({})
const starters = [
  'Hey! What’s your go-to coffee order? ☕',
  'Hi! Do you take this route often?',
  'What song’s on repeat for you? 🎧',
  'Hey! I’m a little shy, but wanted to say hi 👋',
]
function Wave({ size = 19 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6.8 12.3 4 7.4a1.45 1.45 0 0 1 2.5-1.5l3.2 5.4-4-7a1.45 1.45 0 0 1 2.5-1.4l4 6.8-3-5.4a1.5 1.5 0 0 1 2.6-1.4l3.1 5.4-1.6-2.9a1.45 1.45 0 0 1 2.5-1.4l3.7 6.3c4.6 8.2-5.6 15.2-11.6 9.2l-5-5a1.65 1.65 0 0 1 2.2-2.4l3.6 2.6" />
      <path d="M12 17q-1.3-2.8 1.5-5M2 18q1 2.6 3.5 3.5M18.7 2a7 7 0 0 1 3.2 4" />
    </svg>
  )
}
const coarse = (pos) => ({
  lat: Math.round(pos.coords.latitude * 2000) / 2000,
  lng: Math.round(pos.coords.longitude * 2000) / 2000,
})
const locate = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(Error('Location is unavailable. Use HTTPS or localhost.'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(coarse(p)),
      () => reject(Error('Unable to get your location. Allow location in site settings and try again.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  })
function Dashboard() {
  const { data, now, commit, task, fail, error, say, sync, busy, logout } = useApp()
  const { me, incoming, friends } = data
  const [page, change] = useState('Nearby'),
    [modal, show] = useState(null),
    [drop, menu] = useState(''),
    [target, setTarget] = useState(null)
  const [duration, setDuration] = useState(me.duration)
  const unread = friends.filter((p) => p.unread)
  const [view, setView] = useState(null)
  const [profileFrom, setProfileFrom] = useState('Nearby')
  const friend = friends.find((x) => x.id === view)
  const incomingProfile = incoming.find((x) => x.id === view)
  const nearbyProfile = data.nearby.find((x) => x.id === view)
  const visibleProfile = friend || incomingProfile || nearbyProfile
  const previousScroll = useRef(0)
  const left = Math.max(0, Math.ceil((me.until - now) / 1000))
  function open(type, p) {
    fail('')
    menu('')
    if (p) setTarget(p)
    show(type)
  }
  function go(name, p) {
    open(null)
    if (name === 'Profile') {
      if (page !== 'Profile') setProfileFrom(page)
      previousScroll.current = window.scrollY
    }
    setView(p?.id)
    change(name)
    window.scrollTo(0, 0)
  }
  function backFromProfile() {
    go(profileFrom, profileFrom === 'Chat' ? { id: view } : null)
    requestAnimationFrame(() => window.scrollTo(0, previousScroll.current))
  }
  function act(action, fields = {}, after, success) {
    return task(async () => {
      const result = await api(action, fields)
      commit(result)
      if (after) after(result)
      else open(null)
      if (success) say(success)
    })
  }
  function settings(patch, after) {
    const { duration, theme, ghost, notify } = me
    act('settings', { duration, theme, ghost, notify, ...patch }, after)
  }
  function toggle(name) {
    menu(drop === name ? '' : name)
  }
  useEffect(() => {
    const clear = (e) => {
      if (!e.target.closest('.drop')) menu('')
    }
    const esc = (e) => {
      if (e.key === 'Escape') menu('')
    }
    document.addEventListener('pointerdown', clear)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', clear)
      document.removeEventListener('keydown', esc)
    }
  }, [])
  useEffect(() => {
    setDuration(me.duration)
  }, [me.duration])
  useEffect(() => {
    if (!me.until || !navigator.geolocation) return
    let pending = false,
      unmounted = false
    const deny = async () => {
      if (unmounted) return
      try {
        commit(await api('hide'))
      } catch {
        sync()
      }
      fail('Visibility stopped. Please check your location permission and position.')
    }
    const id = navigator.geolocation.watchPosition(
      async (pos) => {
        if (pending || unmounted) return
        pending = true
        try {
          commit(await api('cell', coarse(pos)))
        } catch {
          deny()
        } finally {
          pending = false
        }
      },
      deny,
      { enableHighAccuracy: true, maximumAge: 20000, timeout: 60000 },
    )
    return () => {
      unmounted = true
      navigator.geolocation.clearWatch(id)
    }
  }, [me.until])
  useEffect(() => {
    if (page === 'Chat' && !friend) go('Friends')
    if (page === 'Profile' && !visibleProfile)
      go(['Chat', 'Profile'].includes(profileFrom) ? 'Friends' : profileFrom)
  }, [friend?.id, visibleProfile?.id, page, profileFrom])
  const signup = () => {
    localStorage.setItem('welcome', '1')
    logout()
  }
  return (
    <Nav.Provider
      value={{
        page,
        backFromProfile,
        drop,
        toggle,
        menu,
        modal,
        go,
        open,
        target,
        act,
        settings,
        duration,
        setDuration,
        left,
      }}
    >
      <NavigationBar active={page === 'Profile' ? profileFrom : page} unread={unread} signup={signup} />
      <div className="workspace">
        <main className={'wrap ' + (page !== 'Nearby' ? 'short' : '')}>
          {!modal && <Alert message={error} />}
          {page === 'Nearby' && <Nearby />}
          {page === 'Requests' && <Requests />}
          {page === 'Friends' && <Friends />}
          {page === 'Chat' && friend && <Chat person={friend} key={friend.id} />}
          {page === 'Profile' && visibleProfile && (
            <Profile
              person={visibleProfile}
              kind={friend ? 'friend' : incomingProfile ? 'incoming' : 'nearby'}
              key={view}
            />
          )}
          {page === 'My profile' && <Profile person={me} kind="self" />}
          {page === 'Settings' && <Preferences />}
          {data.demo && page !== 'Chat' && (
            <footer>
              Demo mode <span>·</span>{' '}
              {me.guest ? (
                <button onClick={signup}>
                  Sign up or log in <ArrowRight size={14} />
                </button>
              ) : (
                'Test accounts & simulated verification'
              )}
            </footer>
          )}
        </main>
      </div>
      {modal && (
        <Modal title={modal} key={modal} onClose={() => open(null)}>
          {modal === 'Notifications' && (
            <>
              {!incoming.length && !unread.length && <Empty title="All caught up" Icon={Bell} />}
              {incoming.map((p) => (
                <Row
                  key={p.id}
                  icon={Inbox}
                  title={'@' + p.username + ' sent you a nudge'}
                  detail={stamp(p.created)}
                  onClick={() => go('Profile', p)}
                />
              ))}
              {unread.map((p) => (
                <Row
                  key={p.id}
                  icon={MessageCircle}
                  title={p.name + ' sent a message'}
                  detail={p.last?.body}
                  onClick={() => go('Chat', p)}
                />
              ))}
            </>
          )}
          {modal === 'How it works' && <Guide />}
          {modal === 'Privacy policy' && <Privacy />}
          {modal === 'Location permission' && (
            <>
              <div className="symbol">
                <Navigation />
              </div>
              <h3>Be visible for {duration} minutes</h3>
              <p>
                Your device shares a rounded area while you’re visible. People nearby can see your photo,
                username and distance range, and open your bio. Your area is cleared when you hide.
              </p>
              {data.demo && (
                <div className="notice">
                  Demo profiles are fictional. Real location permission is still required.
                </div>
              )}
              <button
                className="primary wide"
                disabled={busy}
                onClick={() =>
                  task(async () => {
                    const coords = await locate()
                    commit(await api('visible', { ...coords, minutes: duration }))
                    open(null)
                    say('You’re visible for ' + duration + ' minutes')
                  })
                }
              >
                <MapPin />
                {busy ? 'Finding your area…' : 'Allow location & go visible'}
              </button>
            </>
          )}
          {modal === 'Ghost mode lock' && (
            <>
              <p>You’ve locked ghost mode in Settings. Turn off the lock to allow timed visibility.</p>
              <button
                className="primary wide"
                onClick={() => settings({ ghost: false }, () => open('Location permission'))}
              >
                Unlock & continue
              </button>
            </>
          )}
          {modal === 'Send a nudge' && <Compose />}
          {modal === 'Edit profile' && (
            <Setup
              edit
              finish={() => {
                open(null)
                say('Profile updated')
              }}
            />
          )}
          {modal === 'Card preview' && (
            <div className="preview">
              <Card p={me} preview />
              <p className="previewBio">{me.bio || 'No bio yet.'}</p>
              <p>People nearby can open your bio by tapping your card.</p>
            </div>
          )}
          {modal === 'Profile photo' && (
            <img className="expandedPhoto" src={target.avatar} alt={'@' + target.username} />
          )}
          {modal === 'Life post' && <PostDetail item={target} />}
          {modal === 'New life post' && <NewPost />}
          {modal === 'Add story' && <NewPost story />}
          {modal === 'Blocked accounts' && (
            <>
              {!data.blocked.length && <Empty title="No blocked accounts" Icon={ShieldCheck} />}
              {data.blocked.map((p) => (
                <div className="line listItem" key={p.id}>
                  <Identity p={p} />
                  <button
                    className="secondary"
                    onClick={() =>
                      act(
                        'unblock',
                        { target: p.id },
                        () => {},
                        'Block removed. The connection stays closed.',
                      )
                    }
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </>
          )}
          {modal === 'Safety options' && <Safety />}
          {['Block', 'Unfriend', 'Reject', 'Report', 'Delete account', 'Delete post'].includes(
            modal,
          ) && <Confirm />}
          {modal !== 'Edit profile' && <Alert message={error} />}
        </Modal>
      )}
    </Nav.Provider>
  )
}
export { Dashboard }

function NavigationBar({ active, unread, signup }) {
  const {
    data: { me, incoming },
  } = useApp()
  const { go, open } = useContext(Nav)
  const items = [
    ['Nearby', Compass],
    ['Requests', Inbox, incoming.length],
    ['New post', SquarePlus],
    ['Friends', Users, unread.length],
    ['Notifications', Bell, incoming.length + unread.length],
    ['My profile', null],
  ]
  const isActive = (label) => label === active || (active === 'Chat' && label === 'Friends')
  const notify = (
    <button className="bell" aria-label="Notifications" onClick={() => open('Notifications')}>
      <Bell size={23} />
      {(unread.length > 0 || incoming.length > 0) && <i />}
    </button>
  )
  return (
    <header className="rail">
      <button className="brand" onClick={() => go('Nearby')} aria-label="Nudge home">
        <Logo />
      </button>
      <div className="mobileActions">
        {notify}
        <IconButton label="Settings" onClick={() => go('Settings')}>
          <Settings />
        </IconButton>
      </div>
      <nav aria-label="Main">
        {items.map(([label, Icon, count]) => (
          <button
            key={label}
            aria-label={label}
            title={label}
            aria-current={isActive(label) ? 'page' : undefined}
            className={
              (isActive(label) ? 'active ' : '') + (label === 'Notifications' ? 'notifyTab' : '')
            }
            onClick={() =>
              label === 'New post'
                ? open('New life post')
                : label === 'Notifications'
                  ? open(label)
                  : go(label)
            }
          >
            {Icon ? (
              <Icon size={25} strokeWidth={isActive(label) ? 2.4 : 1.9} />
            ) : (
              <Avatar p={me} size={26} />
            )}
            <span className="navLabel">{label}</span>
            {count > 0 && <span className="count">{count}</span>}
          </button>
        ))}
      </nav>
      <div className="railEnd">
        <button
          onClick={() => go('Settings')}
          className={active === 'Settings' ? 'active' : ''}
          aria-label="Settings"
          title="Settings"
        >
          <Settings />
          <span className="navLabel">Settings</span>
        </button>
        <button
          onClick={signup}
          aria-label={me.guest ? 'Sign up or log in' : 'Sign out'}
          title={me.guest ? 'Sign up or log in' : 'Sign out'}
        >
          <LogOut />
          <span className="navLabel">{me.guest ? 'Sign up or log in' : 'Sign out'}</span>
        </button>
      </div>
    </header>
  )
}
function QuickList({ title, people }) {
  const { go } = useContext(Nav)
  const requests = title === 'Requests'
  if (!people.length) return null
  return (
    <section className="quick">
      <div className="line">
        <h3>{requests ? 'Nudge requests' : 'Friends'}</h3>
        <button className="textAction" onClick={() => go(title)}>
          See all
        </button>
      </div>
      {people.slice(0, 3).map((p) => (
        <div className="line quickUser" key={p.id}>
          <button
            className="profileLink"
            aria-label={'View @' + p.username}
            onClick={() => go('Profile', p)}
          >
            <Avatar p={p} size={44} />
            <span>
              <b>
                {p.username}
                <Verified />
              </b>
              <small>{requests ? 'Sent you a nudge' : p.last?.body || 'Say hello'}</small>
            </span>
          </button>
          {requests ? (
            <button className="textAction" onClick={() => go('Profile', p)}>
              View
            </button>
          ) : (
            <IconButton label={'Chat with ' + p.name} onClick={() => go('Chat', p)}>
              <MessageCircle size={20} />
              {!!p.unread && <i />}
            </IconButton>
          )}
        </div>
      ))}
    </section>
  )
}
function Nearby() {
  const { data, now, busy } = useApp()
  const { drop, toggle, menu, open, act, settings, duration, setDuration, left } = useContext(Nav)
  const { nearby, refreshes, cooldown, me, count } = data
  const wait = Math.max(0, Math.ceil((cooldown - now) / 1000))
  return (
    <>
      <div className="discover">
        <aside className="aside">
          <section className={'hero ' + (left ? 'live' : '')}>
            <div className="tag">
              {left ? (
                <>
                  <Radio />
                  Visible now
                </>
              ) : (
                <>
                  <Ghost />
                  Ghost mode
                </>
              )}
            </div>
            <h1>{left ? 'You’re visible' : 'You’re invisible'}</h1>
            <p>
              {left
                ? 'People nearby can discover your profile.'
                : 'Go visible to let people nearby discover you.'}
            </p>
            <div className="controls">
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  left
                    ? act('hide', {}, null, 'You’re back in ghost mode')
                    : open(me.ghost ? 'Ghost mode lock' : 'Location permission')
                }
              >
                {left ? (
                  <>
                    <EyeOff />
                    Hide me
                  </>
                ) : (
                  <>
                    <Eye />
                    Go visible
                  </>
                )}
              </button>
              {left ? (
                <span className="timer">
                  <Clock3 />
                  {time(left)}
                </span>
              ) : (
                <div className="drop">
                  <button
                    className="timer"
                    aria-label="Visibility duration"
                    aria-expanded={drop === 'time'}
                    onClick={() => toggle('time')}
                  >
                    <Clock3 />
                    {duration} min
                    <ChevronDown size={16} />
                  </button>
                  {drop === 'time' && (
                    <div className="popover">
                      {[15, 30, 60].map((n) => (
                        <button
                          key={n}
                          onClick={() => {
                            setDuration(n)
                            menu('')
                          }}
                        >
                          {n} min{n === duration && <Check />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
          <QuickList title="Requests" people={data.incoming} />
          <QuickList title="Friends" people={data.friends} />
          <div className="privacy">
            <ShieldCheck size={17} />
            Your exact location stays private.
            <button onClick={() => open('How it works')}>How it works</button>
          </div>
        </aside>
        <div className="feed">
          <div className="line sectionTitle">
            <h2>
              People nearby <span>{nearby.length}</span>
            </h2>
            <div className="refresh">
              <span>
                <Wave size={18} />
                {data.remaining} nudges left
              </span>
              <button
                className="secondary"
                title={refreshes + ' refreshes left today'}
                disabled={busy || wait > 0 || refreshes <= 0}
                onClick={() =>
                  act(
                    'refresh',
                    {},
                    null,
                    'Showing a fresh batch · ' + (refreshes - 1) + ' refreshes left',
                  )
                }
              >
                <RefreshCw size={17} />
                {!refreshes ? 'Limit reached' : wait ? wait + 's' : 'Refresh'}
              </button>
            </div>
          </div>
          {nearby.length ? (
            <div className="cards">
              {nearby.map((p) => (
                <Card p={p} key={p.id} />
              ))}
            </div>
          ) : (
            <div className="panel">
              <Empty
                Icon={MapPinOff}
                title={!me.until && !data.demo ? 'You’re in ghost mode' : 'No new faces nearby'}
                detail={
                  !me.until && !data.demo
                    ? 'Go visible to find people in your area.'
                    : count + ' people are active in this area. Check again later.'
                }
              />
              <button
                className="secondary center"
                onClick={() => {
                  if (!me.notify && window.Notification?.permission === 'default')
                    Notification.requestPermission().catch(() => {})
                  settings({ notify: !me.notify })
                }}
              >
                <Bell size={18} />
                {me.notify ? 'Nearby alerts on · Turn off' : 'Notify me when someone arrives'}
              </button>
              {me.notify && (
                <p className="center">Alerts work while this app is open and you’re visible.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
function Card({ p, preview }) {
  const { data } = useApp()
  const { open, go } = useContext(Nav)
  const Tag = preview ? 'div' : 'button'
  return (
    <article className="card">
      <Tag
        className="viewCard"
        {...(preview
          ? {}
          : { onClick: () => go('Profile', p), 'aria-label': 'View @' + p.username + ' profile' })}
      >
        <img className="portrait" alt={'@' + p.username} src={p.avatar} />
        <span className="caption">
          <span className="handle">
            <strong>{p.username}</strong>
            <Verified />
          </span>
          <span className="distance">
            <MapPin size={14} />
            ~200–250 m
          </span>
        </span>
      </Tag>
      {!preview && (
        <button
          className="more"
          aria-label={'Options for ' + p.username}
          onClick={() => open('Safety options', p)}
        >
          <Ellipsis size={19} />
        </button>
      )}
      <button
        className="nudge"
        title={'Nudge @' + p.username}
        disabled={preview || !data.remaining}
        onClick={() => open('Send a nudge', p)}
      >
        <Wave />
        {!data.remaining ? 'Daily limit' : 'Send nudge'}
      </button>
    </article>
  )
}
function Compose() {
  const { data, busy } = useApp()
  const { target, act } = useContext(Nav)
  const [body, type] = useState('')
  return (
    <>
      <Identity p={target} />
      <label>
        Your message
        <textarea
          autoFocus
          rows={3}
          maxLength={140}
          value={body}
          placeholder="Say something friendly…"
          onChange={(e) => type(e.target.value)}
        />
      </label>
      <div className="line helper">
        <span>{data.remaining} nudges left today</span>
        <span>{body.length}/140</span>
      </div>
      <h4>
        <Sparkles size={17} />
        Try an icebreaker
      </h4>
      {starters.map((s) => (
        <button key={s} className="starter" onClick={() => type(s)}>
          {s}
        </button>
      ))}
      <p className="helper">
        They can see your photo, username and bio even in ghost mode. You can only nudge someone once.
      </p>
      <button
        className="primary wide"
        disabled={busy || !body.trim()}
        onClick={() =>
          act('request', { target: target.id, body }, null, 'Nudge sent to @' + target.username)
        }
      >
        <Send />
        Send nudge
      </button>
    </>
  )
}
function Empty({ Icon, title, detail }) {
  return (
    <div className="empty">
      <div className="symbol">
        <Icon />
      </div>
      <h3>{title}</h3>
      {detail && <p>{detail}</p>}
    </div>
  )
}
function PageTitle({ title, back, children }) {
  const { go } = useContext(Nav)
  return (
    <div className="line pageTitle">
      {back && (
        <IconButton label="Back" onClick={() => go(back)}>
          <ArrowLeft />
        </IconButton>
      )}
      <h2>{title}</h2>
      {children}
    </div>
  )
}
function Introduction({ person: p }) {
  const [revealed, reveal] = useState(false)
  return p.flagged && !revealed ? (
    <button className="blur" onClick={() => reveal(true)}>
      <span aria-hidden="true">{p.intro}</span>
      <b>Potentially abusive · Tap to reveal</b>
    </button>
  ) : (
    <p>{p.intro}</p>
  )
}
function Requests() {
  const {
    data: { incoming },
  } = useApp()
  const { open, act, go } = useContext(Nav)

  return (
    <>
      <PageTitle title="Requests" />
      {!incoming.length && (
        <div className="panel">
          <Empty title="No requests yet" detail="New nudges will appear here." Icon={Inbox} />
        </div>
      )}
      {incoming.map((p) => (
        <div className="panel request" key={p.id}>
          <div className="line">
            <button
              className="profileLink"
              aria-label={'View @' + p.username + ' profile'}
              onClick={() => go('Profile', p)}
            >
              <Identity p={p}>
                <small>{stamp(p.created)}</small>
              </Identity>
            </button>
            <IconButton label="Block or report" onClick={() => open('Safety options', p)}>
              <Ellipsis />
            </IconButton>
          </div>
          <Introduction person={p} />
          <div className="group">
            <button
              className="primary"
              onClick={() => act('accept', { target: p.id }, () => go('Chat', p), 'You’re now friends')}
            >
              <Check />
              Accept
            </button>
            <button className="secondary" onClick={() => open('Reject', p)}>
              Reject
            </button>
          </div>
        </div>
      ))}
    </>
  )
}
function Friends() {
  const {
    data: { friends },
  } = useApp()
  const { go, open, act } = useContext(Nav)
  return (
    <>
      <PageTitle title="Friends">
        <button className="primary" onClick={() => open('Add story')}>
          <Plus />
          Add story
        </button>
      </PageTitle>
      <FriendStories act={act} />
      <div className="panel">
        {!friends.length && (
          <Empty title="No friends yet" detail="Accept a nudge to start chatting." Icon={Users} />
        )}
        {friends.map((p) => (
          <div className="line friend" key={p.id}>
            <button aria-label={'View ' + p.name} onClick={() => go('Profile', p)}>
              <Avatar p={p} size={54} />
            </button>
            <button className="friendText" onClick={() => go('Profile', p)}>
              <b>
                {p.name}
                <Verified />
              </b>
              <small>{p.last?.body || 'Say hello!'}</small>
            </button>
            {!!p.unread && <span className="count">{p.unread}</span>}
            <IconButton label={'Chat with ' + p.name} onClick={() => go('Chat', p)}>
              <MessageCircle />
            </IconButton>
          </div>
        ))}
      </div>
    </>
  )
}
function Chat({ person: p }) {
  const { data, busy, fail, sync } = useApp()
  const { go, act, open } = useContext(Nav)
  const [messages, load] = useState([]),
    [body, type] = useState('')
  const list = useRef()
  useEffect(() => {
    let stale = false
    api('chat', { target: p.id })
      .then((r) => {
        if (!stale) {
          load(r.messages)
          if (p.unread) sync()
        }
      })
      .catch((e) => fail(e.message))
    return () => {
      stale = true
    }
  }, [p.id, p.last?.stamp, p.unread])
  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight
  }, [messages.length])
  return (
    <div className="panel chat">
      <div className="line">
        <IconButton label="Friends" onClick={() => go('Friends')}>
          <ArrowLeft />
        </IconButton>
        <button className="person" onClick={() => go('Profile', p)}>
          <Identity p={p} />
        </button>
        <IconButton label="Safety options" onClick={() => open('Safety options', p)}>
          <Ellipsis />
        </IconButton>
      </div>
      <div className="messages" ref={list}>
        {p.id.startsWith('sample-') && (
          <small className="center">Demo friend · This person won’t reply</small>
        )}
        {messages.map((m) => (
          <div key={m.id} className={'bubble ' + (m.sender === data.me.id ? 'mine' : '')}>
            <div>{m.body}</div>
            <small>{stamp(m.stamp)}</small>
          </div>
        ))}
      </div>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault()
          if (body.trim()) act('message', { target: p.id, body }, () => type(''))
        }}
      >
        <input
          placeholder="Write a message…"
          aria-label="Message"
          value={body}
          maxLength={2000}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary" aria-label="Send" disabled={busy || !body.trim()}>
          <Send />
        </button>
      </form>
    </div>
  )
}

function Profile({ person: p, kind }) {
  const { data, busy } = useApp()
  const { go, open, act, backFromProfile } = useContext(Nav)
  const mine = kind === 'self',
    limited = kind === 'nearby' || kind === 'incoming'
  const [details, load] = useState(null),
    [problem, setProblem] = useState(''),
    [attempt, retry] = useState(0)
  useEffect(() => {
    if (mine) return
    let stale = false
    setProblem('')
    api(limited ? 'preview' : 'friend', { target: p.id })
      .then((result) => {
        if (!stale) load(result)
      })
      .catch((e) => {
        if (!stale) {
          load(null)
          setProblem(e.message)
        }
      })
    return () => {
      stale = true
    }
  }, [p.id, kind, attempt, data.now])
  const info = mine ? p : details
  const items = limited ? [] : info?.posts || []
  return (
    <section className="socialProfile">
      <div className="line profileTop">
        <IconButton label="Back" onClick={() => (mine ? go('Nearby') : backFromProfile())}>
          <ArrowLeft />
        </IconButton>
        <h2>
          {p.username}
          <Verified />
        </h2>
        <IconButton
          label={mine ? 'Settings' : 'Safety options'}
          onClick={() => (mine ? go('Settings') : open('Safety options', p))}
        >
          {mine ? <Settings /> : <Ellipsis />}
        </IconButton>
      </div>
      {problem ? (
        <div role="alert">
          <p>{problem}</p>
          <button className="secondary" onClick={() => retry(attempt + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="profileSummary">
            <button
              className="profilePicture ring"
              aria-label={'Enlarge @' + p.username + ' profile photo'}
              onClick={() => open('Profile photo', p)}
            >
              <Avatar p={p} size={160} />
            </button>
            <div className="profileAbout">
              <h1>{limited ? '@' + p.username : p.name}</h1>
              {kind === 'nearby' && (
                <span className="distance">
                  <MapPin size={14} />
                  ~200–250 m
                </span>
              )}
              {kind === 'incoming' && <small>Sent you a nudge</small>}
              <p className="profileBio" aria-live="polite">
                {info ? info.bio || 'No bio yet.' : 'Loading profile…'}
              </p>
            </div>
            <div className="profileActions group">
              {mine ? (
                <>
                  <button className="primary" onClick={() => open('Edit profile')}>
                    <UserRoundPen />
                    Edit profile
                  </button>
                  <button className="secondary" onClick={() => open('Card preview')}>
                    <Eye />
                    Preview
                  </button>
                </>
              ) : kind === 'friend' ? (
                <button className="primary" onClick={() => go('Chat', p)}>
                  <MessageCircle />
                  Message
                </button>
              ) : kind === 'nearby' ? (
                <button
                  className="primary"
                  disabled={busy || !info || !data.remaining}
                  onClick={() => open('Send a nudge', p)}
                >
                  <Wave />
                  {!data.remaining ? 'Daily limit reached' : 'Send nudge'}
                </button>
              ) : (
                <>
                  <button
                    className="primary"
                    disabled={busy || !info}
                    onClick={() =>
                      act('accept', { target: p.id }, () => go('Chat', p), 'You’re now friends')
                    }
                  >
                    <Check />
                    Accept
                  </button>
                  <button className="secondary" disabled={busy} onClick={() => open('Reject', p)}>
                    Reject
                  </button>
                </>
              )}
            </div>
          </div>
          {kind === 'incoming' && (
            <div className="request profileIntro">
              <Introduction person={p} />
            </div>
          )}
          <div className="line postHeading">
            <h3>
              <Grid3X3 size={19} />
              Life posts
            </h3>
            {mine && (
              <button className="textAction" onClick={() => open('New life post')}>
                <Plus size={18} />
                New post
              </button>
            )}
          </div>
          {limited ? (
            <Empty
              Icon={Lock}
              title="Private posts"
              detail="Become friends to see life posts and chat."
            />
          ) : !info ? (
            <p>Loading posts…</p>
          ) : !items.length ? (
            <Empty Icon={Lock} title="No posts yet" detail="Life posts are only visible to friends." />
          ) : (
            <div className="postGrid">
              {items.map((item) => (
                <button
                  className="postTile"
                  key={item.id}
                  aria-label={'Open post from ' + stamp(item.stamp)}
                  onClick={() => open('Life post', { ...item, mine })}
                >
                  {item.image ? (
                    <img src={'/image/' + item.id} alt={item.body || 'Life post'} />
                  ) : (
                    <span>{item.body}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
function PostDetail({ item }) {
  const { open } = useContext(Nav)
  return (
    <>
      <div className="line">
        <small>{stamp(item.stamp)} · Friends only</small>
        {item.mine && (
          <IconButton label="Delete post" onClick={() => open('Delete post', item)}>
            <Trash2 size={18} />
          </IconButton>
        )}
      </div>
      {!!item.image && <img className="postPic" src={'/image/' + item.id} alt="Life post" />}
      {item.body && <p className="postBody">{item.body}</p>}
    </>
  )
}
function NewPost({ story = false }) {
  const { busy } = useApp(),
    { act } = useContext(Nav)
  const [body, type] = useState(''),
    [image, select] = useState('')
  return (
    <>
      <p>
        {story
          ? 'Only accepted friends can see this story. It disappears after 24 hours.'
          : 'Share a moment with accepted friends.'}
      </p>
      <textarea
        autoFocus
        value={body}
        onChange={(e) => type(e.target.value)}
        maxLength={story ? 280 : 700}
        rows={4}
        placeholder="What’s happening?"
      />
      <Upload src={image} onChange={select} />
      {image && (
        <button className="link" onClick={() => select('')}>
          Remove photo
        </button>
      )}
      <button
        className="primary wide"
        disabled={busy || (!body.trim() && !image)}
        onClick={() =>
          act(
            story ? 'story' : 'post',
            { body, image },
            null,
            story ? 'Story shared for 24 hours' : 'Post shared',
          )
        }
      >
        {story ? 'Share story' : 'Share post'}
      </button>
    </>
  )
}
function Preferences() {
  const {
    data: { me, blocked },
    logout,
  } = useApp()
  const { settings, open } = useContext(Nav)
  return (
    <>
      <PageTitle title="Settings" back="Nearby" />
      <div className="panel">
        <Row icon={Clock3} title="Visibility duration">
          <select
            aria-label="Default duration"
            value={me.duration}
            onChange={(e) => settings({ duration: Number(e.target.value) })}
          >
            {[15, 30, 60].map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </select>
        </Row>
        <Row
          icon={Ghost}
          title="Lock ghost mode"
          detail="Stay invisible until you unlock it. Friends can still message you."
        >
          <input
            type="checkbox"
            aria-label="Lock ghost mode"
            checked={me.ghost}
            onChange={(e) => settings({ ghost: e.target.checked })}
          />
        </Row>
        <Row icon={Bell} title="Nearby alerts" detail="While visible with Nudge open">
          <input
            type="checkbox"
            aria-label="Nearby alerts"
            checked={me.notify}
            onChange={(e) => settings({ notify: e.target.checked })}
          />
        </Row>
        <Row icon={SunMoon} title="Theme">
          <select
            aria-label="Theme"
            value={me.theme}
            onChange={(e) => settings({ theme: e.target.value })}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </Row>
      </div>
      <div className="panel">
        <Row
          icon={Ban}
          title={'Blocked accounts (' + blocked.length + ')'}
          onClick={() => open('Blocked accounts')}
        />
        <Row icon={Shield} title="Privacy policy" onClick={() => open('Privacy policy')} />
        <Row icon={LogOut} title="Sign out" onClick={logout} />
        <Row icon={Trash2} title="Delete account" danger onClick={() => open('Delete account')} />
      </div>
    </>
  )
}
function Safety() {
  const { data } = useApp(),
    { target, open } = useContext(Nav)
  return (
    <>
      <Identity p={target} />
      {data.friends.some((x) => x.id === target.id) && (
        <Row icon={UserMinus} title="Unfriend" onClick={() => open('Unfriend')} />
      )}
      <Row icon={Flag} title="Report" onClick={() => open('Report')} />
      <Row icon={Ban} title="Block" danger onClick={() => open('Block')} />
    </>
  )
}
function Confirm() {
  const { modal, target, act, open } = useContext(Nav),
    { busy } = useApp()
  const [reason, type] = useState('')
  const actions = {
    'Delete account': [
      'delete',
      'Permanently delete your profile, chats, posts, connections and verification data? This can’t be undone.',
    ],
    'Delete post': ['removePost', 'Permanently delete this life post?'],
    Block: [
      'block',
      'This closes the connection and hides you from each other. Removing the block later won’t restore the connection.',
    ],
    Unfriend: ['unfriend', 'You’ll lose chat and profile access. You can’t exchange another request.'],
    Report: [
      'report',
      'Reporting also blocks this account. Give a reason so the report can be reviewed.',
    ],
    Reject: [
      'reject',
      'You’ll stay hidden from each other permanently. They won’t receive a rejection notification.',
    ],
  }
  const [action, info] = actions[modal]
  return (
    <>
      {target?.username && action !== 'delete' && <Identity p={target} />}
      <p>{info}</p>
      {action === 'report' && (
        <textarea
          maxLength={300}
          rows={4}
          placeholder="What happened?"
          value={reason}
          onChange={(e) => type(e.target.value)}
        />
      )}
      <div className="group">
        <button className="secondary" onClick={() => open(null)}>
          Cancel
        </button>
        <button
          className="primary destructive"
          disabled={busy || (action === 'report' && !reason.trim())}
          onClick={() => {
            if (action === 'delete') localStorage.setItem('welcome', '1')
            act(
              action,
              { target: target?.id, reason, post: target?.id },
              null,
              action === 'report' ? 'Report submitted and account blocked' : 'Done',
            )
          }}
        >
          {modal}
        </button>
      </div>
    </>
  )
}
