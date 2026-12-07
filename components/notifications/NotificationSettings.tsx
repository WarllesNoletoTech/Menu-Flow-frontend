'use client';

import { Bell, BellRing, Check, CircleHelp, MonitorSmartphone, Radio, ShieldAlert, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  defaultNotificationPreferences,
  ensureCurrentDeviceSubscription,
  getNotificationPreferences,
  hasActivePushSubscription,
  notificationPermission,
  sendTestPush,
  subscribeCurrentDevice,
  unsubscribeCurrentDevice,
  updateNotificationPreferences,
  type NotificationPreferences,
  type NotificationSettingsResponse,
} from '../../lib/notifications';
import { ErrorState, LoadingState, MetricCard, Panel, StatusBadge } from '../ui/dashboard';

type PermissionState = NotificationPermission | 'unsupported';
type Notice = { message: string; error?: boolean };

const initialSettings: NotificationSettingsResponse = {
  ...defaultNotificationPreferences,
  deviceCount: 0,
  publicKey: null,
  pushAvailable: false,
};

export function NotificationSettings({ audience }: { audience: 'admin' | 'lojista' }) {
  const [settings, setSettings] = useState<NotificationSettingsResponse>(initialSettings);
  const [permission, setPermission] = useState<PermissionState>('default');
  const [deviceSubscribed, setDeviceSubscribed] = useState(false);
  const [checkingDevice, setCheckingDevice] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<Notice>();

  const refreshDevice = useCallback(async (available: boolean, autoRegister = false) => {
    const browserPermission = notificationPermission();
    setPermission(browserPermission);
    if (!available || browserPermission !== 'granted') {
      setDeviceSubscribed(false);
      return;
    }
    setCheckingDevice(true);
    try {
      const subscribed = autoRegister ? await ensureCurrentDeviceSubscription().catch(() => false) : await hasActivePushSubscription().catch(() => false);
      if (autoRegister && subscribed) {
        const next = await getNotificationPreferences().catch(() => undefined);
        if (next) setSettings((current) => ({ ...current, deviceCount: next.deviceCount }));
      }
      setDeviceSubscribed(subscribed);
    } finally {
      setCheckingDevice(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const saved = await getNotificationPreferences();
      setSettings(saved);
      void refreshDevice(saved.pushAvailable, saved.enabled);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar as preferências.');
    } finally {
      setLoading(false);
    }
  }, [refreshDevice]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const onFocus = () => { void refreshDevice(settings.pushAvailable); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshDevice, settings.pushAvailable]);

  function applyPreferences(next: NotificationSettingsResponse) {
    setSettings(next);
    window.dispatchEvent(new CustomEvent('menu-flow:notification-preferences', { detail: next }));
  }

  async function change(key: keyof NotificationPreferences, value: boolean) {
    const before = settings;
    setSettings({ ...settings, [key]: value });
    setSaving(true);
    setNotice(undefined);
    try {
      applyPreferences(await updateNotificationPreferences({ [key]: value }));
      setNotice({ message: 'Preferências salvas.' });
    } catch (error) {
      setSettings(before);
      setNotice({ message: error instanceof Error ? error.message : 'Não foi possível salvar.', error: true });
    } finally {
      setSaving(false);
    }
  }

  async function enableDevice() {
    setSaving(true);
    setNotice(undefined);
    try {
      if (!settings.pushAvailable) throw new Error('O OneSignal ainda não está disponível no servidor.');
      await subscribeCurrentDevice(settings);
      setPermission(notificationPermission());
      setDeviceSubscribed(true);
      let next = await getNotificationPreferences();
      if (!next.enabled) next = await updateNotificationPreferences({ enabled: true });
      applyPreferences(next);
      setNotice({ message: 'Notificações ativadas neste dispositivo.' });
    } catch (error) {
      setPermission(notificationPermission());
      setNotice({ message: error instanceof Error ? error.message : 'Não foi possível ativar as notificações.', error: true });
    } finally {
      setSaving(false);
    }
  }

  async function disableDevice() {
    setSaving(true);
    setNotice(undefined);
    try {
      await unsubscribeCurrentDevice();
      setDeviceSubscribed(false);
      setSettings(await getNotificationPreferences());
      setNotice({ message: 'Notificações desativadas neste dispositivo.' });
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : 'Não foi possível desativar neste dispositivo.', error: true });
    } finally {
      setSaving(false);
    }
  }

  async function testDevice() {
    setSaving(true);
    setNotice(undefined);
    try {
      const { sent } = await sendTestPush();
      setNotice({ message: sent ? `Teste enviado para ${sent} dispositivo${sent === 1 ? '' : 's'}.` : 'Nenhum dispositivo ativo recebeu o teste.' });
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : 'Não foi possível enviar o teste.', error: true });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Carregando preferências de notificação" />;
  if (loadError) return <ErrorState description={loadError} retry={() => void load()} />;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Alertas da conta" value={settings.enabled ? 'Ativos' : 'Pausados'} icon={<Bell size={19} />} />
        <MetricCard label="Dispositivos inscritos" value={settings.pushAvailable ? settings.deviceCount : '—'} icon={<MonitorSmartphone size={19} />} detail="Inscrições da sua conta" />
        <MetricCard label="Serviço de notificações" value={settings.pushAvailable ? 'Disponível' : 'Indisponível'} icon={<Radio size={19} />} detail="OneSignal" />
      </div>

      {notice && (notice.error
        ? <ErrorState description={notice.message} />
        : <p role="status" className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-success"><Check aria-hidden size={18} />{notice.message}</p>)}

      <Panel title="Alertas da conta" description="Ative ou pause os avisos. O painel de pedidos continua recebendo atualizações." actions={(
        <label className="inline-flex items-center gap-3 text-sm font-semibold">
          {settings.enabled ? 'Ativados' : 'Pausados'}
          <Switch label="Receber alertas do Menu Flow" checked={settings.enabled} disabled={saving} onChange={(value) => void change('enabled', value)} />
        </label>
      )}>{null}</Panel>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,.92fr)_minmax(0,1.08fr)]">
        <Panel title="Neste dispositivo" description="Receba alertas no celular ou computador, mesmo com o painel fechado.">
          {!settings.pushAvailable ? (
            <DeviceNote tone="warning">O serviço OneSignal está indisponível no servidor.</DeviceNote>
          ) : permission === 'denied' ? (
            <DeviceNote tone="warning">O navegador bloqueou os alertas. Libere a permissão nas configurações do site.</DeviceNote>
          ) : permission === 'unsupported' ? (
            <DeviceNote>Este navegador ou modo de navegação não oferece notificações push.</DeviceNote>
          ) : checkingDevice ? (
            <p role="status" className="text-sm text-text-secondary">Verificando a inscrição deste dispositivo…</p>
          ) : deviceSubscribed ? (
            <div className="space-y-4">
              <StatusBadge tone="success">Alertas ativados neste dispositivo</StatusBadge>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={saving} onClick={() => void testDevice()} className="mf-button"><BellRing aria-hidden size={16} /> Testar notificação</button>
                <button type="button" disabled={saving} onClick={() => void disableDevice()} className="mf-button"><VolumeX aria-hidden size={16} /> Desativar</button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <StatusBadge>Dispositivo sem inscrição</StatusBadge>
              <div><button type="button" disabled={saving} onClick={() => void enableDevice()} className="mf-button mf-button--primary"><BellRing aria-hidden size={16} /> {saving ? 'Ativando…' : 'Ativar neste dispositivo'}</button></div>
            </div>
          )}
        </Panel>

        <Panel title="Eventos monitorados" description="Escolha os avisos da sua conta.">
          <div className="divide-y divide-border rounded-xl border border-border">
            <PreferenceRow title="Novo pedido" description={audience === 'admin' ? 'Pedidos de qualquer estabelecimento da plataforma.' : 'Pedidos recebidos pelo seu estabelecimento.'} checked={settings.newOrder} disabled={!settings.enabled || saving} onChange={(value) => void change('newOrder', value)} />
            <PreferenceRow title="Pedido cancelado ou recusado" description="Alterações que interrompem um pedido." checked={settings.orderCancelled} disabled={!settings.enabled || saving} onChange={(value) => void change('orderCancelled', value)} />
            <PreferenceRow title="Mudanças de status" description="Aceitação, preparo, pedido pronto e finalização." checked={settings.orderStatus} disabled={!settings.enabled || saving} onChange={(value) => void change('orderStatus', value)} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

function DeviceNote({ children, tone }: { children: string; tone?: 'warning' }) {
  const Icon = tone === 'warning' ? ShieldAlert : CircleHelp;
  return <p className={`flex items-start gap-2 rounded-xl bg-background p-3 text-sm ${tone === 'warning' ? 'text-warning' : 'text-text-secondary'}`}><Icon aria-hidden size={17} className="mt-0.5 shrink-0" />{children}</p>;
}

function PreferenceRow({ title, description, checked, disabled, onChange }: {
  title: string; description: string; checked: boolean; disabled: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex min-w-0 items-center justify-between gap-3 p-3 sm:p-4">
      <span><span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs leading-5 text-text-secondary">{description}</span></span>
      <Switch label={title} checked={checked} disabled={disabled} onChange={onChange} />
    </label>
  );
}

function Switch({ label, checked, disabled, onChange }: {
  label: string; checked: boolean; disabled: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <input role="switch" aria-label={label} type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span aria-hidden className="relative h-7 w-12 cursor-pointer rounded-full border border-border bg-background transition after:absolute after:left-1 after:top-[3px] after:h-5 after:w-5 after:rounded-full after:bg-text-secondary after:transition peer-checked:border-primary peer-checked:bg-primary peer-checked:after:translate-x-4 peer-checked:after:bg-surface peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:cursor-not-allowed peer-disabled:opacity-60" />
    </span>
  );
}
