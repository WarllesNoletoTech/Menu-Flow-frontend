'use client';
import { NotificationSettings } from '../../../components/notifications/NotificationSettings';
import { PageHeader } from '../../../components/ui/dashboard';

export default function Page() {
  return <section className="space-y-5">
    <PageHeader title="Notificações" description="Escolha quais eventos do estabelecimento geram avisos nesta conta." />
    <NotificationSettings audience="lojista" />
  </section>;
}
