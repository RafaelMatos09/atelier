import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Chat } from '../components/Chat.jsx';
import { hm, paymentText, waitingText } from '../format.js';
import { usePoll, useTitle } from '../hooks.js';

export function Admin() {
  const [board, setBoard] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [chatId, setChatId] = useState(null);
  const [error, setError] = useState('');
  const [acting, setActing] = useState(false);

  useTitle('Fila');

  const load = useCallback(async () => {
    try {
      const [orders, chat] = await Promise.all([
        api('/api/orders'),
        api('/api/chat'),
      ]);
      setBoard(orders);
      setConversations(chat.conversations);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  usePoll(load, 4000);

  useEffect(() => {
    if (!chatId && board?.cutting?.conversationId) {
      setChatId(board.cutting.conversationId);
    }
  }, [board, chatId]);

  async function run(action) {
    if (acting) return;
    setActing(true);
    setError('');
    try {
      await action();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setActing(false);
    }
  }

  async function talk(order) {
    try {
      if (order.conversationId) {
        setChatId(order.conversationId);
      } else {
        const data = await api('/api/chat/open', {
          method: 'POST',
          body: { clientId: order.clientId },
        });
        setChatId(data.conversationId);
      }
      document.getElementById('conversa')?.scrollIntoView({ block: 'start' });
    } catch (err) {
      setError(err.message);
    }
  }

  if (!board && !error) return <p className="text-sm text-mute">Carregando</p>;
  if (!board) return <p className="text-sm">{error}</p>;

  const cutting = board.cutting;

  return (
    <div className="grid gap-16 lg:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.85fr)]">
      <div>
        <section aria-live="polite">
          <p className="eyebrow">A cadeira</p>
          <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">
            {cutting ? 'Em atendimento' : 'Livre'}
          </h1>
          {cutting ? (
            <>
              <p className="mt-4 text-sm">
                {cutting.clientName} · {cutting.serviceName}
              </p>
              <p className="mt-1 text-sm text-mute">desde {hm(cutting.startedAt)} · {paymentText(cutting)}</p>
              <button
                type="button"
                className="btn mt-6"
                disabled={acting}
                onClick={() => run(() => api('/api/chair/release', { method: 'POST' }))}
              >
                Livre para o próximo
              </button>
            </>
          ) : (
            <p className="mt-4 text-sm text-mute">{waitingText(board.waiting.length)}</p>
          )}
        </section>

        {error && <p className="mt-6 text-sm">{error}</p>}

        <section className="mt-14">
          <h2 className="eyebrow">Espera</h2>
          {board.waiting.length === 0 ? (
            <p className="mt-4 text-sm text-mute">Nenhum pedido agora.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {board.waiting.map((order) => (
                <li key={order.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-baseline sm:justify-between">
                  <div>
                    <p>{order.clientName}</p>
                    <p className="mt-1 text-sm text-mute">
                      {order.serviceName} · {paymentText(order)} · {hm(order.createdAt)}
                    </p>
                    {order.phone && <p className="text-sm text-mute">{order.phone}</p>}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                    {!cutting && (
                      <button
                        type="button"
                        className="underline underline-offset-4"
                        disabled={acting}
                        onClick={() => run(() => api(`/api/orders/${order.id}/cutting`, { method: 'POST' }))}
                      >
                        Estou cortando
                      </button>
                    )}
                    {order.paymentId && order.paymentStatus !== 'paid' && (
                      <button
                        type="button"
                        className="underline underline-offset-4"
                        disabled={acting}
                        onClick={() => run(() => api(`/api/payments/${order.paymentId}/confirm`, { method: 'POST' }))}
                      >
                        Confirmar Pix
                      </button>
                    )}
                    <button type="button" className="underline underline-offset-4" onClick={() => talk(order)}>
                      Conversar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {board.doneToday.length > 0 && (
          <section className="mt-14">
            <h2 className="eyebrow">Encerrados hoje</h2>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {board.doneToday.map((order) => (
                <li key={order.id} className="flex items-baseline justify-between gap-4 py-3 text-sm">
                  <span>{order.clientName}</span>
                  <span className="text-mute">
                    {order.serviceName} · {hm(order.finishedAt)}
                    {order.paymentStatus !== 'paid' && order.paymentId && (
                      <>
                        {' · '}
                        <Link to={`/pagamento/${order.paymentId}`} className="underline underline-offset-4">Pix</Link>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside id="conversa">
        <h2 className="eyebrow">Conversa</h2>
        {conversations.length > 0 && (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {conversations.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setChatId(item.id)}
                  className={`flex w-full items-baseline justify-between gap-3 py-3 text-left text-sm ${chatId === item.id ? 'border-l border-ink pl-3' : ''}`}
                >
                  <span className="shrink-0">
                    {item.clientName}
                    {item.unread > 0 && <span className="ml-3 text-[11px] uppercase tracking-[0.16em]">· nova</span>}
                  </span>
                  {item.lastBody && <span className="min-w-0 truncate text-mute">{item.lastBody}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6">
          <Chat
            key={chatId || 'none'}
            conversationId={chatId}
            empty="Escolha um cliente na fila para conversar."
          />
        </div>
      </aside>
    </div>
  );
}
