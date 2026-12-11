'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthFrame } from '../../../../components/auth/AuthFrame';
import { CustomerAuthForm } from '../../../../components/auth/CustomerAuthForm';
import { customerReturnTo, type CustomerAuthMode } from '../../../../lib/customer-auth';

export default function CustomerLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<CustomerAuthMode>('login');

  useEffect(() => { if (new URLSearchParams(window.location.search).get('register') === '1') setMode('register'); }, []);

  return (
    <AuthFrame title={mode === 'register' ? 'Crie sua conta' : 'Minha conta'} description={mode === 'register' ? 'Cadastre seus dados para fazer pedidos e salvar endereços.' : 'Entre para fazer pedidos, acompanhar seu histórico e usar endereços salvos.'}>
      <CustomerAuthForm initialMode={mode} onModeChange={setMode} onAuthenticated={() => {
        router.replace(customerReturnTo(new URLSearchParams(window.location.search).get('returnTo')));
      }} />
    </AuthFrame>
  );
}
