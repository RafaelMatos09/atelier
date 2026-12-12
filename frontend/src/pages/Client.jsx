import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Chat } from '../components/Chat.jsx';
import { brl, longDay, paymentText, waitingText } from '../format.js';
import { usePoll, useTitle } from '../hooks.js';

const GROUPS = [
  ['cabelo', 'Cabelo'],
  ['barba', 'Barba'],
  ['combo', 'Cabelo e barba'],
];

function chairCopy(chair, open) {
  if (open?.status === 'cutting') return 'Seu corte já começou.';
  const wait = waitingText(chair?.waiting || 0);
  if (chair?.state === 'busy' && chair.current) {
    return `${chair.current.firstName} está na cadeira · ${chair.current.serviceName}. ${wait}`;
  }
  return `Ninguém sendo atendido. ${wait}`;
}

export function Client() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [services, setServices] = useState(null);
  const [chair, setChair] = useState(null);
  const [mine, setMine] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useTitle('Cortes');

  const load = useCallback(async () => {
    try {
      const [menu, board, own] = await Promise.all([
        api('/api/services'),
        api('/api/chair'),
        user ? api('/api/orders/mine') : Promise.resolve(null),
      ]);
      setServices(menu.services);
      setChair(board);
      setMine(own);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [user]);

  usePoll(load, 4000);

  useEffect(() => {
    if (!user || user.role !== 'client') {
      setConversationId(null);
      return undefined;
    }
    let on = true;
    api('/api/chat/mine')
      .then((thread) => {
        if (on) setConversationId(thread.id);
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [user]);

  const open = mine?.open || null;
  const groups = GROUPS.map(([key, label]) => ({
    key,
    label,
    items: (services || []).filter((service) => service.category === key),
  })).filter((group) => group.items.length);

  async function create(serviceId, usePlan) {
    setSending(true);
    setError('');
    try {
      const result = await api('/api/orders', {
        method: 'POST',
        body: { serviceId, usePlan },
      });
      setDraft(null);
      if (result.paymentId) {
        navigate(`/pagamento/${result.paymentId}`);
        return;
      }
      await refresh();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  function ask(service) {
    if (!user) {
      navigate('/entrar');
      return;
    }
    if (user.role !== 'client') return;
    if (open) {
      setError('Você já tem um atendimento em aberto.');
      return;
    }
    setError('');
    if ((user.subscription?.cutsLeft || 0) > 0) {
      setDraft(service);
      return;
    }
    create(service.id, false);
  }

  async function cancel() {
    if (!open) return;
    setError('');
    try {
      await api(`/api/orders/${open.id}/cancel`, { method: 'POST' });
      await refresh();
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const headline = open?.status === 'cutting'
    ? 'Sua vez'
    : chair?.state === 'busy'
      ? 'Em atendimento'
      : 'Livre';

  const remaining = user?.subscription?.cutsLeft;

  return (
    <div>
      <section aria-live="polite">
        <p className="eyebrow">A cadeira</p>
        <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">{headline}</h1>
        <p className="mt-4 max-w-md text-pretty text-sm leading-6">{chairCopy(chair, open)}</p>
        {user?.subscription && (
          <p className="mt-5 text-sm text-mute">
            {remaining === 1 ? '1 atendimento restante' : `${remaining} atendimentos restantes`}
            {user.subscription.cancelAtPeriodEnd ? ` · encerra em ${longDay(user.subscription.periodEnd)}` : ''}
          </p>
        )}
      </section>

      {open && (
        <section className="mt-10 border-y border-line py-4">
          <p className="eyebrow">Seu atendimento</p>
          <p className="mt-2 text-sm">
            {open.serviceName}
            {open.status === 'cutting' && ' · você está na cadeira'}
            {open.status === 'waiting' && open.position ? ` · ${open.position}º da espera` : ''}
            {` · ${paymentText(open)}`}
          </p>
          <div className="mt-3 flex gap-5 text-sm">
            {open.paymentMethod !== 'plan' && open.paymentStatus !== 'paid' && open.paymentId && (
              <Link to={`/pagamento/${open.paymentId}`} className="underline underline-offset-4">Pagar</Link>
            )}
            {open.status === 'waiting' && (
              <button type="button" className="text-mute underline underline-offset-4" onClick={cancel}>
                Sair da fila
              </button>
            )}
          </div>
        </section>
      )}

      {draft && (
        <section className="mt-10 border-y border-line py-5">
          <p className="eyebrow">Como pagar</p>
          <p className="mt-2">{draft.name}</p>
          <p className="text-sm text-mute">{brl(draft.priceCents)}</p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <button type="button" className="underline underline-offset-4" disabled={sending} onClick={() => create(draft.id, true)}>
              Usar o plano
            </button>
            <button type="button" className="underline underline-offset-4" disabled={sending} onClick={() => create(draft.id, false)}>
              Pagar com Pix
            </button>
            <button type="button" className="text-mute" onClick={() => setDraft(null)}>Cancelar</button>
          </div>
        </section>
      )}

      {error && <p className="mt-6 text-sm">{error}</p>}

      {services === null && !error && <p className="mt-16 text-sm text-mute">Carregando</p>}

      {groups.map((group) => (
        <section key={group.key} className="mt-14">
          <h2 className="eyebrow">{group.label}</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-b border-line text-left">
              <thead className="sr-only">
                <tr>
                  <th>Serviço</th>
                  <th>Tempo</th>
                  <th>Valor</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {group.items.map((service) => (
                  <tr key={service.id} className="border-t border-line">
                    <td className="py-4 pr-4 align-top">
                      <p>{service.name}</p>
                      <p className="mt-1 text-sm text-mute">{service.description}</p>
                    </td>
                    <td className="whitespace-nowrap py-4 pr-4 text-right align-top text-sm text-mute">
                      {service.durationMinutes} min
                    </td>
                    <td className="whitespace-nowrap py-4 pr-4 text-right align-top text-sm tabular-nums">
                      {brl(service.priceCents)}
                    </td>
                    <td className="py-4 text-right align-top">
                      {user?.role === 'admin' ? null : (
                        <button type="button" className="text-sm underline underline-offset-4" onClick={() => ask(service)}>
                          Pedir
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {mine?.recent?.length > 0 && (
        <section className="mt-14">
          <h2 className="eyebrow">Anteriores</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {mine.recent.map((order) => (
              <li key={order.id} className="flex items-baseline justify-between py-3 text-sm">
                <span>{order.serviceName}</span>
                <span className="text-mute">{longDay(order.finishedAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {user?.role === 'client' && (
        <section className="mt-16">
          <h2 className="eyebrow">Conversa</h2>
          <div className="mt-4">
            <Chat conversationId={conversationId} empty="Entre para falar com a barbearia." />
          </div>
        </section>
      )}
    </div>
  );
}
