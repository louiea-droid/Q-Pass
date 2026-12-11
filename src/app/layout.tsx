import type { Metadata, Viewport } from 'next'
import { Inter, Lora, Nunito, Plus_Jakarta_Sans, Poppins } from 'next/font/google'
import './globals.css'
import Toaster from './toast'
import { cachedSettings } from '@/lib/store'
import { themeCss } from '@/lib/theme'
import SettingsProvider from './SettingsProvider'

const jakarta = Plus_Jakarta_Sans({ variable: '--font-jakarta', subsets: ['latin'] })
// The other fonts Settings offers. Not preloaded: a browser only downloads the one the page actually uses.
const inter = Inter({ variable: '--font-inter', subsets: ['latin'], preload: false })
const nunito = Nunito({ variable: '--font-nunito', subsets: ['latin'], preload: false })
const poppins = Poppins({ variable: '--font-poppins', subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], preload: false })
const lora = Lora({ variable: '--font-lora', subsets: ['latin'], preload: false })
const fonts = [jakarta, inter, nunito, poppins, lora].map((f) => f.variable).join(' ')

export const metadata: Metadata = { title: 'Q-Pass', description: 'Ticket check-in for church events' }
export const viewport: Viewport = { themeColor: '#1b1c1f', viewportFit: 'cover' } // cover: lets the bottom bar clear the home indicator

// Each area draws its own header: the scanner a compact phone bar, the admin desk a full nav.
export default async function RootLayout({ children }: LayoutProps<'/'>) {
  // What the super admin picked in Settings, for everyone: the color theme (empty: the built-in look in globals.css),
  // the font, larger text (globals.css) and the rest, which client components read through SettingsProvider.
  const { theme, app } = await cachedSettings()
  const css = themeCss(theme)
  return (
    <html
      lang="en"
      className={`${fonts} h-full antialiased`}
      style={{ '--font-app': `var(--font-${app.font})` } as React.CSSProperties}
      data-large-text={app.largeText || undefined}
      suppressHydrationWarning
    >
      <head>
        {css && <style>{css}</style>}
        {/* Before the first paint: the collapsed admin sidebar (SidebarToggle.tsx), and the theme: the saved choice, else the device setting. */}
        <script
          dangerouslySetInnerHTML={{
            // Sidebar and theme first, then: keep Chrome's install offer for the "Install Q-Pass" button (InstallButton.tsx).
            __html: `try{if(localStorage.getItem('sidebar')==='collapsed')document.documentElement.dataset.sidebar='collapsed'}catch(e){}try{var t=localStorage.getItem('theme')}catch(e){}document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__installPrompt=e;dispatchEvent(new Event('qpass-installable'))});addEventListener('appinstalled',function(){window.__installPrompt=null})`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <SettingsProvider value={app}>
          {children}
          <Toaster />
        </SettingsProvider>
      </body>
    </html>
  )
}
