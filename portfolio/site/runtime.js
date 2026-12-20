'use strict';
(() => {
  // Fetch on intent. One engine can serve the sketch, plate and arm together.
  const engine = document.currentScript.dataset.engine;
  const pending = new Map();
  function load(src) {
    if (!pending.has(src)) {
      const script = document.createElement('script');
      // The atlas is independent. A slow 3D request must not hold it up.
      script.async = true;
      script.src = src;
      const ready = new Promise((resolve, reject) => {
        script.onload = () => resolve();
        script.onerror = () => {
          pending.delete(src);
          script.remove();
          reject(new Error('Unable to load ' + src));
        };
      });
      pending.set(src, ready);
      document.head.append(script);
    }
    return pending.get(src);
  }
  window.portfolioScript = load;
  window.ensurePortfolioEngine = () => load(engine);

  // Defer chapter fonts until the reader approaches or follows a direct link.
  function chapterFonts(id, href) {
    let ready;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) load();
    }, {rootMargin:'950px 0px'});
    function load() {
      if (ready) return ready;
      observer.disconnect();
      ready = new Promise(resolve => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.onload = link.onerror = () => resolve();
        document.head.append(link);
      });
      return ready;
    }
    observer.observe(document.getElementById(id));
    return load;
  }
  const journal = chapterFonts('about', 'portfolio/site/journal-fonts.css');
  const night = chapterFonts('after-hours', 'portfolio/drive/fonts.css');
  function prepare(hash) {
    if (hash === '#about' || hash === '#writing') journal();
    if (hash === '#after-hours' || hash === '#contact') night();
  }
  prepare(location.hash);
  document.addEventListener('click', event => prepare(event.target.closest('a')?.hash), true);
  window.prepareReadingFonts = journal;
})();
