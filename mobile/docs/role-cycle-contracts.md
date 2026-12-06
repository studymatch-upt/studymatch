# Sprint 3 — ciclo entre papéis e contratos

## Gerações oficiais do professor

A partir da entrada de desenvolvimento, abre **Projetos do professor · servidor**. Seleciona o professor devolvido pela API e abre um projeto. A seleção de identidade é de desenvolvimento. O login de produção segue o percurso existente.

Para criar um projeto, escolhe **Criar projeto**. O formulário pede o nome e a descrição, os alunos elegíveis, os pesos opcionais e a confirmação. O `POST /api/projects` guarda estes campos. Cadeira, prazos, sala e capacidade pertencem ao percurso demonstrativo enquanto aguardam suporte oficial. O projeto é criado sem grupos.

1. Em **Alunos**, confirma os elegíveis devolvidos pelo detalhe do projeto.
2. Em **Geração**, edita e guarda os pesos. Podes repor os pesos iguais do servidor e guardar pesos cujo total difira de 100%.
3. Gera grupos. A animação corre durante o pedido e respeita a redução de movimento. A resposta da API determina a contagem e a composição mostradas no resultado. Toca em **Ver grupos** para consultar os membros e a explicação. No projeto do perfil `demo`, o backend distribui 23 alunos em grupos de 5, 5, 5, 4 e 4.
4. Altera novamente os pesos, volta a gerar e abre a primeira entrada pelo identificador em **Histórico**. Aos membros históricos só se aplica a derivação de especialidades sobre `scores` da própria geração. Gerações anteriores à introdução de `scores` mantêm os membros e omitem especialidades.

A integração utiliza `GET /api/projects?teacherId=…`, `GET /api/projects/{id}`, `PUT /api/projects/{id}/weights`, `POST /api/projects/{id}/generations`, `GET /api/projects/{id}/generations` e `GET /api/projects/{id}/generations/{generationId}`. Em caso de resposta de geração inconclusiva, consulta o histórico antes de repetir o pedido. O estado de publicação, pedidos de inscrição, datas e associações professor–cadeira dependem dos respetivos contratos.

Para preparar a API, consulta `docs/sprint3-generations-api.md`. Configura `EXPO_PUBLIC_STUDYMATCH_API_URL` com o endereço acessível ao aparelho e executa `npm ci` e `npx expo start` em `mobile`. A entrada de aluno usa o catálogo da API e mostra as contas de teste.

## Entrega e fontes

Os PRs #59, #60, #63 e #64 foram integrados sucessivamente nas branches de base. A branch de integração recupera o estado mobile final do PR #64 sobre a `main`, que já tinha recebido o PR #58.

Perfil/Competências do Aluno usam o mesmo seletor do radar e a função pura `deriveSpecialty`. Carla: 60,5 Dados / 59,33 Programação → Arquiteto de Dados e Coder. Diogo: Design 100 / Programação e Comunicação 75 → Designer e Coder com empate explicado. Uma única competência mostra só a principal; nenhuma mostra o estado neutro. Enum real: ORGANISATION_AND_LEADERSHIP. Não há persistência ou segundo cálculo de pontuações. Admin reutiliza a mesma derivação.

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
| Projetos antigos | Consulta separada sem alterar estados | GET /api/projects?teacherId=…; GET /api/projects/{id} | Integrado em leitura / A |
| Criar projeto | Formulário oficial em quatro passos | POST /api/projects | Guarda nome, descrição, alunos e pesos / A |
| Projetos elegíveis do aluno | Preview partilhado | Não existe elegibilidade/publicação | UI pronta, aguarda backend / B/C |
| Pedir participação/aprovar/rejeitar | Preview partilhado | Não existem | UI pronta / B |
| Encerrar inscrições/simular/publicar | Passos e confirmação separados | Não existem | UI pronta / B/C |
| Avaliação | Grupo/individual, revisão 0–20 | Não existe | UI pronta / B/C |
| Agenda | Agrupa projeto+dia, mantém horas | API não fornece datas | UI pronta / B |

As inscrições académicas de `/enrollments` não são inscrições em projetos. Os grupos devolvidos no modelo antigo não têm marcador de publicação: são consultados separadamente e nunca expostos como grupos definitivos do Aluno. Não se chama POST de projetos para imitar inscrição/simulação.

## Percursos para avaliar

1. Admin → dados demonstrativos → criar/editar professor e escolher cadeiras por ano → terminar sessão. A entrada Professor permite selecionar esse mesmo professor. O formulário de projeto usa apenas as suas cadeiras de demonstração.
2. Professor inicial → projeto Biblioteca → aceitar Leonor (opcional) e rejeitar Miguel e Rita → encerrar inscrições → consultar proposta escrita → publicar com confirmação → concluir → avaliar em grupo/individual. Não existe matching no frontend.
3. Aluno local → Projetos → Ciclo partilhado → Ana Silva mostra inscrição aprovada e só vê o grupo depois da publicação; Tiago permite pedir participação. As identidades são explicitamente de exemplo, separadas da conta real.
4. Existem duas propostas escritas para Biblioteca: oito aprovados iniciais (4 + 4) ou os mesmos oito com a Leonor (5 + 4). Para outros elencos a interface indica que a simulação depende do servidor. O Perfil Professor permite repor o cenário.
5. Agenda do Professor e calendário do Aluno leem os mesmos projetos. O Aluno só recebe eventos dos projetos aprovados nesse preview. Projetos e datas iguais são agrupados sem perder as horas.
6. Entrada → **Projetos do professor · servidor** abre a criação oficial e a gestão de gerações descritas no início.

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
