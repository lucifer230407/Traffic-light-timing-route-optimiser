import Hero from './components/Hero.jsx'
import Marquee from './components/Marquee.jsx'
import IdeaSection from './components/IdeaSection.jsx'
import CapabilitiesSection from './components/CapabilitiesSection.jsx'
import OptimizerConsole from './components/OptimizerConsole.jsx'
import Footer from './components/Footer.jsx'
import { WaveDivider } from './components/Shared.jsx'
import { useInteractiveEffects, useScrollEffects } from './hooks/usePageEffects.js'

export default function App() {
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
