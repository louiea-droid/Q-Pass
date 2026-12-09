import { describe, expect, it } from 'vitest'
import { helpVideos, matchTopics } from './HelpButton'

describe('matchTopics', () => {
  const topics = [
    { q: 'Run the raffle', steps: ['Tap Draw a winner.'] },
    { q: 'The internet dropped', steps: ['Keep scanning, it works offline.'] },
  ]
  it('an empty search shows everything', () => {
    expect(matchTopics(topics, '  ')).toEqual(topics)
  })
  it('finds words in the question or the steps, any case', () => {
    expect(matchTopics(topics, 'RAFFLE').map((t) => t.q)).toEqual(['Run the raffle'])
    expect(matchTopics(topics, 'offline').map((t) => t.q)).toEqual(['The internet dropped'])
  })
  it('needs every word typed', () => {
    expect(matchTopics(topics, 'raffle offline')).toEqual([])
  })
})

describe('helpVideos', () => {
  it('volunteers get only the door video', () => {
    expect(helpVideos(false).map((v) => v.src)).toEqual(['/help/volunteer.mp4'])
  })
  it('admins get the admin video first, then the door video', () => {
    expect(helpVideos(true).map((v) => v.src)).toEqual(['/help/admin.mp4', '/help/volunteer.mp4'])
  })
})
