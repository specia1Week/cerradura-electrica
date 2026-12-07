'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, XCircle } from 'lucide-react';
import { cancelEnrollment } from '@/lib/actions/enrollment';
import { formatDateTime } from '@/lib/date';
import type { DeviceCommandRecord } from '@/lib/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CommandStatusBadge } from '@/components/status-badges';

type EnrollmentRow = {
  command: DeviceCommandRecord;
  userName: string;
  userDocument: string;
  deviceName: string;
  deviceLocation: string;
};

export function ActiveEnrollments({ rows }: { rows: EnrollmentRow[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const router = useRouter();

  async function cancel(commandId: string) {
    setPendingId(commandId);
    setFeedback(null);
    const result = await cancelEnrollment(commandId);
    if (result.ok) {
      setFeedback({ kind: 'success', message: 'Enrolamiento cancelado; el lector quedó liberado.' });
      router.refresh();
    } else {
      setFeedback({ kind: 'error', message: result.error ?? 'No se pudo cancelar el enrolamiento.' });
    }
    setPendingId(null);
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <Alert variant={feedback.kind === 'success' ? 'success' : 'destructive'}>
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      <div className="table-shell">
        <div className="scroll-area overflow-x-auto">
          <table className="data-table min-w-[980px]">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Lector</th>
                <th>Estado / paso</th>
                <th>Slot</th>
                <th>Iniciado</th>
                <th>Expira</th>
                <th className="w-56 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ command, userName, userDocument, deviceName, deviceLocation }) => (
                <tr key={command.id}>
                  <td>
                    <p className="font-medium text-foreground">{userName}</p>
                    <p className="text-xs text-muted-foreground">{userDocument}</p>
                  </td>
                  <td>
                    <p className="font-medium text-foreground">{deviceName}</p>
                    <p className="text-xs text-muted-foreground">{deviceLocation}</p>
                  </td>
                  <td>
                    <div className="space-y-1.5">
                      <CommandStatusBadge estado={command.estado} />
                      <p className="text-xs text-muted-foreground">
                        {command.paso?.replaceAll('_', ' ') ?? 'Esperando al lector'}
                      </p>
                    </div>
                  </td>
                  <td className="font-mono text-xs text-muted-foreground">
                    {command.fingerprint_slot ?? '—'}
                  </td>
                  <td className="text-xs text-muted-foreground">
                    {formatDateTime(command.created_at)}
                  </td>
                  <td className="text-xs text-muted-foreground">
                    {formatDateTime(command.expires_at)}
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-2">
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/usuarios/${command.user_id}/enrolar?command=${command.id}`}>
                          Ver flujo
                        </Link>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void cancel(command.id)}
                        disabled={pendingId === command.id}
                      >
                        {pendingId === command.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        Cancelar
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
