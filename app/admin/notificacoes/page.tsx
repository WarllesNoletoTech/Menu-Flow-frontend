'use client';

import { NotificationSettings } from '../../../components/notifications/NotificationSettings';
import { PageHeader } from '../../../components/ui/dashboard';

export default function NotificationsPage() {
  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Notificações" description="Configure os alertas administrativos e acompanhe os dispositivos inscritos." />
      <NotificationSettings audience="admin" />
    </section>
  );
}
