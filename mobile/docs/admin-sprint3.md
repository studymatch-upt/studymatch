# Administrador — Sprint 3

Implementação exclusivamente em `mobile/`, num worktree isolado baseado na main `8f062bc`. O trabalho anterior não commitado de Aluno/Professor e as alterações locais de backend/web/configurações ficaram preservados no checkout original e fora destes commits. Não foi feito merge, squash, rebase destrutivo ou eliminação de branches.

| Conjunto | Issue mobile → original | Branch | PR/base |
| --- | --- | --- | --- |
| Admin Base | [#55](https://github.com/studymatch-upt/studymatch/issues/55) → #50 | `feature/55-mobile-admin-base` | [#58](https://github.com/studymatch-upt/studymatch/pull/58) → main |
| Course Units | [#56](https://github.com/studymatch-upt/studymatch/issues/56) → #51 | `feature/56-mobile-course-units` | [#59](https://github.com/studymatch-upt/studymatch/pull/59) → branch #55 |
| Teacher Management | [#57](https://github.com/studymatch-upt/studymatch/issues/57) → #52 | `feature/57-mobile-teacher-management` | [#60](https://github.com/studymatch-upt/studymatch/pull/60) → branch #56 |

As três issues mobile são sub-issues formais das originais. Os PRs só referenciam o fecho das issues mobile; #50–#52 não foram marcadas como concluídas ou fechadas. As branches seguem `CONTRIBUTING.md` e os commits usam Conventional Commits.

## Como abrir o trabalho local

O checkout completo desta entrega está em `C:\studymatch\mobile\.expo\admin-sprint3`, na branch final encadeada. O checkout original continua na branch anterior, com os seus ficheiros locais intactos.

```powershell
cd C:\studymatch\mobile\.expo\admin-sprint3\mobile
npx expo start --dev-client --offline
```

Abrir na Development Build existente, sem gerar uma build EAS. As dependências já instaladas no checkout original são encontradas pela resolução de módulos dos diretórios superiores; não foi instalado software nem alterado package.json/lockfiles. Num checkout independente, usar as dependências do projeto segundo o README.

No painel inicial, escolher **Explorar Administrador · demo**, ou Administrador no login demonstrativo. O modo inicial consulta a API configurada por `EXPO_PUBLIC_STUDYMATCH_API_URL` (definir a variável no terminal deste checkout para usar dados reais). Para avaliar sem API, escolher **Explorar dados demonstrativos**. Não há transição automática ou silenciosa para exemplos.

## Ecrãs e percursos

- Início: saudação genérica, quatro indicadores compactos, quatro ações rápidas. Sem dados conhecidos, usa travessão; validações pendentes aguardam backend.
- Utilizadores: filtro Alunos/Professores/Administradores e pesquisa. Consulta oficial dos Alunos e Professores; ADMIN indisponível no contrato atual. Detalhe do Aluno consulta competências oficiais e deriva a especialidade, sem mudar os ecrãs do Aluno.
- Cadeiras: lista, filtros de ano/semestre, detalhes, criar/editar com revisão, pesos académicos. Eliminar exige confirmação no preview e respeita o exemplo com registos associados.
- Professores: dentro de Utilizadores, lista, detalhe, criar/editar, seleção vertical com Adicionar/Remover e contagem por ano letivo; relações muitos-para-muitos preparadas.
- Perfil: avatar, identidade demonstrativa, papel, informação institucional indisponível explicitada, um único switch de tema e saída.

## Integração e dependências

| Operação | Estado |
| --- | --- |
| GET alunos, professores, cadeiras e perfil de competências | Integrado nos endpoints existentes; loading/erro/vazio/retry |
| POST cadeira | Integrado, apenas após confirmação explícita; testes usam mock |
| Consulta ADMIN/autenticação oficial | Aguarda #50; entrada atual só em desenvolvimento, sem JWT ou privilégios reais |
| PUT/DELETE cadeira | Aguarda #51; preview local, sem URLs de escrita inventadas; mensagem HTTP 409 preparada |
| POST/PUT professor | Aguarda #52; formulários e preview, gravação no servidor desativada |
| Professor–cadeira por ano letivo | Tipos e seleção preparados; sem persistência oficial ou sucesso falso |
| Curso, estado da conta, validação de professores | Informação não disponibilizada; não foi inventada |

Os dados demonstrativos vivem só em memória e desaparecem ao terminar a sessão. Não alteram base de dados, perfis, notas, projetos ou algoritmos. Nenhum DELETE ou escrita real foi executado durante os testes.

## Validação e limites

TypeScript e ESLint passaram em cada conjunto. Passaram 20 testes na base, 25 com Cadeiras e 30 na entrega final (15 existentes do Aluno e 15 novos). A exportação local iOS/Android foi concluída nas três etapas. Os testes novos cobrem contratos, pesquisa, estados HTTP, formulários, pesos sem soma obrigatória, duplicados, seleção múltipla e associações por ano. Não há dependência nova de testes ou de dropdowns.

Não existe simulador/dispositivo nativo acessível e react-native-web não está instalado. Não foram geradas screenshots reais nem feita inspeção visual no iPhone. Dark/light mode, teclado, safe areas e responsividade são preparados pelos componentes existentes; a avaliação visual de produto continua pendente. Bundles compilados não substituem essa avaliação.

## Ficheiros modificados por conjunto

Consultar o diff de cada PR para a lista exata. Base: rotas de entrada/Admin, `AppSelect`, `features/admin/AdminSession`, `AdminProvider`, `AdminUI`, `AdminScreens`, `adminModel`, `adminApi`, testes e transporte exportado de `studentApi`. Cadeiras: rotas `admin/course`, `CourseScreens`, `courseApi`, `courseModel` e testes, adaptação da aba/ação rápida e fixture protegida. Professores: rotas `admin/teacher`, `TeacherScreens`, `teacherModel`, testes e adaptação de Utilizadores/ação rápida. Os três guias detalhados acompanham cada commit.

- [Admin Base](admin-base.md)
- [Cadeiras](admin-course-units.md)
- [Professores](admin-teachers.md)
