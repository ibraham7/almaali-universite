import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Box, Dialog, Typography } from '@mui/material';
import { apiClient } from '../../api/client';
import { universityColors as C } from '../../theme/theme';
import { youtubeId, type Topic } from './helpApi';

// صورة محمية بجلسة الدخول؛ الضغط عليها يكبّرها.
export function GuideImage({ id, alt, size }: { id: string; alt: string; size?: number }) {
  const [src, setSrc] = useState(''); const [failed, setFailed] = useState(false); const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true; let url = '';
    apiClient.get<Blob>(`/help/media/${id}`, { responseType: 'blob' }).then((r) => { if (!alive) return; url = URL.createObjectURL(r.data); setSrc(url); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  if (failed) return <Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{tr('theImageCouldNotBeLoaded')}</Typography>;
  if (!src) return <Box sx={{ width: size ?? '100%', height: size ?? 160, borderRadius: '10px', bgcolor: '#EEF2F7' }} />;
  return (
    <>
      <Box component="img" src={src} alt={alt} onClick={() => setOpen(true)} sx={{ cursor: 'zoom-in', borderRadius: '10px', border: `1px solid ${C.border}`, display: 'block', maxWidth: '100%', ...(size ? { width: size, height: size, objectFit: 'cover' } : { maxHeight: 420 }) }} />
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="lg"><Box component="img" src={src} alt={alt} onClick={() => setOpen(false)} sx={{ display: 'block', maxWidth: '100%', cursor: 'zoom-out' }} /></Dialog>
    </>
  );
}

// نص الموضوع: الأسطر المبدوءة برقم ونقطة خطوات متسلسلة، والمبدوءة بشرطة نقاط، والباقي فقرات.
function Body({ text }: { text: string }) {
  return (
    <Box sx={{ display: 'grid', gap: 0.9 }}>
      {text.split('\n').map((l) => l.trim()).filter(Boolean).map((line, i) => {
        const step = /^(\d{1,2})[.)-]\s*(.+)$/.exec(line); const dot = /^[-•]\s*(.+)$/.exec(line);
        if (!step && !dot) return <Typography key={i} sx={{ fontSize: 14, lineHeight: 1.95, color: C.text, overflowWrap: 'anywhere' }}>{line}</Typography>;
        return (
          <Box key={i} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
            {step ? <Box sx={{ flexShrink: 0, width: 25, height: 25, mt: 0.2, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: C.navy, color: '#FFFFFF', fontSize: 12.5, fontWeight: 800 }}>{step[1]}</Box> : <Box sx={{ flexShrink: 0, width: 7, height: 7, mt: 1.3, mx: 1.1, borderRadius: '50%', bgcolor: C.gold }} />}
            <Typography sx={{ fontSize: 14, lineHeight: 1.95, color: C.text, minWidth: 0, overflowWrap: 'anywhere' }}>{step ? step[2] : dot![1]}</Typography>
          </Box>
        );
      })}
    </Box>
  );
}

export function TopicView({ topic }: { topic: Topic }) {
  const video = youtubeId(topic.videoUrl);
  return (
    <Box sx={{ display: 'grid', gap: 1.75, minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Body text={topic.body} />
      {topic.mediaIds.map((id) => <GuideImage key={id} id={id} alt={topic.title} />)}
      {video && <Box component="iframe" title={tr('video2', { title: topic.title })} src={`https://www.youtube-nocookie.com/embed/${video}`} allowFullScreen loading="lazy" sx={{ width: '100%', maxWidth: 720, aspectRatio: '16 / 9', border: 0, borderRadius: '12px' }} />}
    </Box>
  );
}
