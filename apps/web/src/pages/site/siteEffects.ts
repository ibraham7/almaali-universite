import { useEffect } from 'react';

const REDUCE = '(prefers-reduced-motion: reduce)';
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia(REDUCE).matches;

// العناصر التي تظهر تدريجيًا عند التمرير (نفس قائمة التصميم المرجعي حرفيًا).
const REVEAL = '.goal,.vmc,.dep,.annrow,.about-split>*,.tree .nd,.seg,.card,.quote,.st,.cta,.gallery img,details,.timeline div,section.block h2,ul.chk li,.quick .btn,.videos > div,.page-title h1,.back,.toolbar,.tabs,form.f,iframe.map';

// تفاعلات الصفحة كلها (بدون مكتبات) على جذر .rs: شريط التقدم، الهيدر، زر الأعلى، التموّج، ميلان البطاقات، الظهور عند التمرير.
export function useSiteEffects(root: { current: HTMLDivElement | null }) {
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const reduce = reducedMotion();
    const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
    const bar = el.querySelector<HTMLElement>('#progress');
    const top = el.querySelector<HTMLElement>('#totop');
    const head = el.querySelector<HTMLElement>('header.top');
    const onScroll = () => {
      const h = document.documentElement;
      const p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight);
      if (bar) bar.style.transform = `scaleX(${p})`;
      top?.classList.toggle('show', h.scrollTop > 600);
      head?.classList.toggle('scrolled', h.scrollTop > 20);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const onTop = () => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    top?.addEventListener('click', onTop);

    const onClick = (event: MouseEvent) => {
      const b = (event.target as Element).closest?.('.btn');
      if (!b || reduce) return;
      const r = b.getBoundingClientRect();
      const s = document.createElement('span');
      s.className = 'rip';
      s.style.cssText = `left:${event.clientX - r.left}px;top:${event.clientY - r.top}px`;
      b.appendChild(s);
      window.setTimeout(() => s.remove(), 650);
    };
    el.addEventListener('click', onClick);

    const onMove = (event: MouseEvent) => {
      const c = (event.target as Element).closest?.<HTMLElement>('.card');
      if (c && c.classList.contains('in')) {
        const r = c.getBoundingClientRect();
        const x = (event.clientX - r.left) / r.width - 0.5;
        const y = (event.clientY - r.top) / r.height - 0.5;
        c.style.setProperty('--ry', `${x * -8}deg`);
        c.style.setProperty('--rx', `${y * 8}deg`);
        c.style.setProperty('--ty', '-6px');
      }
      const m = (event.target as Element).closest?.<HTMLElement>('.hero .btn');
      if (m) {
        const r = m.getBoundingClientRect();
        m.style.transform = `translate(${(event.clientX - r.left - r.width / 2) * 0.15}px,${(event.clientY - r.top - r.height / 2) * 0.25}px)`;
      }
    };
    // الهيرو: توهّج يتبع المؤشر + بارالاكس خفيف + ميلان الشعار
    const hero = el.querySelector<HTMLElement>('.hero');
    const card = hero?.querySelector<HTMLElement>('.hero-card') ?? null;
    const art = hero?.querySelector<HTMLElement>('.hero-art') ?? null;
    const onHero = (event: MouseEvent) => {
      if (!hero) return;
      const r = hero.getBoundingClientRect();
      const x = (event.clientX - r.left) / r.width;
      const y = (event.clientY - r.top) / r.height;
      hero.style.setProperty('--mx', `${x * 100}%`);
      hero.style.setProperty('--my', `${y * 100}%`);
      hero.style.backgroundPosition = `${50 + (x - 0.5) * 4}% ${50 + (y - 0.5) * 4}%`;
      if (card) card.style.transform = `perspective(900px) rotateY(${(0.5 - x) * 14}deg) rotateX(${(y - 0.5) * 12}deg)`;
      // الحلقات تتحرك بعكس المؤشر (عمق)
      art?.style.setProperty('--hx', String((x - 0.5) * 2));
      art?.style.setProperty('--hy', String((y - 0.5) * 2));
    };
    const onHeroLeave = () => { if (card) card.style.transform = ''; art?.style.setProperty('--hx', '0'); art?.style.setProperty('--hy', '0'); };
    if (hero && fine && !reduce) { hero.addEventListener('mousemove', onHero); hero.addEventListener('mouseleave', onHeroLeave); }
    const onOut = (event: MouseEvent) => {
      const c = (event.target as Element).closest?.<HTMLElement>('.card');
      if (c) { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); c.style.removeProperty('--ty'); }
      const m = (event.target as Element).closest?.<HTMLElement>('.hero .btn');
      if (m) m.style.transform = '';
    };
    if (fine && !reduce) { el.addEventListener('mousemove', onMove); el.addEventListener('mouseout', onOut); }

    // الأقسام ذات الحركة الدائمة (هيرو، دعوة، شهادات، عناوين متدرجة...) توقف حركتها حين تخرج من الشاشة: نفس الشكل بجهد أقل
    let animIo: IntersectionObserver | null = null;
    if (!reduce && 'IntersectionObserver' in window) {
      animIo = new IntersectionObserver((entries) => entries.forEach((entry) => entry.target.classList.toggle('off', !entry.isIntersecting)), { rootMargin: '120px 0px' });
      el.querySelectorAll('.hero,.floatstats,.page-title,section.block.dark,.cta,.hero-art').forEach((node) => animIo?.observe(node));
    }

    // الظهور التدريجي: يُطبَّق على كل ما يُضاف للصفحة لاحقًا أيضًا (بعد وصول البيانات أو تغيير الفلتر).
    const main = el.querySelector<HTMLElement>('#app');
    let io: IntersectionObserver | null = null;
    let timer = 0;
    let index = 0;
    // WeakSet لا الصنف rv: في وضع التطوير (StrictMode) يُعاد تشغيل التأثير والعناصر تحمل rv مسبقًا
    const seen = new WeakSet<HTMLElement>();
    const animSeen = new WeakSet<HTMLElement>();
    const reveal = () => {
      if (!main || !io) return;
      main.querySelectorAll<HTMLElement>(REVEAL).forEach((node) => {
        if (seen.has(node)) return;
        seen.add(node);
        if (!node.classList.contains('rv')) {
          node.classList.add('rv');
          if (node.matches('ul.chk li,.timeline div')) node.classList.add('rv-x');
          if (node.matches('.gallery img,.videos > div,.quick .btn')) node.classList.add('rv-z');
          node.style.transitionDelay = `${(index++ % 4) * 70}ms`;
        }
        if (!node.classList.contains('in')) io?.observe(node);
      });
      main.querySelectorAll<HTMLElement>('section.block.dark,.cta,.floatstats').forEach((node) => {
        if (animSeen.has(node)) return;
        animSeen.add(node);
        animIo?.observe(node);
      });
    };
    let mo: MutationObserver | null = null;
    if ('IntersectionObserver' in window && main) {
      io = new IntersectionObserver((entries) => entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const target = entry.target as HTMLElement;
        target.classList.add('in');
        io?.unobserve(target);
        window.setTimeout(() => { target.style.transitionDelay = ''; }, 900);
      }), { threshold: 0.08 });
      mo = new MutationObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(reveal, 30); });
      mo.observe(main, { childList: true, subtree: true });
      reveal();
    }
    return () => {
      window.removeEventListener('scroll', onScroll);
      top?.removeEventListener('click', onTop);
      el.removeEventListener('click', onClick);
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseout', onOut);
      hero?.removeEventListener('mousemove', onHero);
      hero?.removeEventListener('mouseleave', onHeroLeave);
      window.clearTimeout(timer);
      mo?.disconnect();
      animIo?.disconnect();
      io?.disconnect();
    };
  }, [root]);
}

