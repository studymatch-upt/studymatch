import { useEffect, useRef, useState } from 'react';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppSelect } from '@/components/AppSelect';
import { AppText } from '@/components/AppText';
import { LoadingState } from '@/components/LoadingState';
import { spacing } from '@/theme/tokens';
import { useDemoSession } from './DemoSession';
import { getDemoStudents, type ApiStudent } from './studentApi';

export function DemoAccountPanel() {
  const { startOfficialStudentSession } = useDemoSession();
  const inFlight = useRef(false);
  const [students, setStudents] = useState<ApiStudent[] | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!__DEV__) return;
    let active = true;
    void getDemoStudents().then((items) => {
      if (active) setStudents(items);
    }).catch((cause) => {
      if (active) setCatalogError(cause instanceof Error ? cause.message : 'Não foi possível carregar os alunos.');
    });
    return () => { active = false; };
  }, [retry]);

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
    {!students && !catalogError && <LoadingState message="A carregar alunos de teste…" />}
    {!!catalogError && <>
      <AppText variant="caption" tone="secondary" accessibilityRole="alert">{catalogError}</AppText>
      <AppButton title="Atualizar alunos" variant="outline" size="sm" onPress={() => { setCatalogError(''); setRetry((value) => value + 1); }} />
    </>}
    {students?.length === 0 && <AppText tone="secondary">A API ainda não devolveu alunos de teste.</AppText>}
    {!!students?.length && <>
      <AppSelect label="Aluno de teste" value={selectedId} onChange={(value) => { setSelectedId(value); setError(''); }}
        disabled={busy} options={students.map(({ id, name }) => ({ value: String(id), label: name }))} />
      <AppButton title="Entrar como aluno" variant="secondary" disabled={!selectedId} loading={busy} onPress={() => void select()} />
    </>}
    {!!error && <AppText variant="caption" tone="secondary" accessibilityRole="alert">{error}</AppText>}
  </AppCard>;
}
