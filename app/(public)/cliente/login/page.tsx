'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthFrame } from '../../../../components/auth/AuthFrame';
import { CustomerAuthForm } from '../../../../components/auth/CustomerAuthForm';
import { landing } from '../../../../lib/auth';
import { type CustomerAuthMode } from '../../../../lib/customer-auth';

export default function CustomerLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<CustomerAuthMode>('login');

  useEffect(() => { if (new URLSearchParams(window.location.search).get('register') === '1') setMode('register'); }, []);

  return (
    <AuthFrame title={mode === 'register' ? 'Crie sua conta' : 'Entre no Menu Flow'} description={mode === 'register' ? 'Cadastre seus dados para fazer pedidos e salvar endereços.' : 'Use seu e-mail e senha. Identificamos automaticamente se você é cliente, lojista, funcionário ou administrador.'}>
      <CustomerAuthForm initialMode={mode} onModeChange={setMode} onAuthenticated={session => {
        const destination = landing(session.user, new URLSearchParams(window.location.search).get('returnTo'));
        if (session.user.role === 'RESTAURANT_ADMIN' || destination.includes('#')) window.location.replace(destination);
        else router.replace(destination);
      }} />
    </AuthFrame>
  );
}
