import { Suspense, lazy } from 'react'
import Hero from './components/Hero.jsx'
import Marquee from './components/Marquee.jsx'
import IdeaSection from './components/IdeaSection.jsx'
import CapabilitiesSection from './components/CapabilitiesSection.jsx'
import OptimizerConsole from './components/OptimizerConsole.jsx'
import IntersectionStory from './components/IntersectionStory.jsx'
import ChandigarhGallery from './components/ChandigarhGallery.jsx'
import TripSteps from './components/TripSteps.jsx'
import Footer from './components/Footer.jsx'
import { WaveDivider } from './components/Shared.jsx'
import { useInteractiveEffects, useScrollEffects } from './hooks/usePageEffects.js'
import { ROUTES, usePathname } from './lib/router.js'

// The dashboard bundles Leaflet and the Chandigarh road network, so it loads on demand.
const Dashboard = lazy(() => import('./dashboard/Dashboard.jsx'))

function Loading() {
  return (
    <div className="h-dvh grid place-items-center bg-dark-background text-dark-on-surface-variant font-label text-label-lg">
      Loading Chandigarh road network…
    </div>
  )
}

export default function App() {
  const path = usePathname()
  if (path.replace(/\/+$/, '') === ROUTES.dashboard) {
    return (
      <Suspense fallback={<Loading />}>
        <Dashboard />
      </Suspense>
    )
  }
  return <Landing />
}

function Landing() {
  const progressBarRef = useScrollEffects()
  const spotlightRef = useInteractiveEffects()

  return (
    <>
      {/* Ambient cursor spotlight */}
      <div
        ref={spotlightRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 transition-opacity duration-500 opacity-0"
        style={{
          background:
            'radial-gradient(520px circle at var(--mx, 50%) var(--my, 50%), rgba(255, 183, 128, 0.065), transparent 68%)',
        }}
      ></div>
      {/* Scroll progress bar */}
      <div
        ref={progressBarRef}
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-0.5 bg-accent z-50 origin-left"
        style={{ transform: 'scaleX(0)' }}
      ></div>

      <Hero />
      <Marquee />
      <IdeaSection />
      <IntersectionStory />
      <ChandigarhGallery />
      <TripSteps />
      <WaveDivider />
      <CapabilitiesSection />
      <WaveDivider delay="1.8s" />
      <OptimizerConsole />
      <Footer />
    </>
  )
}
