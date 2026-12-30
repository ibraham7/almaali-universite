import { LIST_SEPARATOR } from '../../i18n';
import { tr } from './i18n';
import { useState, type FormEvent } from 'react';
import axios from 'axios';
import { sendSiteMessage, useSiteContent } from '../../api/site';
import { Block, SitePage, SocialTags } from './siteTheme';

// التواصل: بيانات الجامعة من لوحة الموقع (ما فاضي يُخفى) + نموذج رسالة تصل للوحة الموقع.
export default function ContactPage() {
  const { content } = useSiteContent();
  const s = content?.settings ?? {};
  const hasSocial = Object.keys(s).some((key) => key.startsWith('social'));
  const mapOk = /^https:\/\/((www\.)?google\.[a-z.]+\/maps\/embed|www\.openstreetmap\.org\/export\/embed\.html)/i.test(s.contactMapUrl ?? '');
  const hasInfo = Boolean(s.contactAddress || s.contactPhone || s.contactEmail || s.contactHours || hasSocial || s.contactMapUrl);
  const [form, setForm] = useState({ name: '', contact: '', subject: '', message: '', website: '' });
  const [state, setState] = useState<{ kind: 'idle' | 'sending' | 'done' | 'error'; text?: string }>({ kind: 'idle' });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState({ kind: 'sending' });
    try {
      await sendSiteMessage(form);
      setForm({ name: '', contact: '', subject: '', message: '', website: '' });
      setState({ kind: 'done' });
    } catch (error) {
      const message = axios.isAxiosError(error) ? (error.response?.status === 429 ? tr('youHaveSentTooManyMessages') : (Array.isArray(error.response?.data?.message) ? error.response?.data?.message.join(LIST_SEPARATOR) : error.response?.data?.message)) : undefined;
      setState({ kind: 'error', text: message || tr('theMessageCouldNotBeSent') });
    }
  }
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });

  return (
    <SitePage title={tr('contactUs')}>
      <Block>
        <div className="two contact-grid" style={hasInfo ? undefined : { gridTemplateColumns: '1fr', maxWidth: 680 }}>
          {hasInfo && (
            <div className="cinfo">
              {s.contactAddress && <p>📍 {s.contactAddress}</p>}
              {s.contactPhone && <p>📞 <a href={`tel:${s.contactPhone.replace(/\s/g, '')}`}><span dir="ltr">{s.contactPhone}</span></a></p>}
              {s.contactEmail && <p>✉️ <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></p>}
              {s.contactHours && <p>🕒 {s.contactHours}</p>}
              <SocialTags settings={s} />
              {mapOk && <div className="mapbox"><iframe className="map" title={tr('locationMap')} src={s.contactMapUrl} loading="lazy" referrerPolicy="no-referrer" /></div>}
              {s.contactMapUrl && !mapOk && <p><a href={s.contactMapUrl} target="_blank" rel="noopener noreferrer">{tr('viewTheLocationOnTheMap')}</a></p>}
            </div>
          )}
          <form className="f" onSubmit={submit}>
            <h2 style={{ marginTop: 0 }}>{tr('sendUsAMessage')}</h2>
            <label htmlFor="cf-name">{tr('name')}</label><input id="cf-name" required maxLength={120} value={form.name} onChange={set('name')} />
            <label htmlFor="cf-contact">{tr('emailOrPhoneNumber')}</label><input id="cf-contact" required maxLength={120} value={form.contact} onChange={set('contact')} />
            <label htmlFor="cf-subject">{tr('subject')}</label><input id="cf-subject" maxLength={200} value={form.subject} onChange={set('subject')} />
            <label htmlFor="cf-message">{tr('message')}</label><textarea id="cf-message" rows={5} required maxLength={3000} value={form.message} onChange={set('message')} />
            {/* فخ للروبوتات: مخفي عن المستخدم وقارئات الشاشة، ويجب أن يبقى فارغًا */}
            <div className="hp" aria-hidden><label>{tr('website')}<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} /></label></div>
            <p className="fsend"><button className="btn" type="submit" disabled={state.kind === 'sending'}>{state.kind === 'sending' ? tr('sending') : tr('send')}</button></p>
            {state.kind === 'done' && <div className="ok" role="status">{tr('weHaveReceivedYourMessageAnd')}</div>}
            {state.kind === 'error' && <div className="err" role="alert">{state.text}</div>}
          </form>
        </div>
      </Block>
    </SitePage>
  );
}
