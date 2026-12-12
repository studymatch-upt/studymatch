# StudyMatch mobile

Aplicação Expo para Android e iOS, com entrada demonstrativa e estrutura inicial da área do Aluno.

## Arrancar

Requer Node.js 22.13 ou superior.

```sh
cd mobile
npm ci
npm start
```

Para a Development Build instalada no iPhone, usar `npx expo start --dev-client` e abrir a sessão na aplicação. A configuração EAS local deve ser preservada; não é necessário gerar uma nova build para estas alterações de interface.

### Alunos de teste ligados ao backend (apenas desenvolvimento)

No portátil, configurar `EXPO_PUBLIC_STUDYMATCH_API_URL` antes de iniciar o Expo. Usar o endereço HTTP do backend acessível pelo iPhone na mesma rede, com a porta do serviço, por exemplo `http://<ENDERECO_DO_PORTATIL>:8080`. Não usar `localhost` no iPhone. Pode guardar a variável em `mobile/.env.local` (ignorado pelo Git) ou defini-la na sessão do terminal. Reiniciar o Expo depois de mudar o valor.

Em desenvolvimento, a entrada principal é o painel “Alunos de teste”, com Carla Mendes e Diogo Ferreira; o Login continua acessível por um botão separado. A escolha de um aluno não pede palavra-passe: consulta `GET /api/students` e procura `carla@school.test` ou `diogo@school.test`, depois lê estudante, questionário, inscrições e perfil pelas APIs existentes. Os IDs vêm sempre da API. A sessão é demonstrativa e não autentica uma conta. Em Perfil, “Voltar aos alunos de teste” termina a sessão e permite escolher o outro aluno. O botão “Atualizar dados” volta a ler as quatro fontes.

Sem backend acessível ou sem a conta escolhida na base de dados, o painel mostra um erro e oferece nova tentativa, mantendo os dois botões visíveis. As respostas do questionário local continuam guardadas separadamente e nunca substituem o perfil oficial desses alunos.

## Experiência demonstrativa do Aluno

No login, introduzir um email com formato válido, uma palavra-passe não vazia e selecionar Aluno. O acesso abre os separadores Início, Projetos, Grupos e Perfil. Professor e Admin continuam no ecrã demonstrativo anterior. O registo continua a ser uma simulação e não inicia sessão nem cria uma conta.

- Início: identidade ilustrativa na sessão local ou dados do aluno selecionado na sessão de desenvolvimento, cartão Overall com radar de seis eixos, indicadores de atividade sem números até existir uma fonte legítima, e calendário semanal expansível para o mês completo. É possível selecionar um dia e navegar entre meses; a legenda de entregas não representa eventos existentes.
- Notas: o cartão compacto do Início abre um ecrã secundário. Para Carla/Diogo, usa as inscrições reais e o catálogo de `GET /api/course-units` para agrupar o histórico por ano curricular e semestre. A Média simples (0–20) conta só a tentativa com nota mais recente de cada cadeira; não é o Overall de competências.
- Projetos: disponíveis e inscrições, detalhes informativos e estados vazios.
- Grupos: ativos e concluídos, detalhes informativos e estados vazios.
- Perfil: dados fictícios na sessão local ou dados lidos do backend para Carla/Diogo, tema claro/escuro/sistema e saída para o painel de alunos de teste.

Os exemplos estão centralizados em `src/features/student/data.ts`. A sessão demonstrativa vive apenas em memória; reiniciar a aplicação exige voltar a entrar. Não é autenticação. O tema usa a persistência local já existente.

O cartão Overall apresenta a média das competências conhecidas (0–100), calculada pela app a partir do mesmo perfil que alimenta os dois radares. A sessão local não estabelece associação a um `studentId`; a seleção Carla/Diogo em desenvolvimento associa apenas o ID devolvido pela API, sem autenticação real. Os indicadores de atividade continuam sem números porque representam projetos/grupos e não inscrições académicas.

O questionário local de 18 perguntas permanece separado do questionário oficial. Em desenvolvimento, Carla/Diogo podem associar uma nota a uma cadeira existente no catálogo, mediante confirmação. O formulário valida nota, ano e tentativa, e volta a consultar o histórico antes do POST para evitar duplicados. Depois de gravar, a aplicação relê inscrições e perfil; se essa atualização falhar, avisa que a nota pode já estar gravada, para evitar novo envio. O matching oficial e os percursos demonstrativos partilhados estão descritos em [docs/role-cycle-contracts.md](docs/role-cycle-contracts.md). A autenticação real mantém-se fora deste percurso.

## Verificações

```sh
npm run typecheck
npm run lint
npm run doctor
node --test src/features/student/calendarDates.test.mjs
node --test src/features/student/academicGrades.test.mjs src/features/student/studentApi.test.mjs
npx expo export --platform ios --platform android --output-dir .expo/student-bundles
```

As rotas do aluno ficam em `src/app/student/`, os elementos partilhados desta funcionalidade em `src/features/student/` e o Design System em `src/components/` e `src/theme/`.

### Revisão manual no iPhone

1. No painel inicial de desenvolvimento, escolher Carla e Diogo separadamente; confirmar que entram diretamente no Dashboard com os seus dados. O Login anterior continua acessível pelo botão próprio.
2. Alternar pelos quatro separadores; abrir e voltar de competências, projeto e grupo.
3. Alternar Disponíveis/Inscrições e Ativos/Concluídos; verificar os estados vazios.
4. No Perfil, experimentar claro/escuro/sistema e confirmar legibilidade, rolagem e safe areas.
5. Em Perfil, voltar ao painel de alunos de teste e escolher o outro aluno; confirmar que os dados não se misturam.
6. No registo, confirmar que Número de aluno só aparece para Aluno, que é obrigatório e rejeita letras; Professor/Admin não o exigem.
7. Em Notas, confirmar média, tentativas e grupos por ano/semestre. Apenas num backend de demonstração preparado para isso, confirmar uma nota manualmente e verificar a atualização do perfil; os testes automáticos usam mocks e não criam notas reais.

TypeScript, lint e exportação de bundles não substituem esta revisão visual num dispositivo. O projeto não inclui `react-native-web`; não foi gerado um preview web.
