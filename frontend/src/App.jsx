import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { Shell } from './components/Shell.jsx';
import { Admin } from './pages/Admin.jsx';
import { Billing } from './pages/Billing.jsx';
import { Client } from './pages/Client.jsx';
import { Login } from './pages/Login.jsx';
import { Payment } from './pages/Payment.jsx';
import { Plan } from './pages/Plan.jsx';

function Gate({ admin = false, children }) {
  const { user, ready } = useAuth();
  if (!ready) return <p className="px-5 py-10 text-sm text-mute">Carregando</p>;
  if (!user) return <Navigate to="/entrar" replace />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Shell><Client /></Shell>} />
      <Route path="/plano" element={<Shell><Plan /></Shell>} />
      <Route path="/entrar" element={<Shell><Login /></Shell>} />
      <Route path="/pagamento/:id" element={<Gate><Shell><Payment /></Shell></Gate>} />
      <Route path="/admin" element={<Gate admin><Shell wide><Admin /></Shell></Gate>} />
      <Route path="/admin/faturamento" element={<Gate admin><Shell wide><Billing /></Shell></Gate>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
