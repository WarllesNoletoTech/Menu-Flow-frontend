'use client';
import { apiUrl } from './api';
import { RequestTimeoutError, withRequestDeadline } from './request-deadline';
import { AuthScope, clearCustomerSession, clearSession, getCustomerSession, getSession } from './auth';

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

const fallback: Record<number, string> = {
  400: 'Confira os dados informados.',
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Você não possui permissão para esta ação.',
  404: 'Recurso não encontrado.',
  409: 'Os dados informados entram em conflito com um cadastro existente.',
  422: 'Não foi possível validar os dados.',
  429: 'Muitas tentativas. Aguarde e tente novamente.',
  500: 'O servidor encontrou um problema.',
  502: 'O serviço está temporariamente indisponível.',
  503: 'O serviço está temporariamente indisponível.',
};

export async function authenticatedRequest<T>(path: string, init?: RequestInit, scope: AuthScope = 'STAFF'): Promise<T> {
  const session = scope === 'CUSTOMER' ? getCustomerSession() : getSession();
  if (!session) throw new ApiError(fallback[401], 401);

  const isCurrent = () => (scope === 'CUSTOMER' ? getCustomerSession() : getSession())?.accessToken === session.accessToken;
  const assertCurrent = () => { if (!isCurrent()) throw new ApiError('A sessão mudou durante a operação. Atualize a página.'); };

  const perform = async (signal?: AbortSignal | null) => {
    const response = await fetch(apiUrl(path), {
      ...init,
      signal,
      // Dados administrativos não devem reaproveitar respostas antigas depois de
      // criar/editar categorias, produtos, horários ou configurações.
      cache: init?.cache ?? 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
        ...(init?.body && !(typeof FormData !== 'undefined' && init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
    const result = await response.json().catch(() => null) as (T & { message?: string | string[] }) | null;
    return { response, result };
  };
  let reply: Awaited<ReturnType<typeof perform>>;
  try {
    // Bound the session bootstrap, not long-running uploads or reports.
    reply = path === '/auth/me'
      ? await withRequestDeadline(perform, init?.signal)
      : await perform(init?.signal);
  } catch (error) {
    assertCurrent();
    if (init?.signal?.aborted) throw init.signal.reason ?? error;
    if (error instanceof RequestTimeoutError) throw new ApiError(error.message);
    throw new ApiError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
  }
  const { response, result } = reply;
  assertCurrent();
  if (init?.signal?.aborted) throw init.signal.reason ?? new DOMException('Aborted', 'AbortError');
  if (!response.ok) {
    if (response.status === 401) {
      if (scope === 'CUSTOMER') clearCustomerSession();
      else {
        clearSession();
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('menu-flow:staff-expired'));
      }
    }
    const detail = Array.isArray(result?.message) ? result?.message[0] : result?.message;
    throw new ApiError(detail || fallback[response.status] || 'Não foi possível concluir a operação.', response.status);
  }

  return result as T;
}
