'use client';
import { BusinessHoursEditor } from '../../../components/empresa/BusinessHoursEditor';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import type { Reception } from '../../../components/ifood/OrderReception';

export default function Page() {
  const { request, syncReception } = useEmpresa();
  async function refreshReception() {
    const data = await request<Reception>('/order-reception');
    syncReception(data.restaurantId, data.open, data.receiving, data.hours);
  }
  return (
    <BusinessHoursEditor
      request={request}
      endpoint="/restaurants/me/business-hours"
      onSaved={refreshReception}
    />
  );
}
