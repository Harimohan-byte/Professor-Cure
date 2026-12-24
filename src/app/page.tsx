export default function HomePage() {
  return (
    <main className="min-h-svh bg-[#06080B] px-6 py-8 text-[#EDE6DA] sm:px-10">
      <nav aria-label="Primary" className="mx-auto flex max-w-6xl items-center justify-between">
        <span className="text-sm font-medium tracking-[0.24em]">PROFESSOR™</span>
        <span className="text-xs tracking-[0.16em] text-[#BFA282]">INDIA</span>
      </nav>
      <section className="mx-auto flex min-h-[calc(100svh-8rem)] max-w-6xl items-center">
        <div className="max-w-3xl">
          <p className="mb-6 text-xs font-medium tracking-[0.24em] text-[#BFA282]">PROFESSOR CURE</p>
          <h1 className="max-w-2xl text-balance font-serif text-5xl leading-[0.98] tracking-[-0.04em] sm:text-7xl">
            Everyday hygiene, thoughtfully engineered.
          </h1>
          <p className="mt-8 max-w-xl text-lg leading-8 text-[#E4C5A4]">
            Our online store is being prepared. The full Professor experience is on its way.
          </p>
        </div>
      </section>
      <footer className="mx-auto flex max-w-6xl justify-between border-t border-white/15 pt-5 text-xs text-[#BFA282]">
        <span>Professor Cure Private Limited</span>
        <span>Coming soon</span>
      </footer>
    </main>
  );
}
