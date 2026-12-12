import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { brl } from '../format.js';
import { usePoll, useTitle } from '../hooks.js';

function statusLine(payment) {
  if (payment.status === 'paid' && payment.kind === 'subscription') return 'Plano ativo pelos próximos 30 dias.';
  if (payment.status === 'paid') return 'Pagamento confirmado.';
  if (payment.status === 'informed') return 'Avisamos o caixa. A confirmação aparece aqui.';
  if (payment.status === 'cancelled') return 'Este pagamento foi cancelado.';
  return 'Pague o valor abaixo. Depois avise que já pagou.';
}

function Copy({ value, label }) {
  const [done, setDone] = useState(false);

  return (
    <button
      type="button"
      className="shrink-0 text-sm underline underline-offset-4"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? 'Copiado' : label}
    </button>
  );
}

export function Payment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refresh } = useAuth();
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const refreshed = useRef(false);

  useTitle('Pagamento');

  const load = useCallback(async () => {
    try {
      const data = await api(`/api/payments/${id}`);
      setPayment(data);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  usePoll(load, 4000);

  useEffect(() => {
    setPayment(null);
    setSending(false);
    refreshed.current = false;
    load();
  }, [id, load]);

  useEffect(() => {
    if (payment?.status === 'paid' && !refreshed.current) {
      refreshed.current = true;
      refresh().catch(() => {});
    }
  }, [payment?.status, refresh]);

  async function inform() {
    setSending(true);
    setError('');
    try {
      await api(`/api/payments/${id}/inform`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function confirm() {
    setSending(true);
    setError('');
    try {
      await api(`/api/payments/${id}/confirm`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function usePlan() {
    setSending(true);
    setError('');
    try {
      await api(`/api/orders/${payment.order.id}/use-plan`, { method: 'POST' });
      await refresh();
      navigate('/');
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  }

  async function subscribe() {
    setSending(true);
    setError('');
    try {
      const result = await api('/api/subscriptions', {
        method: 'POST',
        body: { planId: payment.offer.id },
      });
      navigate(`/pagamento/${result.paymentId}`);
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  }

  if (!payment && !error) return <p className="text-sm text-mute">Carregando</p>;
  if (!payment) return <p className="text-sm">{error}</p>;

  const showPix = payment.status === 'pending' || payment.status === 'informed';
  const canInform = user?.id && payment.status === 'pending' && user.role === 'client';
  const canConfirm = user?.role === 'admin' && payment.status !== 'paid' && payment.status !== 'cancelled';
  const canUsePlan = user?.role === 'client'
    && payment.kind === 'order'
    && payment.status !== 'paid'
    && payment.status !== 'cancelled'
    && (user.subscription?.cutsLeft || 0) > 0;

  return (
    <div>
      <p className="eyebrow">Pagamento</p>
      <h1 className="mt-3 font-serif text-4xl tracking-tight">{payment.description}</h1>
      <p className="mt-4 font-serif text-3xl tabular-nums">{brl(payment.amountCents)}</p>
      <p className="mt-4 max-w-md text-sm leading-6">{statusLine(payment)}</p>

      {showPix && payment.pixKey && (
        <section className="mt-10">
          <div className="flex items-baseline justify-between gap-4 border-t border-line py-4">
            <div>
              <p className="eyebrow">Chave Pix</p>
              <p className="mt-2 text-sm break-all">{payment.pixKey}</p>
            </div>
            <Copy value={payment.pixKey} label="Copiar" />
          </div>
          {payment.pixPayload && (
            <div className="border-t border-line py-4">
              <div className="flex items-baseline justify-between gap-4">
                <p className="eyebrow">Copia e cola</p>
                <Copy value={payment.pixPayload} label="Copiar" />
              </div>
              <p className="mt-3 break-all text-xs leading-5 text-mute">{payment.pixPayload}</p>
            </div>
          )}
        </section>
      )}

      {showPix && !payment.pixKey && (
        <p className="mt-8 text-sm">A chave Pix ainda não foi configurada.</p>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        {canInform && (
          <button type="button" className="btn" disabled={sending} onClick={inform}>Já paguei</button>
        )}
        {canConfirm && (
          <button type="button" className="btn" disabled={sending} onClick={confirm}>Confirmar Pix</button>
        )}
        {payment.status === 'paid' && (
          <Link to="/" className="text-sm underline underline-offset-4">Voltar para a fila</Link>
        )}
      </div>

      {canUsePlan && (
        <p className="mt-8 text-sm">
          <button type="button" className="underline underline-offset-4" disabled={sending} onClick={usePlan}>
            Usar um atendimento do plano · {user.subscription.cutsLeft} restantes
          </button>
        </p>
      )}

      {error && <p className="mt-6 text-sm">{error}</p>}

      {payment.offer && (
        <section className="mt-16 border-t border-line pt-10">
          <p className="eyebrow">Se vier todo mês</p>
          <h2 className="mt-3 font-serif text-3xl tracking-tight">{payment.offer.name}</h2>
          <p className="mt-3 max-w-md text-sm leading-6">{payment.offer.description}</p>
          <p className="mt-4 text-sm tabular-nums">
            {brl(payment.offer.priceCents)} · {payment.offer.cutsIncluded} atendimentos · 30 dias
          </p>
          <ul className="mt-4 border-b border-line">
            {payment.offer.benefits.map((benefit) => (
              <li key={benefit.id} className="border-t border-line py-3 text-sm">{benefit.label}</li>
            ))}
          </ul>
          <button type="button" className="btn mt-6" disabled={sending} onClick={subscribe}>
            Assinar
          </button>
        </section>
      )}
    </div>
  );
}
