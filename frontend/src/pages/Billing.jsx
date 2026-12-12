import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { brl, hm } from '../format.js';
import { usePoll, useTitle } from '../hooks.js';

const RANGES = [
  ['today', 'Hoje'],
  ['week', '7 dias'],
  ['month', '30 dias'],
];

function dayLabel(date) {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

export function Billing() {
  const [range, setRange] = useState('month');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useTitle('Faturamento');

  const load = useCallback(async () => {
    try {
      const next = await api(`/api/billing?range=${range}`);
      setData(next);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  usePoll(load, 15000);

  if (!data && !error) return <p className="text-sm text-mute">Carregando</p>;

  const max = Math.max(...(data?.days || []).map((day) => day.totalCents), 1);
  const cash = (data?.serviceCents || 0) + (data?.planCents || 0);

  return (
    <div>
      <h1 className="font-serif text-4xl tracking-tight">Faturamento</h1>
      <div className="mt-6 flex gap-5 text-sm">
        {RANGES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={value === range ? 'underline underline-offset-4' : 'text-mute'}
            onClick={() => {
              setData(null);
              setRange(value);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="mt-6 text-sm">{error}</p>}
      {!data && <p className="mt-10 text-sm text-mute">Carregando</p>}

      {data && (
        <>
          <div className="mt-10 grid gap-8 sm:grid-cols-3">
            <Stat value={brl(data.totalCents)} label="Recebido" />
            <Stat value={String(data.cuts)} label="Cortes feitos" />
            <Stat value={brl(data.averageCents)} label="Ticket médio" />
          </div>
          {data.unpaidCuts > 0 && (
            <p className="mt-6 text-sm text-mute">
              {data.unpaidCuts === 1
                ? '1 corte ainda sem pagamento confirmado.'
                : `${data.unpaidCuts} cortes ainda sem pagamento confirmado.`}
            </p>
          )}

          {data.days.length > 1 && (
            <section className="mt-14">
              <h2 className="eyebrow">Por dia</h2>
              <div className="mt-4 flex h-28 items-end gap-1">
                {data.days.map((day) => (
                  <div
                    key={day.date}
                    title={`${dayLabel(day.date)} · ${brl(day.totalCents)}`}
                    className={`min-h-px min-w-0 flex-1 ${day.totalCents ? 'bg-ink' : 'bg-line'}`}
                    style={{ height: day.totalCents ? `${Math.max(8, (day.totalCents / max) * 100)}%` : '1px' }}
                  />
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-mute">
                <span>{dayLabel(data.days[0].date)}</span>
                <span>{dayLabel(data.days[data.days.length - 1].date)}</span>
              </div>
            </section>
          )}

          <div className="mt-14 grid gap-12 sm:grid-cols-2">
            <section>
              <h2 className="eyebrow">Caixa</h2>
              <div className="mt-4">
                <CashLine label="Avulso" cents={data.serviceCents} total={cash} />
                <CashLine label="Plano" cents={data.planCents} total={cash} />
              </div>
            </section>
            <section>
              <h2 className="eyebrow">Por serviço</h2>
              <p className="mt-3 text-sm text-mute">Cortes feitos. O valor é o da tabela.</p>
              {data.services.length === 0 ? (
                <p className="mt-4 text-sm text-mute">Nenhum corte neste período.</p>
              ) : (
                <table className="mt-4 w-full text-sm">
                  <thead className="sr-only">
                    <tr>
                      <th>Serviço</th>
                      <th>Cortes</th>
                      <th>Tabela</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.services.map((service) => (
                      <tr key={service.name} className="border-t border-line">
                        <td className="py-3">{service.name}</td>
                        <td className="py-3 text-right tabular-nums text-mute">{service.cuts}</td>
                        <td className="py-3 text-right tabular-nums">{brl(service.listedCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section className="mt-14">
            <h2 className="eyebrow">Entradas</h2>
            {data.recent.length === 0 ? (
              <p className="mt-4 text-sm text-mute">Nada neste período.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {data.recent.map((entry) => (
                  <li key={entry.id} className="flex items-baseline justify-between gap-4 py-3 text-sm">
                    <span>
                      {entry.description}
                      <span className="text-mute"> · {entry.origin === 'plan' ? 'plano' : 'avulso'} · {hm(entry.paidAt)}</span>
                    </span>
                    <span className="tabular-nums">{brl(entry.amountCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ value, label }) {
  return (
    <div>
      <p className="font-serif text-4xl tracking-tight tabular-nums">{value}</p>
      <p className="mt-2 text-sm text-mute">{label}</p>
    </div>
  );
}

function CashLine({ label, cents, total }) {
  const width = total ? Math.round((cents / total) * 100) : 0;
  return (
    <div className="border-t border-line py-3">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums">{brl(cents)}</span>
      </div>
      <div className="mt-2 h-0.5 bg-line">
        <div className="h-0.5 bg-ink" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
