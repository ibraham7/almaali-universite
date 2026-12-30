import { tc } from '../i18n';
import { Box, Button, Card, CardContent, CircularProgress, Divider, Fab, IconButton, Stack, TextField, Typography } from '@mui/material';
import Alert from '../components/FeedbackAlert';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useCallback, useEffect, useState } from 'react';

import {
  getAdvisorEnrollmentMessages,
  getStudentEnrollmentMessages,
  sendAdvisorEnrollmentMessage,
  sendStudentEnrollmentMessage,
  type EnrollmentMessage,
} from '../api/enrollmentMessages';

interface Props {
  mode: 'student' | 'advisor';
  approvalId?: string;
  floating?: boolean;
}

function senderLabel(role: string) {
  return role === 'ADVISOR' ? tc('academicAdvisor') : tc('student');
}

function formatMessageDate(value: string) {
  return new Intl.DateTimeFormat('ar', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export default function EnrollmentMessagesPanel({
  mode,
  approvalId,
  floating = false,
}: Props) {
  const [messages, setMessages] = useState<EnrollmentMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [floatingOpen, setFloatingOpen] = useState(false);

  const loadMessages = useCallback(async (silent = false) => {
    if (mode === 'advisor' && !approvalId) return;

    try {
      if (!silent) setLoading(true);
      setError('');
      const data =
        mode === 'student'
          ? await getStudentEnrollmentMessages()
          : await getAdvisorEnrollmentMessages(approvalId!);
      setMessages(data);
    } catch {
      setMessages([]);
      if (mode === 'advisor') {
        setError(tc('theRegistrationRequestMessagesCouldNot'));
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [approvalId, mode]);

  useEffect(() => {
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(true), 8000);
    return () => window.clearInterval(timer);
  }, [loadMessages]);

  const send = async () => {
    const message = text.trim();
    if (!message || (mode === 'advisor' && !approvalId)) return;

    try {
      setSending(true);
      setError('');

      if (mode === 'student') {
        await sendStudentEnrollmentMessage(message);
      } else {
        await sendAdvisorEnrollmentMessage(approvalId!, message);
      }

      setText('');
      await loadMessages();
    } catch {
      setError(tc('theMessageCouldNotBeSent'));
    } finally {
      setSending(false);
    }
  };

  if (floating && !floatingOpen) {
    return (
      <Fab
        color="primary"
        aria-label={tc('openRegistrationRequestMessages')}
        onClick={() => setFloatingOpen(true)}
        sx={{
          position: 'fixed',
          insetInlineStart: { xs: 16, md: 28 },
          bottom: 'calc(16px + env(safe-area-inset-bottom))',
          zIndex: 1250,
        }}
      >
        <ChatBubbleOutlineRoundedIcon />
      </Fab>
    );
  }

  return (
    <Card
      sx={
        floating
          ? {
              position: 'fixed',
              insetInlineStart: { xs: 12, md: 28 },
              bottom: 'calc(12px + env(safe-area-inset-bottom))',
              zIndex: 1250,
              width: { xs: 'calc(100vw - 24px)', sm: 360 },
              maxHeight: { xs: 'min(72dvh, 560px)', sm: 470 },
              boxShadow: '0 16px 45px rgba(0,0,0,0.18)',
            }
          : { mt: 2 }
      }
    >
      <CardContent sx={{ p: '18px !important' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
          <ChatBubbleOutlineRoundedIcon color="primary" />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700 }}>
              {tc('messagesAboutTheRegistrationRequest')}
            </Typography>
            <Typography color="text.secondary" sx={{ fontSize: 11.5 }}>
              {tc('theseMessagesRelateToTheCurrent')}
            </Typography>
          </Box>
          {floating && (
            <IconButton
              aria-label={tc('closeMessages')}
              onClick={() => setFloatingOpen(false)}
              size="small"
            >
              <CloseRoundedIcon />
            </IconButton>
          )}
        </Stack>

        <Divider sx={{ mb: 1.5 }} />

        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}

        <Box
          sx={{
            maxHeight: floating ? 220 : 260,
            minHeight: 90,
            overflowY: 'auto',
            paddingInlineStart: 0.5,
            mb: 1.5,
          }}
        >
          {loading ? (
            <Box sx={{ py: 3, display: 'grid', placeItems: 'center' }}>
              <CircularProgress size={24} />
            </Box>
          ) : messages.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center', fontSize: 13 }}>
              {tc('noMessagesYet')}
            </Typography>
          ) : (
            <Stack spacing={1}>
              {messages.map((message) => {
                const mine =
                  (mode === 'student' && message.senderRole === 'STUDENT') ||
                  (mode === 'advisor' && message.senderRole === 'ADVISOR');

                return (
                  <Box
                    key={message.id}
                    sx={{
                      alignSelf: mine ? 'flex-start' : 'flex-end',
                      maxWidth: '88%',
                      px: 1.4,
                      py: 1,
                      borderRadius: 2,
                      bgcolor: mine ? 'primary.main' : 'action.hover',
                      color: mine ? 'primary.contrastText' : 'text.primary',
                    }}
                  >
                    <Typography sx={{ fontSize: 11, fontWeight: 700, opacity: 0.8 }}>
                      {senderLabel(message.senderRole)}
                    </Typography>
                    <Typography sx={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>
                      {message.message}
                    </Typography>
                    <Typography sx={{ mt: 0.4, fontSize: 9.5, opacity: 0.7 }}>
                      {formatMessageDate(message.createdAt)}
                    </Typography>
                  </Box>
                );
              })}
            </Stack>
          )}
        </Box>

        <Stack direction="row" spacing={1}>
          <TextField
            fullWidth
            size="small"
            placeholder={tc('writeAMessage')}
            value={text}
            disabled={sending}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <Button
            variant="contained"
            disabled={sending || !text.trim()}
            onClick={() => void send()}
            sx={{ minWidth: 48 }}
          >
            {sending ? <CircularProgress size={18} color="inherit" /> : <SendRoundedIcon />}
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
