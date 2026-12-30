import { ARROW, isRtl } from '../../i18n';
import { NEXT_KEY, PREV_KEY } from './siteStyles';
import { tr } from './i18n';
import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from './siteEffects';

// عدّاد الأرقام: يعدّ من الصفر عند ظهوره ويتوقف على القيمة الأصلية كما هي مكتوبة.
export function CountNum({ value }: { value: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    const n = parseFloat(value.replace(/[^\d.]/g, ''));
    if (!el || Number.isNaN(n) || reducedMotion() || !('IntersectionObserver' in window)) return undefined;
    const fmt = value.includes(',') ? (v: number) => Math.round(v).toLocaleString('en') : (v: number) => String(Math.round(v));
    el.textContent = fmt(0);
    let iv = 0;
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      const t0 = Date.now();
      iv = window.setInterval(() => {
        const k = Math.min(1, (Date.now() - t0) / 1600);
        el.textContent = k < 1 ? fmt(n * (1 - (1 - k) ** 3)) : value;
        if (k >= 1) window.clearInterval(iv);
      }, 30);
    });
    io.observe(el);
    return () => { io.disconnect(); window.clearInterval(iv); el.textContent = value; };
  }, [value]);
  return <b ref={ref}>{value}</b>;
}

// نص طويل بقصّ متدرّج مع «قراءة المزيد» (نفس سلوك التصميم).
export function Expand({ text, limit = 230 }: { text: string; limit?: number }) {
  const long = text.length > limit;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  // نص قصير يتّسع بالقص كاملًا: نلغي القص وزر «قراءة المزيد» (كما بالتصميم المرجعي)
  useEffect(() => {
    const t = ref.current;
    if (long && t && t.scrollHeight <= t.clientHeight + 4) { t.removeAttribute('data-c'); if (btn.current) btn.current.hidden = true; }
  }, [long, text]);
  const toggle = () => {
    const t = ref.current;
    if (!t) return;
    const next = !open;
    t.classList.toggle('open', next);
    t.style.maxHeight = next ? `${t.scrollHeight}px` : '';
    setOpen(next);
  };
  return (
    <div className="exp">
      <p className="exp-t" ref={ref} data-c={long ? '' : undefined} style={{ whiteSpace: 'pre-line' }}>{text}</p>
      {long && <button className="link" type="button" ref={btn} onClick={toggle}>{open ? tr('showLess') : tr('readMore')}</button>}
    </div>
  );
}

// شهادات: سلايدر بؤري (شريحة كبيرة + معاينة جانبية) مع كتابة كلمة كلمة وشريط تقدّم.
export function TestimonialSlider({ items }: { items: Array<{ text: string; name: string; role: string }> }) {
  const n = items.length;
  const DUR = 6000;
  const reduce = reducedMotion();
  const [cur, setCur] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const go = (i: number) => setCur(((i % n) + n) % n);
  // لا نقلّب الشرائح والسلايدر خارج الشاشة
  useEffect(() => {
    const node = box.current;
    if (!node || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver((entries) => setVisible(entries[0].isIntersecting));
    io.observe(node);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (paused || !visible || reduce || n < 2) return undefined;
    const timer = window.setTimeout(() => setCur((c) => (c + 1) % n), DUR);
    return () => window.clearTimeout(timer);
  }, [cur, paused, visible, reduce, n]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === NEXT_KEY) setCur((c) => (c + 1) % n);
      if (event.key === PREV_KEY) setCur((c) => (c - 1 + n) % n);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [n]);
  return (
    <div
      className="tslider" ref={box} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onTouchStart={(event) => { touchX.current = event.touches[0].clientX; setPaused(true); }}
      onTouchEnd={(event) => {
        if (touchX.current !== null) { const d = event.changedTouches[0].clientX - touchX.current; if (Math.abs(d) > 40) go(cur + ((d > 0) === isRtl ? 1 : -1)); }
        touchX.current = null; setPaused(false);
      }}
    >
      <div className="tstage">
        {items.map((it, k) => {
          let d = k - cur;
          if (d > n / 2) d -= n;
          if (d < -n / 2) d += n;
          const on = d === 0;
          return (
            <article key={`${it.name}-${k}`} className={`tslide${on ? ' on' : ''}`} data-pos={Math.abs(d) > 1 ? 'x' : d} onClick={() => { if (!on) go(k); }}>
              <span className="tq">”</span>
              <p className="tt" dir={isRtl ? undefined : 'auto'} key={on ? 'on' : 'off'}>
                {it.text.split(' ').map((word, w) => <span key={w} style={reduce ? { opacity: 1, transform: 'none', animation: 'none' } : { animationDelay: `${w * 45}ms` }}>{word}{' '}</span>)}
              </p>
              <div className="tby"><span className="tav">{it.name.trim().charAt(0)}</span><div><b>{it.name}</b><small>{it.role}</small></div></div>
            </article>
          );
        })}
      </div>
      <div className="tnav">
        <button type="button" aria-label={tr('previous')} onClick={() => go(cur - 1)}>{isRtl ? '→' : '←'}</button>
        <div className="tdots">{items.map((_, k) => <button key={k} type="button" aria-label={tr('testimonial', { v0: k + 1 })} className={k === cur ? 'on' : ''} onClick={() => go(k)} />)}</div>
        <button type="button" aria-label={tr('next')} onClick={() => go(cur + 1)}>{ARROW}</button>
      </div>
      <div className="tbar"><i key={cur} style={reduce ? { transform: 'scaleX(1)' } : { animation: `tfill ${DUR}ms linear forwards`, animationPlayState: paused ? 'paused' : 'running' }} /></div>
    </div>
  );
}
