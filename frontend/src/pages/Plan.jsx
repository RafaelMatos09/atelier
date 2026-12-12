import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { brl, longDay } from '../format.js';
import { useTitle } from '../hooks.js';

export function Plan() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useTitle('Plano');

  useEffect(() => {
    let on = true;
    api('/api/plans')
      .then((data) => {
        if (on) setPlan(data.plans[0] || null);
      })
      .catch((err) => {
        if (on) setError(err.message);
      });
    return () => {
      on = false;
    };
  }, []);

  async function subscribe() {
    if (!user) {
      navigate('/entrar');
      return;
    }
    setSending(true);
    setError('');
    try {
      const result = await api('/api/subscriptions', {
        method: 'POST',
        body: { planId: plan.id },
      });
      navigate(`/pagamento/${result.paymentId}`);
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  }

  async function cancel() {
    setSending(true);
    setError('');
    try {
      await api('/api/subscriptions/cancel', { method: 'POST' });
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  if (!plan && !error) return <p className="text-sm text-mute">Carregando</p>;
  if (!plan) return <p className="text-sm">{error}</p>;

  const subscription = user?.subscription;
  const pending = user?.pendingPlan;

  return (
    <div>
      <p className="eyebrow">Plano mensal</p>
      <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">{plan.name}</h1>
      <p className="mt-4 max-w-md text-pretty text-sm leading-6">{plan.description}</p>
      <p className="mt-6 font-serif text-3xl tabular-nums">{brl(plan.priceCents)}</p>
      <p className="mt-2 text-sm text-mute">{plan.cutsIncluded} atendimentos · 30 dias</p>

      <ul className="mt-8 border-b border-line">
        {plan.benefits.map((benefit) => (
          <li key={benefit.id} className="border-t border-line py-3 text-sm">{benefit.label}</li>
        ))}
      </ul>

      <p className="mt-6 max-w-md text-sm leading-6 text-mute">
        A renovação não é automática. Quem está no plano entra na espera antes de quem paga avulso.
      </p>

      {subscription && (
        <section className="mt-10 border-t border-line pt-6">
          <p className="text-sm">
            {subscription.cutsLeft === 1
              ? '1 atendimento restante'
              : `${subscription.cutsLeft} atendimentos restantes`}
            {' · válido até '}
            {longDay(subscription.periodEnd)}
          </p>
          {subscription.cancelAtPeriodEnd ? (
            <p className="mt-3 text-sm text-mute">Encerra no fim deste período. O que restar continua válido até lá.</p>
          ) : (
            <button type="button" className="mt-4 text-sm underline underline-offset-4" disabled={sending} onClick={cancel}>
              Encerrar ao fim do período
            </button>
          )}
        </section>
      )}

      {!subscription && pending && (
        <p className="mt-8 text-sm">
          <Link to={`/pagamento/${pending.paymentId}`} className="underline underline-offset-4">
            Pix do plano em aberto
          </Link>
        </p>
      )}

      {!subscription && !pending && user?.role !== 'admin' && (
        <button type="button" className="btn mt-8" disabled={sending} onClick={subscribe}>
          {user ? 'Assinar' : 'Entrar para assinar'}
        </button>
      )}

      {error && <p className="mt-6 text-sm">{error}</p>}
    </div>
  );
}
