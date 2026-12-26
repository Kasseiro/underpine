import { Fragment, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Status } from '../shared/types.ts'
import { api, ApiError } from './api.ts'
import { openProject } from './Home.tsx'
import { Observable, settings } from './store.ts'
import { arrange, arriveAt, exampleProject, readPosition, route, steps, type Box, type Place, type Position, type Stage, type Step } from './tourSteps.ts'

const place = 'underpine.tour'
const present = (selector: string) => !!document.querySelector(selector)

class TourStore extends Observable {
  /** Kept for this tab only, so that a reload carries on at the same step. */
  private at: Position | null = readPosition(sessionStorage.getItem(place))
  /** The screen that is showing; nothing is shown before there is one. */
  screen: Place | null = null

  private go(at: Position | null) {
    this.at = at
    if (at) sessionStorage.setItem(place, JSON.stringify(at))
    else sessionStorage.removeItem(place)
    this.changed()
  }
  start() {
    // Noted at the start, so that closing the tab halfway does not bring it back at every launch.
    settings.set({ tourSeen: true })
    this.go({ id: 'welcome', from: this.screen ?? 'home' })
  }
  end() { if (this.at) this.go(null) }
  /** Called by each screen once it is ready to be shown around in. */
  arrive(screen: Place) {
    this.screen = screen
    if (this.at) this.go(arriveAt(this.at, screen))
    else if (!settings.value.tourSeen) this.start()
  }
  move(by: 1 | -1) {
    const next = this.route[this.number - 1 + by]
    if (!next) return
    // Leaving a project shows the home page, which then calls arrive().
    if (this.screen === 'project' && next.place === 'home') location.hash = '/'
    else this.go({ ...this.at!, id: next.id })
  }

  get step(): Step | null { return (this.screen && steps.find(s => s.id === this.at?.id)) || null }
  get route() { return route(this.at?.from ?? 'home', this.screen ?? 'home', present) }
  get number() { return this.route.findIndex(s => s.id === this.at?.id) + 1 }
  /** What the project screen shows for the tour. The user's own layout stays as it was underneath. */
  get stage(): Stage | null { return this.screen === 'project' && this.step ? this.step.stage ?? {} : null }
}
export const tour = new TourStore()

function boxOf(selector: string): Box | null {
  const boxes = [...document.querySelectorAll(selector)].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height)
  return boxes.length ? {
    left: Math.min(...boxes.map(b => b.left)), top: Math.min(...boxes.map(b => b.top)),
    right: Math.max(...boxes.map(b => b.right)), bottom: Math.max(...boxes.map(b => b.bottom)),
  } : null
}

const withCode = (text: string) => text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))

export function Tour({ step, status }: { step: Step; status: Status }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const hole = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLButtonElement>(null)
  const id = useId()
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState('')
  const { route, number } = tour
  const asks = step.id === 'example'
  const last = number === route.length

  // A layout effect, because focus can only be given back while the dialog is still in the page.
  useLayoutEffect(() => {
    const d = dialog.current!
    const { scrollY } = window
    const { screen } = tour
    d.showModal()
    return () => {
      d.close()
      // The button that started it may be gone, or there was none.
      if (document.activeElement === document.body) document.querySelector<HTMLElement>('[aria-label="Settings"]')?.focus({ preventScroll: true })
      if (tour.screen === screen) window.scrollTo(0, scrollY)
    }
  }, [])

  useLayoutEffect(() => {
    setOpening(false)
    setError('')
    main.current!.focus({ preventScroll: true })
    let frame = 0
    let scrolled = false
    let drawn = ''
    // It glides to a new step, but sticks to its target when the page scrolls or changes size.
    dialog.current!.classList.add('gliding')
    const landed = setTimeout(() => dialog.current?.classList.remove('gliding'), 250)
    // Checked every frame, since no single event tells when an element has moved.
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const target = step.target ? boxOf(step.target) : null
      const { offsetWidth: width, offsetHeight: height } = card.current!
      const screen = { width: document.documentElement.clientWidth, height: window.innerHeight }
      if (target && !scrolled) {
        scrolled = true
        if (target.top < 0 || target.bottom + height + 40 > screen.height) window.scrollBy(0, target.top - 16)
        return
      }
      const at = arrange(target, { width, height }, screen)
      const box = at.hole ?? { left: screen.width / 2, right: screen.width / 2, top: screen.height / 2, bottom: screen.height / 2 }
      const next = JSON.stringify([at, box])
      if (next === drawn) return
      drawn = next
      Object.assign(hole.current!.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` })
      Object.assign(card.current!.style, { left: `${at.left}px`, top: `${at.top}px` })
    }
    follow()
    return () => { cancelAnimationFrame(frame); clearTimeout(landed) }
  }, [step])

  const openExample = async () => {
    setOpening(true)
    setError('')
    try {
      await api.createProject(exampleProject, 'Article').catch(e => { if (!(e instanceof ApiError && e.status === 409)) throw e })
      // The tour may have been left while we waited.
      if (tour.step === step) openProject(exampleProject)
    } catch (e) { setError((e as Error).message); setOpening(false) }
  }
  const next = () => { if (asks) void openExample(); else if (last) tour.end(); else tour.move(1) }

  return (
    <dialog ref={dialog} className="tour" aria-labelledby={`${id}t`} aria-describedby={`${id}d`} onCancel={e => { e.preventDefault(); tour.end() }} onClose={() => tour.end()}
      onKeyDown={e => {
        if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
        // Making a project needs a clear yes, so the arrow key does not do it.
        if (e.key === 'ArrowRight' && !asks) tour.move(1)
        else if (e.key === 'ArrowLeft') tour.move(-1)
        else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) main.current!.click()
        else return
        e.preventDefault()
      }}>
      <div className="hole" ref={hole} />
      <div className="card" ref={card}>
        <div aria-live="polite" aria-atomic="true">
          <h2 id={`${id}t`}>{step.title}</h2>
          <div id={`${id}d`}>
            <p>{withCode(step.text(status.tools.latexmk))}</p>
            {step.keys && <dl>{step.keys.map(([key, what]) => <Fragment key={key}><dt>{key}</dt><dd>{what}</dd></Fragment>)}</dl>}
          </div>
          <p className="note">Step {number} of {route.length}</p>
        </div>
        <p role="alert" className="bad">{error}</p>
        <footer>
          {!last && <button className="button quiet push" onClick={() => tour.end()}>{asks ? 'Not now' : 'Skip the tour'}</button>}
          {number > 1 && <button className="button" onClick={() => tour.move(-1)}>Back</button>}
          <button ref={main} className="button primary" aria-disabled={opening} onClick={e => {
            // A double click on Next must not also press the button that takes its place.
            if (!opening && !(asks && e.detail > 1)) next()
          }}>{asks ? (opening ? 'Opening…' : 'Open the example') : last ? 'Done' : 'Next'}</button>
        </footer>
      </div>
    </dialog>
  )
}
