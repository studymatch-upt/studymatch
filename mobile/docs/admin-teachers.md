# Professores — mobile #57, relacionado com #52

Este conjunto depende de Cadeiras (#56 / PR #59) e da base Admin (#55 / PR #58). Utilizadores → Professores tem lista, pesquisa nome/email, detalhe, formulários de criação/edição e seleção de várias cadeiras. Não adiciona abas principais.

`GET /api/users?role=TEACHER` existe e é usado no modo API. UserResponse só devolve id, nome, email e papel. Estado da conta e contagem de cadeiras ficam indisponíveis, em vez de mostrar valores inventados. POST/PUT de professores não existem em main nem no checkout de backend inspecionado; o modo API permite preparar campos mas não guardar. Não são enviadas chamadas para endpoints apenas previstos na issue #52.

Os formulários contêm apenas nome completo e email institucional como dados do professor, sem palavra-passe ou campos obrigatórios inventados. Não se presume um domínio institucional específico. O tratamento de 400, 409/email duplicado, 404/professor inexistente e erros de comunicação está preparado e coberto com testes simulados, mas não representa integração de escrita já concluída.

A associação professor–cadeira é um tipo separado (`TeachingAssignment`), com teacherId, unitId e academicYear. Suporta vários professores para a mesma cadeira e várias cadeiras/anos por professor. O dropdown apresenta uma lista vertical e uma seta; escolher → Adicionar atualiza a seleção do ano escolhido, com contagem automática e remoção independente. Impede duplicados e cadeiras que deixaram de existir. Rascunhos de outros anos mantêm-se ao mudar o ano. Não existe endpoint inventado para guardar a associação.

Em **Explorar dados demonstrativos**, a gravação após revisão altera só memória e mostra sucesso explicitamente demonstrativo. Os exemplos podem ser usados para validar o filtro por cadeira e ver as associações no detalhe das cadeiras. No modo API, o filtro fica indisponível até existirem associações reais e a gravação permanece bloqueada. Eliminar/desativar contas e alterar papéis continuam fora de âmbito.

Validação: testes do formulário, normalização e emails duplicados, seleção de três cadeiras, duplicados/remoção, relações muitos-para-muitos por ano, períodos inválidos, erros HTTP e rede com fetch simulado, mais testes anteriores, TypeScript, lint e bundles iOS/Android. Não foram efetuadas escritas reais no backend.

Sem dispositivo/simulador nativo acessível, não houve inspeção visual no iPhone nem screenshots reais. O código reutiliza tokens, temas, safe areas, scroll, teclado e controlos partilhados existentes; isso não substitui avaliação visual. A issue backend #52 mantém-se aberta. Não fazer merge.
