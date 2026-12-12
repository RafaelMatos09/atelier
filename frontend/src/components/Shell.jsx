import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { firstName } from '../format.js';

export function Shell({ wide = false, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const width = wide ? 'max-w-5xl' : 'max-w-2xl';
  const home = user?.role === 'admin' ? '/admin' : '/';

  const links = user?.role === 'admin'
    ? [
        ['/admin', 'Fila'],
        ['/admin/faturamento', 'Faturamento'],
        ['/', 'Cortes'],
      ]
    : [
        ['/', 'Cortes'],
        ['/plano', 'Plano'],
      ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line">
        <div className={`mx-auto flex ${width} flex-col gap-4 px-5 py-5 sm:flex-row sm:items-baseline sm:justify-between`}>
          <Link to={home} className="flex items-baseline">
            <span className="font-serif text-[1.7rem] leading-none tracking-tight">atelier</span>
            <span className="ml-3 text-[11px] uppercase tracking-[0.18em] text-mute">barbearia</span>
          </Link>
          <nav className="flex flex-wrap items-baseline gap-x-5 gap-y-2 text-sm">
            {links.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end
                className={({ isActive }) => (isActive ? 'underline underline-offset-4' : 'text-mute')}
              >
                {label}
              </NavLink>
            ))}
            {user ? (
              <>
                <span className="text-mute">{firstName(user.name)}</span>
                <button
                  type="button"
                  className="text-mute"
                  onClick={() => {
                    navigate('/');
                    logout();
                  }}
                >
                  Sair
                </button>
              </>
            ) : (
              <NavLink
                to="/entrar"
                className={({ isActive }) => (isActive ? 'underline underline-offset-4' : 'text-mute')}
              >
                Entrar
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <main className={`mx-auto w-full ${width} flex-1 px-5 py-10`}>{children}</main>
      <footer className={`mx-auto w-full ${width} px-5 pb-10 text-xs text-mute`}>
        terça a sábado · 10h às 19h
      </footer>
    </div>
  );
}
