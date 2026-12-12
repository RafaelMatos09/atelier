import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { firstName, hm } from '../format.js';
import { usePoll } from '../hooks.js';

export function Chat({ conversationId, empty = 'Nenhuma conversa aberta.' }) {
  const { user } = useAuth();
  const [thread, setThread] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const boxRef = useRef(null);

  const load = useCallback(async () => {
    if (!conversationId) return;
    try {
      const data = await api(`/api/chat/${conversationId}/messages`);
      setThread(data);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [conversationId]);

  usePoll(load, 3000);

  useEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [thread?.messages?.length]);

  if (!conversationId) {
    return <p className="text-sm text-mute">{empty}</p>;
  }

  async function send(event) {
    event.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError('');
    try {
      await api(`/api/chat/${conversationId}/messages`, { method: 'POST', body: { body } });
      setText('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const messages = thread?.messages || [];

  return (
    <div>
      {thread?.clientName && user?.role === 'admin' && (
        <p className="text-sm">{thread.clientName}</p>
      )}
      <div ref={boxRef} className="mt-4 max-h-80 space-y-4 overflow-y-auto">
        {thread && messages.length === 0 && (
          <p className="text-sm text-mute">Nenhuma mensagem ainda.</p>
        )}
        {messages.map((message) => {
          const mine = message.senderId === user?.id;
          return (
            <article key={message.id} className={mine ? 'text-right' : ''}>
              <p className="text-[11px] uppercase tracking-[0.16em] text-mute">
                {mine ? 'Você' : firstName(message.senderName)}
                {' · '}
                {hm(message.createdAt)}
              </p>
              <p className="mt-1 text-sm leading-6">{message.body}</p>
            </article>
          );
        })}
      </div>
      <form onSubmit={send} className="mt-4 flex items-end gap-4 border-t border-line pt-3">
        <input
          className="field"
          value={text}
          maxLength={500}
          placeholder="Mensagem"
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="shrink-0 text-sm underline underline-offset-4" disabled={sending || !text.trim()}>
          Enviar
        </button>
      </form>
      {error && <p className="mt-3 text-sm">{error}</p>}
    </div>
  );
}
