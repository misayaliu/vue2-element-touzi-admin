import { gsap } from 'gsap'

const noMotionPreference = '(prefers-reduced-motion: no-preference)'
const active = new WeakMap()

function stop(element) {
  const media = active.get(element)
  if (media) {
    media.revert()
    active.delete(element)
  }
}

function play(element, enabled) {
  stop(element)
  if (enabled === false || !window.matchMedia(noMotionPreference).matches) return

  const media = gsap.matchMedia()
  active.set(element, media)
  let played = false
  media.add(noMotionPreference, () => {
    if (played) return
    played = true
    gsap.from(element, {
      y: 6, opacity: .65, duration: .25, ease: 'power2.out', clearProps: 'transform,opacity'
    })
  })
}

export default {
  inserted(element, { value }) { play(element, value) },
  componentUpdated(element, { value, oldValue }) {
    if (value !== oldValue) play(element, value)
  },
  unbind: stop
}
