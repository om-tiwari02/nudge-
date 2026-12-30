import { useState, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, Trash2 } from 'lucide-react'
import { Avatar, IconButton, Modal, stamp, useApp, Alert } from './ui'

const DAY = 86400000
const SLIDE_MS = 8000

export function FriendStories({ act }) {
  const {
    data: { me, friends },
    now,
    fail,
  } = useApp()
  const [current, select] = useState(null)
  const groups = [me, ...friends]
    .map((person) => ({
      person,
      items: (person.stories || []).filter((item) => item.stamp + DAY > now),
    }))
    .filter((group) => group.items.length)
  groups.sort((a, b) =>
    a.person.id === me.id ? -1 : b.person.id === me.id ? 1 : b.items.at(-1).stamp - a.items.at(-1).stamp,
  )
  const group = groups.find((g) => g.items.some((s) => s.id === current))
  if (!groups.length) return null
  return (
    <>
      <section aria-label="Stories" className="storyStrip">
        {groups.map(({ person, items }) => {
          const mine = person.id === me.id
          return (
            <button
              key={person.id}
              aria-label={mine ? 'View your story' : 'View story by @' + person.username}
              onClick={() => {
                fail('')
                select(items[0].id)
              }}
            >
              <span className="ring">
                <Avatar p={person} size={72} />
              </span>
              <span>{mine ? 'Your story' : person.username}</span>
            </button>
          )
        })}
      </section>
      {group && (
        <Modal
          title={group.person.id === me.id ? 'Your story' : '@' + group.person.username}
          onClose={() => {
            fail('')
            select(null)
          }}
        >
          <StorySlide key={current} group={group} current={current} select={select} act={act} />
        </Modal>
      )}
    </>
  )
}

function StorySlide({ group: { person, items }, current, select, act }) {
  const {
    data: { me },
    busy,
    error,
  } = useApp()
  const index = items.findIndex((s) => s.id === current)
  const story = items[index]
  const next = items[index + 1]?.id || null
  const [paused, setPaused] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [imageState, setImageState] = useState(story.image ? 'loading' : 'ready')
  const playing = !paused && !confirm && imageState === 'ready'
  useEffect(() => {
    if (!playing) return
    let previous = Date.now()
    const timer = setInterval(() => {
      const now = Date.now(),
        delta = now - previous
      previous = now
      if (!document.hidden) setElapsed((value) => value + delta)
    }, 100)
    return () => clearInterval(timer)
  }, [playing])
  useEffect(() => {
    if (playing && elapsed >= SLIDE_MS) select(next)
  }, [elapsed, playing, next, select])

  return (
    <>
      <div className="storyStage">
        {!!story.image && (
          <img
            src={'/story/' + story.id}
            alt={'Story by @' + person.username}
            onLoad={() => setImageState('ready')}
            onError={() => setImageState('failed')}
          />
        )}
        {imageState === 'failed' ? (
          <span>Photo unavailable</span>
        ) : imageState === 'loading' ? (
          <span>Loading photo…</span>
        ) : (
          story.body && <p className={story.image ? 'storyCaption' : 'storyText'}>{story.body}</p>
        )}
        <div className="storyTop">
          <div className="storyProgress" aria-label={'Story ' + (index + 1) + ' of ' + items.length}>
            {items.map((s, i) => (
              <span key={s.id}>
                <i
                  style={{
                    width:
                      (i < index ? 100 : i === index ? Math.min(100, (elapsed / SLIDE_MS) * 100) : 0) +
                      '%',
                  }}
                />
              </span>
            ))}
          </div>
          <div className="line">
            <Avatar p={person} size={33} />
            <span>{stamp(story.stamp)}</span>
            <IconButton
              label={paused ? 'Play story' : 'Pause story'}
              disabled={confirm || imageState !== 'ready'}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </IconButton>
            {person.id === me.id && (
              <IconButton label="Delete story" onClick={() => setConfirm(true)}>
                <Trash2 />
              </IconButton>
            )}
          </div>
        </div>
      </div>
      {confirm ? (
        <>
          <p>Delete this story for everyone?</p>
          <div className="group">
            <button className="secondary" disabled={busy} onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="primary destructive"
              disabled={busy}
              onClick={() => act('removeStory', { story: current }, () => select(next), 'Story deleted')}
            >
              Delete
            </button>
          </div>
          <Alert message={error} />
        </>
      ) : (
        <div className="line storyControls">
          <button className="secondary" disabled={!index} onClick={() => select(items[index - 1].id)}>
            <ChevronLeft />
            Previous
          </button>
          <button className="secondary" onClick={() => select(next)}>
            {next ? 'Next' : 'Done'}
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  )
}
