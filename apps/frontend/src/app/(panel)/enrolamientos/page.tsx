import type { Metadata } from 'next';
import Link from 'next/link';
import { Fingerprint } from 'lucide-react';
import { requireAuthContext } from '@/lib/auth';
import { formatDateTime } from '@/lib/date';
import type { DeviceCommandRecord } from '@/lib/types';
import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { CommandStatusBadge } from '@/components/status-badges';
import { ActiveEnrollments } from '@/components/enrollment/active-enrollments';

export const metadata: Metadata = {
  title: 'Enrolamientos activos',
};

type EnrollmentRow = {
  command: DeviceCommandRecord;
  userName: string;
  userDocument: string;
  deviceName: string;
  deviceLocation: string;
};

type UserSummary = { id: string; nombre: string; documento: string };
type DeviceSummary = { id: string; nombre: string; ubicacion: string };

export default async function ActiveEnrollmentsPage() {
  const { supabase } = await requireAuthContext();
  const { data: commandData, error: commandError } = await supabase
    .from('device_commands')
    .select('*')
    .eq('tipo', 'ENROLL_USUARIO')
    .in('estado', ['PENDIENTE', 'EN_CURSO'])
    .order('created_at', { ascending: true });

  if (commandError) throw new Error(commandError.message);

  const commands = (commandData ?? []) as DeviceCommandRecord[];
  const userIds = [...new Set(commands.flatMap((command) => command.user_id ?? []))];
  const deviceIds = [...new Set(commands.map((command) => command.device_id))];

  const [usersResult, devicesResult] = await Promise.all([
    userIds.length
      ? supabase
          .from('users')
          .select('id, nombre, documento')
          .in('id', userIds)
      : Promise.resolve({ data: [], error: null }),
    deviceIds.length
      ? supabase
          .from('devices')
          .select('id, nombre, ubicacion')
          .in('id', deviceIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (usersResult.error) throw new Error(usersResult.error.message);
  if (devicesResult.error) throw new Error(devicesResult.error.message);

  const users = new Map(
    ((usersResult.data ?? []) as UserSummary[]).map((user) => [user.id, user]),
  );
  const devices = new Map(
    ((devicesResult.data ?? []) as DeviceSummary[]).map((device) => [
      device.id,
      device,
    ]),
  );
  const rows: EnrollmentRow[] = commands.map((command) => {
    const user = command.user_id ? users.get(command.user_id) : undefined;
    const device = devices.get(command.device_id);
    return {
      command,
      userName: user?.nombre ?? 'Usuario no disponible',
      userDocument: user?.documento ?? '—',
      deviceName: device?.nombre ?? 'Lector no disponible',
      deviceLocation: device?.ubicacion ?? '—',
    };
  });

  return (
    <div>
      <PageHeader
        eyebrow="Operación"
        title="Enrolamientos activos"
        description="Revisá los enrolamientos pendientes y en curso de todos los lectores. Desde aquí podés liberar un lector cancelando el comando que lo ocupa."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {rows.length} {rows.length === 1 ? 'enrolamiento activo' : 'enrolamientos activos'}
        </p>
        <p className="text-xs text-muted-foreground">
          Solo se muestran comandos en estado Pendiente o En curso.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Fingerprint className="h-5 w-5" />}
          title="No hay enrolamientos activos"
          description="Los lectores no están ocupados por enrolamientos pendientes. Si alguno sigue sin aparecer disponible, revisá su conectividad o si tiene otro tipo de comando en curso."
          action={
            <Link
              href="/dispositivos"
              className="text-sm font-medium text-primary hover:underline"
            >
              Ver dispositivos
            </Link>
          }
        />
      ) : (
        <ActiveEnrollments rows={rows} />
      )}
    </div>
  );
}
