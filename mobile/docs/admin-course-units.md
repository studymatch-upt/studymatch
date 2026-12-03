# Cadeiras — mobile #56, relacionado com #51

Este conjunto depende de Admin Base (#55 / PR #58). A aba Cadeiras tem pesquisa por nome/código, dropdowns de ano e semestre, detalhes e formulário reutilizado para criação e edição. O curso e as associações oficiais de professores não existem nos DTOs atuais; são apresentados como informação indisponível, nunca inferidos.

Contrato consultado em main: CourseUnitRequest, CourseUnitResponse, CourseUnitController e CourseUnitService. Código de 1–20 letras/algarismos; nome até 120 caracteres; ano 1–5; semestre 1 ou 2; pelo menos uma competência; cada peso estritamente superior a zero e no máximo 1. Os pesos não têm de somar 1 e não são percentagens de projeto. Campos vazios não são enviados como zero. A edição conserva o código.

`GET /api/course-units` alimenta a lista. `POST /api/course-units` está implementado e só é enviado depois de rever dados e confirmar **criação no servidor**. Não foram efetuadas escritas reais durante o desenvolvimento/testes; os testes substituem fetch.

PUT e DELETE ainda não existem no controller. O modo API permite preparar o formulário de edição, mas não permite guardar nem eliminar. Não foram inventadas URLs de escrita para estas operações. A integração futura tem de confirmar o DTO PUT e usar o status HTTP existente no transporte para tratar 400/404/409. O erro 409 de eliminação tem mensagem específica sobre registos académicos associados; não é contornado.

Em **Explorar dados demonstrativos**, criar/editar/eliminar atualiza só memória, com confirmação explícita. Bases de Dados é um exemplo protegido por registos académicos fictícios: tentar eliminar apresenta o bloqueio. Qualidade de Software/Gestão de Projetos permitem explorar a eliminação local. Este comportamento não verifica nem altera uma base de dados real. Seleções de professores de preview são removidas junto com cadeiras eliminadas apenas nesta memória demonstrativa.

Validação: testes do payload, limites, pesos, filtros combinados, duplicados, bloqueio de eliminação, POST simulado e HTTP 409, além dos testes existentes, TypeScript, lint e bundles locais. Não foi possível fazer inspeção visual num iPhone ou gerar screenshots reais. A issue backend #51 continua aberta.
