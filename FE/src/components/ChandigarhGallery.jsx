import { useRef } from 'react'
import { useScrollProgress } from '../hooks/useScrollProgress.js'
import boulevard from '../assets/dakshin-marg-boulevard.jpg'
import queue from '../assets/dakshin-marg-queue.jpg'

const PHOTOS = [
  {
    src: boulevard,
    alt: 'Tree-lined Dakshin Marg in Chandigarh with cars, an auto-rickshaw and a bus',
    title: 'Built for flow',
    body: 'Chandigarh’s V2 and V3 roads are wide, straight and tree-lined. The bottleneck isn’t the road. It’s the junction.',
    page: 'https://commons.wikimedia.org/wiki/File:Dakshin_Marg_-_NH_5_-_Hallomajra_-_Chandigarh_2016-08-05_6063.JPG',
  },
  {
    src: queue,
    alt: 'Cars, scooters and a truck queued at a red signal on Dakshin Marg, Chandigarh',
    title: 'Stopped by the clock',
    body: 'At a fixed-time light point, the whole corridor waits out a red cycle, even when the cross road is empty.',
    page: 'https://commons.wikimedia.org/wiki/File:Dakshin_Marg_-_NH_5_-_Hallomajra_-_Chandigarh_2016-08-05_6065.JPG',
  },
]

// A photo that unmasks from a rounded inset and slowly zooms out as it scrolls through.
function ScrollPhoto({ photo, flip }) {
  const ref = useRef(null)
  useScrollProgress(ref, null)
  return (
    <figure ref={ref} className={`grid md:grid-cols-12 gap-6 md:gap-10 items-center ${flip ? 'md:[direction:rtl]' : ''}`} style={{ '--p': 0 }}>
      <div className="md:col-span-7 [direction:ltr]">
        <div
          className="relative overflow-hidden rounded-xl aspect-[3/2] bg-dark-surface-container will-change-[clip-path]"
          style={{ clipPath: 'inset(calc(max(0, 0.45 - var(--p)) * 30%) round 1.5rem)' }}
        >
          <img
            src={photo.src}
            alt={photo.alt}
            loading="lazy"
            width={1280}
            height={851}
            className="absolute inset-0 w-full h-full object-cover will-change-transform"
            style={{ transform: 'scale(calc(1.25 - var(--p) * 0.25)) translate3d(0, calc((0.5 - var(--p)) * 6%), 0)' }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-dark-background/50 to-transparent" />
        </div>
        <figcaption className="mt-2 font-label text-[11px] text-dark-on-surface-variant/80">
          Dakshin Marg, Chandigarh. Photo:{' '}
          <a href={photo.page} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-dark-primary">
            Biswarup Ganguly
          </a>
          , Wikimedia Commons,{' '}
          <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-dark-primary">
            CC BY 3.0
          </a>
        </figcaption>
      </div>
      <div className="md:col-span-5 [direction:ltr] flex flex-col gap-4" data-reveal="up">
        <h3 className="font-display text-display-md-mobile md:text-display-md text-dark-on-surface text-balance">{photo.title}</h3>
        <p className="font-body text-body-lg text-dark-on-surface-variant text-pretty">{photo.body}</p>
      </div>
    </figure>
  )
}

export default function ChandigarhGallery() {
  return (
    <section id="chandigarh" className="w-full bg-dark-background text-dark-on-background py-20 md:py-28 px-6 md:px-10">
      <div className="max-w-7xl mx-auto flex flex-col gap-20 md:gap-28">
        <div className="flex flex-col gap-4 max-w-2xl" data-reveal="up">
          <p className="font-label text-label-sm uppercase text-dark-secondary">On the ground</p>
          <h2 className="font-display text-display-md-mobile md:text-display-md text-dark-on-surface text-balance">
            The city beautiful, <em className="italic font-normal text-dark-primary">waiting at red.</em>
          </h2>
        </div>
        {PHOTOS.map((p, i) => (
          <ScrollPhoto key={p.src} photo={p} flip={i % 2 === 1} />
        ))}
      </div>
    </section>
  )
}
