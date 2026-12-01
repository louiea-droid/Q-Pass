import { describe, expect, it } from 'vitest'
import { helpVideos } from './HelpButton'

describe('helpVideos', () => {
  it('volunteers get only the door video', () => {
    expect(helpVideos(false).map((v) => v.src)).toEqual(['/help/volunteer.mp4'])
  })
  it('admins get the admin video first, then the door video', () => {
    expect(helpVideos(true).map((v) => v.src)).toEqual(['/help/admin.mp4', '/help/volunteer.mp4'])
  })
})
