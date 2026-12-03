import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppCard } from '@/components/AppCard';
import { AppInput } from '@/components/AppInput';
import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { ProgressBar } from '@/components/ProgressBar';
import { LabeledCompetencyRadar } from '@/features/student/CompetencyRadar';
import { useManagement } from './ManagementProvider';
import { Avatar, Choice, Feedback, ManagementPage, Section, ui } from './ManagementUI';
import { type DemoUser } from './model';
import { useTeacherUnits } from './teacherCatalog';
import { deriveSpecialty, specialtyLabels } from '@/features/student/specialty';

export { TeacherHome, TeacherProjects, CreateProject, TeacherRequests, TeacherProjectDetail, TeacherAgenda, TeacherEvaluation, TeacherProfile } from './TeacherProjectScreens';

function areaTitle(student: DemoUser) {
  const { primary, secondary, tied } = deriveSpecialty(student.scores);
  return primary ? `${specialtyLabels[primary.key]}${secondary ? ` · Complementar: ${specialtyLabels[secondary.key]}` : ''}${tied ? ' · há empate no perfil' : ''}` : 'Área não identificada';
}

export function TeacherStudents() {
  const { data } = useManagement();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [unitId, setUnitId] = useState('all');
  const units = useTeacherUnits();
  const students = __DEV__ ? data.users.filter((user) => user.role === 'aluno' && user.active && user.unitIds.some((id) => units.some((unit) => unit.id === id)) && (unitId === 'all' || user.unitIds.includes(unitId)) && `${user.name} ${user.email}`.toLocaleLowerCase('pt').includes(query.trim().toLocaleLowerCase('pt'))) : [];
  return <ManagementPage title="Alunos" subtitle="Consulta os perfis de demonstração." backTo="/teacher">
    <AppInput label="Pesquisar alunos" placeholder="Nome ou email" value={query} onChangeText={setQuery} />
    <View style={ui.wrap}><Choice label="Todas as UCs" selected={unitId === 'all'} onPress={() => setUnitId('all')} />{units.map((unit) => <Choice key={unit.id} label={unit.name} selected={unitId === unit.id} onPress={() => setUnitId(unit.id)} />)}</View>
    <AppText variant="label">{students.length} alunos · dados fictícios</AppText>
    {students.map((student) => <Pressable key={student.id} accessibilityRole="button" accessibilityLabel={`Ver perfil de ${student.name}`} onPress={() => router.push({ pathname: '/teacher/student/[id]', params: { id: student.id } })}>
      <AppCard style={ui.row}><Avatar name={student.name} /><View style={ui.flex}><AppText variant="label">{student.name}</AppText><AppText variant="caption" tone="secondary">{areaTitle(student)}</AppText><AppText variant="caption" tone="secondary">{data.degrees.find(({ id }) => id === student.degreeId)?.name}</AppText></View><AppText tone="accent">›</AppText></AppCard>
    </Pressable>)}
    {!students.length && <EmptyState title="Sem alunos nesta lista" description="Experimenta outro nome ou outra unidade curricular." />}
  </ManagementPage>;
}

export function TeacherStudentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useManagement();
  const { width } = useWindowDimensions();
  const units = useTeacherUnits();
  const student = __DEV__ ? data.users.find((user) => user.id === id && user.role === 'aluno' && user.unitIds.some((unitId) => units.some((unit) => unit.id === unitId))) : undefined;
  return <ManagementPage title={student?.name ?? 'Aluno indisponível'} subtitle="Perfil de competências de demonstração" backTo="/teacher/requests">
    {!student ? <EmptyState title="Aluno não encontrado" description="Volta à lista de alunos." /> : <>
      <AppCard style={ui.stack}><View style={ui.row}><Avatar name={student.name} /><View style={ui.flex}><AppText variant="label">{student.name}</AppText><AppText variant="caption" tone="secondary">{student.email}</AppText></View></View><AppText variant="caption" tone="secondary">{data.degrees.find((degree) => degree.id === student.degreeId)?.name}</AppText></AppCard>
      <AppCard style={ui.stack}><AppText variant="label">Especialidades do perfil</AppText><AppText variant="heading" tone="accent">{areaTitle(student)}</AppText><AppText variant="caption" tone="secondary">Derivadas das pontuações conhecidas. Nos empates, a ordem segue o catálogo das seis competências e não indica superioridade.</AppText></AppCard>
      <AppCard style={ui.stack}><AppText variant="heading">Competências</AppText>{student.scores ? <><LabeledCompetencyRadar size={Math.max(100, Math.min(180, width - 160))} scores={student.scores} />{data.competencies.map(({ key, title }) => <ProgressBar key={key} label={title} value={student.scores![key]} />)}</> : <EmptyState title="Sem perfil de competências" description="Ainda não existem pontuações para este utilizador. Criar uma conta não calcula um perfil." />}</AppCard>
      <Feedback message="Estes valores são exemplos fictícios. Não representam notas, respostas ao questionário ou avaliações reais deste aluno." />
      <Section title="Unidades curriculares">{data.units.filter((unit) => student.unitIds.includes(unit.id)).map((unit) => <AppCard key={unit.id}><AppText variant="label">{unit.name}</AppText><AppText variant="caption" tone="secondary">{unit.year}.º ano · {unit.semester}.º semestre</AppText></AppCard>)}</Section>
    </>}
  </ManagementPage>;
}

