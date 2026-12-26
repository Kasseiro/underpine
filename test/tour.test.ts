import { describe, expect, it } from 'vitest'
import { arrange, arriveAt, readPosition, route, steps, type Box } from '../src/tourSteps.ts'

const ids = (list: typeof steps) => list.map(s => s.id)

describe('route', () => {
  it('leaves out the home page when started in a project', () => {
    expect(ids(route('project', 'project', () => true)).slice(0, 2)).toEqual(['welcome', 'files'])
    expect(route('home', 'home', () => true)).toHaveLength(steps.length)
  })
  it('leaves out what is not there, once that can be known', () => {
    expect(ids(route('home', 'project', () => false))).not.toContain('guide')
    expect(ids(route('home', 'home', () => false))).toContain('guide')
  })
  it('stays short', () => {
    expect(steps.length).toBeLessThanOrEqual(14)
    for (const s of steps) for (const canCompile of [true, false]) expect(s.text(canCompile).length, s.id).toBeLessThan(240)
  })
})

describe('changing screens', () => {
  it('goes on in the project, and back to the question on the home page', () => {
    expect(arriveAt({ id: 'example', from: 'home' }, 'project')).toEqual({ id: 'files', from: 'home' })
    expect(arriveAt({ id: 'search', from: 'project' }, 'home')).toEqual({ id: 'example', from: 'home' })
  })
  it('stays where it was after a reload', () => {
    for (const at of [{ id: 'search', from: 'home' }, { id: 'welcome', from: 'project' }] as const) expect(arriveAt(at, 'project')).toEqual(at)
  })
  it('ignores a damaged position', () => {
    for (const text of [null, '', '{', 'null', '{"id":"gone","from":"home"}', '{"id":"files","from":"x"}']) expect(readPosition(text)).toBeNull()
    expect(readPosition('{"id":"files","from":"home"}')).toEqual({ id: 'files', from: 'home' })
  })
})

describe('arrange', () => {
  const card = { width: 360, height: 220 }
  const targets: (Box | null)[] = [null]
  for (const left of [-50, 0, 10, 300, 900, 1400]) for (const top of [-300, 0, 44, 500, 780]) for (const width of [30, 264, 700, 1500]) for (const height of [30, 400, 1200]) targets.push({ left, top, right: left + width, bottom: top + height })

  it.each([[1440, 900], [900, 600], [390, 800], [390, 480], [844, 390]])('keeps the card on a %i by %i screen and off the lit part', (width, height) => {
    const size = { ...card, width: Math.min(card.width, width - 24) }
    for (const target of targets) {
      const { hole, left, top } = arrange(target, size, { width, height })
      const about = JSON.stringify({ target, hole, left, top })
      expect(left >= 12 && top >= 12 && left + size.width <= width - 12 && top + size.height <= height - 12, about).toBe(true)
      if (!hole) continue
      expect(hole.right > hole.left && hole.bottom > hole.top, about).toBe(true)
      expect(left >= hole.right || left + size.width <= hole.left || top >= hole.bottom || top + size.height <= hole.top, about).toBe(true)
    }
  })
  it('stands beside a panel and under a toolbar', () => {
    expect(arrange({ left: 0, top: 44, right: 312, bottom: 892 }, card, { width: 1440, height: 900 })).toMatchObject({ left: 328, top: 40 })
    expect(arrange({ left: 800, top: 44, right: 1400, bottom: 88 }, card, { width: 1440, height: 900 })).toMatchObject({ left: 796, top: 104 })
  })
  it('centres the card when the target has scrolled away', () => {
    expect(arrange({ left: 0, top: -500, right: 300, bottom: -100 }, card, { width: 1440, height: 900 }).hole).toBeNull()
  })
})
