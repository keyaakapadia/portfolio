// Case pages: a Back pill once the header scrolls away, a View pill that turns to glass
// when it sticks, blocks that resolve from blur as they arrive, and brief text that
// folds behind "More…" on phones.
(() => {
  const main = document.querySelector('main.proj');
  if (!main || !main.querySelector('.case-head')) return;
  const px = name => (window.pxIcon ? window.pxIcon(name) : document.createTextNode(''));

  // Back
  const nav = document.querySelector('header.nav');
  const back = document.createElement('a');
  back.className = 'case-back';
  back.href = new URL('../../index.html#work', document.currentScript.src).href;
  back.append(px('back'), 'Work');
  back.setAttribute('aria-label', 'Back to work');
  document.body.append(back);
  if (nav) new IntersectionObserver(([e]) => back.classList.toggle('on', !e.isIntersecting)).observe(nav);

  // View: glass + shadow only while it's riding over the page
  const view = main.querySelector('.case-view');
  if (view) {
    const s = document.createElement('i');
    s.className = 'case-sentinel';
    s.setAttribute('aria-hidden', 'true');
    view.before(s);
    new IntersectionObserver(([e]) => {
      view.classList.toggle('stuck', !e.isIntersecting && e.boundingClientRect.top < 14);
    }, { rootMargin: '-14px 0px 0px 0px' }).observe(s);
  }

  // Arrivals: only what starts below the fold, so nothing on screen ever blinks out
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    main.querySelectorAll('.block, .tx, .feat > div, .brief-row, .chapter, .sheet').forEach(el => {
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.classList.add('rv');
      io.observe(el);
    });
  }

  // More…: phones see three lines, then a toggle if there's more to read
  const phone = matchMedia('(max-width: 700px)');
  const bodies = [...main.querySelectorAll('.brief-body')].map(b => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'brief-more';
    btn.textContent = 'More…';
    btn.hidden = true;
    btn.addEventListener('click', () => {
      const open = b.classList.toggle('open');
      btn.textContent = open ? 'Less' : 'More…';
      btn.setAttribute('aria-expanded', String(open));
    });
    b.after(btn);
    return [b, btn];
  });
  const fit = () => bodies.forEach(([b, btn]) => {
    if (b.classList.contains('open')) return;
    btn.hidden = !phone.matches || b.scrollHeight <= b.clientHeight + 1;
  });
  fit();
  phone.addEventListener('change', fit);
  if (document.fonts) document.fonts.ready.then(fit);
  let t;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fit, 150); });
})();
