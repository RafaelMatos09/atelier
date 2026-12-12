import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useTitle } from '../hooks.js';

export function Login() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useTitle(mode === 'login' ? 'Entrar' : 'Criar conta');

  useEffect(() => {
    if (!user) return;
    navigate(user.role === 'admin' ? '/admin' : '/', { replace: true });
  }, [user, navigate]);

  if (user) return null;

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSending(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ name, email, phone, password });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-sm" noValidate>
      <h1 className="font-serif text-4xl tracking-tight">
        {mode === 'login' ? 'Entrar' : 'Criar conta'}
      </h1>

      {mode === 'register' && (
        <label className="mt-10 block text-sm">
          <span className="eyebrow">Nome</span>
          <input className="field mt-2" value={name} autoComplete="name" onChange={(event) => setName(event.target.value)} />
        </label>
      )}

      <label className="mt-8 block text-sm">
        <span className="eyebrow">E-mail</span>
        <input
          className="field mt-2"
          type="email"
          autoComplete="email"
          spellCheck="false"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>

      {mode === 'register' && (
        <label className="mt-8 block text-sm">
          <span className="eyebrow">Telefone</span>
          <input
            className="field mt-2"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
      )}

      <label className="mt-8 block text-sm">
        <span className="eyebrow">Senha</span>
        <input
          className="field mt-2"
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>

      {error && <p className="mt-6 text-sm">{error}</p>}

      <button type="submit" className="btn mt-8" disabled={sending}>
        {sending ? 'Aguarde' : mode === 'login' ? 'Entrar' : 'Criar conta'}
      </button>

      <p className="mt-8 text-sm">
        <button
          type="button"
          className="underline underline-offset-4"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError('');
          }}
        >
          {mode === 'login' ? 'Criar conta' : 'Já tenho conta'}
        </button>
      </p>

      {mode === 'login' && (
        <p className="mt-10 text-xs leading-5 text-mute">
          Contas de exemplo: admin@atelier.local e cliente@atelier.local. Senha atelier123.
        </p>
      )}
    </form>
  );
}
