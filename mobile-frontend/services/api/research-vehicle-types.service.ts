import { z } from 'zod';
import { apiGet } from '@/services/http';
import type { ResearchVehicleChoice } from '@/lib/research/collection-workflow';

const catalogSchema = z.array(z.object({ key: z.string().min(1).max(100), name: z.string().min(1).max(40) })).max(500);
export async function getResearchVehicleTypes(signal?: AbortSignal): Promise<ResearchVehicleChoice[]> {
  const { data } = await apiGet<unknown>('/mobile/rc-research/vehicle-types', { signal });
  return [{ id: 'rc_pilot', label: 'RC' }, ...catalogSchema.parse(data).map(item => ({ id: `vehicle_type:${item.key}` as const, label: item.name }))];
}
