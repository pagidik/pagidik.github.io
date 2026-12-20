'use strict';
(() => {
  // Fetch on intent. One engine can serve the sketch, plate and arm together.
  const engine = document.currentScript.dataset.engine;
  const pending = new Map();
  function load(src) {
    if (!pending.has(src)) {
      const script = document.createElement('script');
      // Parallel downloads with ordered execution for the sketch dependencies.
      script.async = false;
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

  // Load the two distinct chapter typefaces as the reader approaches them.
  function chapterFonts(id, href) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      document.head.append(link);
    }, {rootMargin:'950px 0px'});
    observer.observe(document.getElementById(id));
  }
  chapterFonts('about', 'portfolio/site/journal-fonts.css');
  chapterFonts('after-hours', 'portfolio/drive/fonts.css');
})();
