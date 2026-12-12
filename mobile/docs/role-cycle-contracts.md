# Sprint 3 — ciclo entre papéis e contratos

## Gerações oficiais do professor

A entrada de desenvolvimento permite selecionar a professora Fátima Leal, os alunos do servidor ou o Administrador. O projeto inicial, **Trabalho de Qualidade de Software**, tem 23 alunos aprovados, inscrições abertas e zero grupos na sessão.

1. Em **Projetos**, abre o trabalho inicial e consulta os alunos e os pesos. A confirmação de encerramento cria uma cópia de trabalho no servidor com os alunos e pesos aprovados. A cópia fica associada ao projeto desta sessão.
2. Em **Geração**, usa **Gerar grupos**. A animação acompanha o pedido e respeita a redução de movimento. O backend decide a composição dos grupos (5, 5, 5, 4 e 4 para os 23 alunos).
3. Consulta os membros, o radar e as explicações devolvidas pela API. Os grupos ficam disponíveis nos percursos do professor e dos alunos da mesma sessão. **Histórico** permite consultar as gerações oficiais da cópia de trabalho.
4. Em **Avaliação**, conclui manualmente o projeto, mesmo antes da entrega. **Atribuir notas** permite escolher nota de grupo ou individual (0–20), rever e confirmar. O aluno vê a sua nota no projeto/grupo concluído. Esta avaliação é demonstrativa e fica na sessão.
5. Para outro projeto, cria o rascunho, abre inscrições, aprova pedidos e encerra as inscrições. **Sincronizar participantes** envia os campos suportados ao servidor; a geração exige um professor oficial e uma lista de alunos oficiais compatível com grupos de 4 ou 5.

A integração utiliza `GET /api/projects?teacherId=…`, `GET /api/projects/{id}`, `POST /api/projects`, `PUT /api/projects/{id}/weights`, `POST /api/projects/{id}/generations`, `GET /api/projects/{id}/generations` e `GET /api/projects/{id}/generations/{generationId}`. Em caso de resposta de geração inconclusiva, consulta o histórico antes de repetir o pedido. Os pedidos, prazos, associações professor–cadeira, conclusão e avaliação permanecem no estado partilhado da app.

Para preparar a API, consulta `docs/sprint3-generations-api.md`. Configura `EXPO_PUBLIC_STUDYMATCH_API_URL` com o endereço acessível ao aparelho e executa `npm ci` e `npx expo start` em `mobile`. Trocar de papel conserva a sessão; recarregar totalmente a app repõe o cenário inicial. O reinício do backend com o perfil `demo` repõe os dados da apresentação.

## Entrega e fontes

Os PRs #59, #60, #63 e #64 foram integrados sucessivamente nas branches de base. A branch de integração recupera o estado mobile final do PR #64 sobre a `main`, que já tinha recebido o PR #58.

O início e o ecrã Competências do Aluno usam o mesmo seletor do radar. A especialidade está no ecrã Competências, calculada pela função pura `deriveSpecialty`; o Overall é a média das competências conhecidas (0–100), incluindo zeros válidos. Carla: 60,5 Dados / 59,33 Programação → Arquiteto de Dados e Coder. Diogo: Design 100 / Programação e Comunicação 75 → Designer e Coder com empate explicado. Uma única competência mostra só a principal; nenhuma mostra o estado neutro. Enum real: ORGANISATION_AND_LEADERSHIP. A app não persiste especialidades nem Overall. Admin reutiliza a mesma derivação.

O catálogo, professores e associações demonstrativas ficam no AdminProvider da aplicação, não no ecrã Admin. O Professor projeta os mesmos IDs/nome/email/cadeiras desse estado, incluindo alterações preparadas no Admin. A entrada permite escolher o professor de demonstração. Os projetos/pedidos têm uma única fonte (TeacherPreviewProvider), partilhada com o percurso demonstrativo do Aluno. Projetos ficam ligados ao teacherId e só aparecem nas cadeiras atribuídas a esse professor.

O modo API não recebe esses dados. Professor é uma entrada explicitamente demonstrativa em desenvolvimento; as associações oficiais não existem. As notas e perfis oficiais do Aluno continuam nos clientes anteriores. Alterações em memória nunca mostram sucesso como se fossem oficiais. A aplicação reiniciada repõe exemplos; trocar de papel mantém o cenário para permitir revisão cruzada.

## Auditoria REST — A existente / B previsto / C por acordar

Contratos consultados nos controllers e DTOs do Sprint 3.

| Funcionalidade | Frontend | Endpoint existente | Estado/categoria |
| --- | --- | --- | --- |
| Consultar alunos | Admin e Aluno | GET /api/students; GET /api/students/{id} | Integrado / A |
| Editar/criar aluno | Fora desta etapa | POST /api/students; PUT /api/students/{id} | Não iniciado / A |
| Consultar professores | Admin e consulta de projetos | GET /api/users?role=TEACHER | Integrado / A |
| Consultar ADMIN | Estado indisponível | Role não inclui ADMIN | Aguarda #50 / B |
| Criar/editar professores | Formulários e preview | Nenhum no controller atual | Aguarda #52 / B |
| Cadeiras | Admin | GET /api/course-units, GET /{id}, POST /api/course-units | Integrado / A; POST só após confirmação |
| Editar/eliminar cadeira | Formulários e confirmação demonstrativa | Nenhum PUT/DELETE atual | Aguarda #51 / B |
| Questionário | Fluxo existente | GET/PUT /api/students/{id}/questionnaire | Leitura existente; escrita oficial não ligada nesta etapa / A |
| Competências | Radar/barras/especialidades | GET /api/students/{id}/profile | Integrado / A |
| Histórico académico | Fluxo existente | GET/POST /api/students/{id}/enrollments; PUT/DELETE /{enrollmentId} | Leitura/adição existente preservada; edição/eliminação fora de âmbito / A |
| Projeto inicial | Lê o projeto preparado da Fátima | GET /api/projects?teacherId=…; GET /api/projects/{id} | Integrado em leitura / A |
| Criar projeto | Rascunho e posterior sincronização dos aprovados | POST /api/projects | Guarda nome, descrição, alunos e pesos / A |
| Projetos elegíveis do aluno | Preview partilhado | Não existe elegibilidade/publicação | UI pronta, aguarda backend / B/C |
| Pedir participação/aprovar/rejeitar | Preview partilhado | Não existem | UI pronta / B |
| Encerrar inscrições e disponibilizar grupos | Confirmação e estado partilhado da sessão | Não existe operação oficial de publicação | UI demonstrativa / B/C |
| Gerar grupos e consultar histórico | Matching oficial e explicações | POST/GET /api/projects/{id}/generations; GET /{generationId} | Integrado / A |
| Avaliação | Grupo/individual, revisão 0–20 | Não existe | UI pronta / B/C |
| Agenda | Agrupa projeto+dia, mantém horas | API não fornece datas | UI pronta / B |

As inscrições académicas de `/enrollments` não são inscrições em projetos. A disponibilidade dos grupos para o aluno é assinalada na sessão após uma geração oficial válida. A lista de alunos aprovados constitui a lista de participantes enviada no POST do projeto.

## Percursos para avaliar

1. Admin → dados demonstrativos → criar uma cadeira e um professor, associar a cadeira ao professor e terminar sessão. Confirma a presença do professor na entrada de demonstração.
2. Aluno → Alice Martins → Projetos/Inscrições contém o trabalho da Fátima. O calendário mostra as datas de entrega e apresentação. Grupos começa vazio.
3. Professor → Fátima → Trabalho de Qualidade de Software → encerrar inscrições, gerar grupos e consultar a explicação. Confirma 23 alunos distribuídos em cinco grupos.
4. Aluno → Alice → Grupos/Ativos → consultar o grupo atribuído. Professor → Fátima → concluir projeto e atribuir notas de grupo ou individuais. Alice → Grupos/Concluídos → consultar a nota.
5. Professor → Fátima → criar outro projeto e abrir inscrições. Alice → pedir participação. Fátima → aceitar. O projeto e as datas passam a estar disponíveis para a Alice.
6. Reinicia a aplicação e o backend em modo de demonstração. O trabalho inicial volta a ter 23 alunos, inscrições abertas e grupos vazios. Confirma também que o Overall é igual entre Início e Competências.

## Auditoria Admin #58–#60

Correções concretas atualizadas no PR #60: semestre em formato textual era aceite como número; erro 409 numa leitura era apresentado como código de cadeira duplicado; o detalhe de utilizador ocultava erros de leitura atrás de estado vazio; evitado ajuste duplo do teclado no iOS, com dismiss por scroll. Sem redesign. #58 e #59 não foram reescritos nem fechados. A avaliação física de safe areas, temas e ecrãs pequenos continua pendente por indisponibilidade de dispositivo/simulador e react-native-web.

## Para os colegas — apenas contratos/regras em falta

Não são URLs implementadas nem acordadas: confirmar recursos com os responsáveis antes de os adicionar ao cliente.

- Professor–cadeira: leitura e gravação de relações por teacherId, unitId e academicYear, muitos-para-muitos, com autorização da identidade autenticada. Resposta deve devolver as associações oficiais e período aplicável.
- Projeto: faltam a cadeira, a capacidade, os prazos, o local e o estado de inscrição. A criação oficial já guarda o projeto e a lista de alunos sem executar o matching.
- Elegibilidade/pedidos: GET projetos elegíveis do aluno e pedidos do professor; POST pedido; decisão aceitar/rejeitar. Resposta com requestId, projectId, studentId, requestedAt, status e participantes aprovados. Servidor controla duplicados, concorrência, prazos e vagas; pendentes não ocupam lugares.
- Simulação/publicação: operação explícita de simulação sobre aprovados, devolvendo proposalId/versão, grupos/membros/competências e estado de revisão; publicação explícita e leitura da composição publicada para o aluno. O algoritmo fica integralmente no backend. A proposta antiga sem publicação não satisfaz este contrato.
- Avaliação: gravação explícita de nota de grupo ou mapa studentId→nota, escala/regras/autorizações e estado de confirmação. Acordar se/quando contribui para a nota académica; o frontend não presume qualquer atualização do perfil.
- Agenda: datas/horas/fuso e participação/associações oficiais para filtrar os eventos. Acordar política de apresentação anterior à entrega, grupos pequenos e ano letivo ativo.

## Testes e limites

Na pasta `mobile`:

```sh
npm run typecheck
npm run lint
npm run doctor
node --test src/features/admin/*.test.mjs src/features/student/*.test.mjs src/features/management/*.test.mjs
npx expo export --platform ios --platform android --output-dir .expo/role-cycle-bundles
```
