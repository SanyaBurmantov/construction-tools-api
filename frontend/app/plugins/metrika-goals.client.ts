import { contactChannel } from '~/utils/contact-channel'
import { reachGoal } from '~/utils/metrika'

/**
 * Contact clicks: the phone number and the messengers are how most B2B buyers
 * actually get in touch, and those leads never reach the order or lead tables.
 * One delegated listener for every link on every page. Each click is a Metrika
 * goal (only after consent) and a row of our own counter (`/admin/traffic`).
 */
export default defineNuxtPlugin(() => {
  const { reportContact } = usePageViews()
  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!link || window.location.pathname.startsWith('/admin')) return
      const channel = contactChannel(link.getAttribute('href') || '')
      if (!channel) return
      if (channel === 'phone') reachGoal('phone_click')
      else if (channel !== 'email') reachGoal('messenger_click')
      void reportContact(channel)
    },
    { capture: true, passive: true },
  )
})
