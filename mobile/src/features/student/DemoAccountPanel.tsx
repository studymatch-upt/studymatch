import { useRef, useState } from 'react';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { LoadingState } from '@/components/LoadingState';
import { spacing } from '@/theme/tokens';
import { useDemoSession } from './DemoSession';
import { useAdmin } from '../admin/AdminProvider';

export function DemoAccountPanel() {
  const { startOfficialStudentSession } = useDemoSession();
  const inFlight = useRef(false);
  const { demoStudents, reloadDemoStudents } = useAdmin();
  const students = demoStudents.items;
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function select() {
    const student = students?.find(({ id }) => String(id) === selectedId);
    if (inFlight.current || !student || !__DEV__) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await startOfficialStudentSession(student);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível ligar ao backend.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!__DEV__) return null;
  return <AppCard style={{ gap: spacing.sm }}>
    {demoStudents.status === 'loading' && <LoadingState message="A carregar alunos de teste…" />}
    {!!demoStudents.error && <>
      <AppText variant="caption" tone="secondary" accessibilityRole="alert">{demoStudents.error}</AppText>
      <AppButton title="Atualizar alunos" variant="outline" size="sm" onPress={reloadDemoStudents} />
    </>}
    {demoStudents.status === 'ready' && students.length === 0 && <AppText tone="secondary">A API ainda não devolveu alunos de teste.</AppText>}
    {!!students?.length && <>
      <AppSelect label="Aluno de teste" value={selectedId} onChange={(value) => { setSelectedId(value); setError(''); }}
        disabled={busy} options={students.map(({ id, name }) => ({ value: String(id), label: name }))} />
      <AppButton title="Entrar como aluno" variant="secondary" disabled={!selectedId} loading={busy} onPress={() => void select()} />
    </>}
    {!!error && <AppText variant="caption" tone="secondary" accessibilityRole="alert">{error}</AppText>}
  </AppCard>;
}
