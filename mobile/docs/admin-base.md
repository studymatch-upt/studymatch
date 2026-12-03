# Admin Base — mobile #55, relacionado com #50

Preview exclusivamente de desenvolvimento. Na entrada, escolher **Explorar Administrador · demo**, ou selecionar Administrador no login demonstrativo. Não há autenticação, tokens ou ID oficial de administrador. Sair termina a sessão e remove o estado da área Admin.

Quatro abas: Início, Utilizadores, Cadeiras, Perfil. O perfil reutiliza o tema e um único switch claro/escuro. Aluno e Professor preservam os percursos de main.

O modo inicial lê a API configurada em `EXPO_PUBLIC_STUDYMATCH_API_URL`: `GET /api/students`, `GET /api/users?role=TEACHER`, `GET /api/course-units`. Não filtra os alunos pela lista demonstrativa Carla/Diogo. A consulta individual de competências usa `GET /api/students/{id}/profile`; IDs vêm da resposta e nunca do seed. ADMIN ainda não faz parte de Role em main: a lista correspondente apresenta dependência explícita e não envia um pedido inválido.

Cada recurso tem loading, erro, retry e vazio. Indicadores sem fonte usam travessão. As consultas são independentes: a falha de uma não substitui as outras por exemplos. **Explorar dados demonstrativos** é uma mudança explícita de fonte, só em desenvolvimento, com dados identificados e apenas em memória. Não mistura IDs demonstrativos com pedidos reais.

O cliente existente `studentApi.ts` exporta a função de transporte e um erro com status HTTP, preservando as mensagens e comportamento anteriores do Aluno. `adminApi.ts` contém adaptadores e descodificadores; os ecrãs não fazem fetch.

Este PR estabelece a navegação e consulta. As ações rápidas abrem as áreas correspondentes; formulários de cadeiras e professores pertencem aos PRs mobile #56 e #57. Alterar papéis/desativar/eliminar contas não está disponível. Validação de professores e estatísticas avançadas ficam para outro sprint.

Validação: TypeScript, ESLint e testes Node (incluindo os existentes do Aluno). A exportação iOS/Android é local, sem EAS. Sem dispositivo nativo ou react-native-web, não foi possível verificar visualmente iPhone, screenshots, contraste, safe areas e tamanhos físicos. Não foram efetuadas escritas no backend durante os testes.

O checkout está isolado do trabalho local anterior. Só `mobile/` integra estes commits. A issue #50 mantém os seus critérios backend por validar; este trabalho não a fecha. Não fazer merge.
