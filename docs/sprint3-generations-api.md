# Sprint 3 — gerações de grupos e demonstração

## Preparar a base de demonstração

Na raiz do repositório, com JDK 21 e o Docker a correr:

```sh
docker compose --profile demo up -d --wait mysql-demo
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=demo
```

Em Windows PowerShell, usa `./mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=demo"`. A API fica em `http://localhost:8080`. O perfil `demo` usa a base dedicada `group_matcher_demo`, na porta MySQL 3307. Cada arranque do backend repõe essa base com os dados da apresentação. A base de desenvolvimento `group_matcher` usa o serviço `mysql`.

O cenário abre com a professora **Fátima Leal** (`fatima.leal@demo.studymatch.test`) e os 23 alunos inscritos em **Trabalho de Qualidade de Software**. Na app, a Fátima pode encerrar as inscrições e gerar os grupos. A Alice Martins pode consultá-los no separador **Grupos** da mesma sessão da app. Um recarregamento completo da app volta a apresentar as inscrições abertas e os grupos vazios, mesmo com o backend ligado. Para mostrar um pedido novo, cria e abre outro projeto como Fátima e entra como Alice para pedir participação.

O ficheiro `backend/src/main/resources/demo/sprint3-students.csv` contém as 18 respostas de cada aluno, três por competência. Como na app, a API guarda a média arredondada das três respostas em cada competência. Os perfis usam o cálculo oficial sobre o questionário e as notas de 0 a 20. A descrição do projeto identifica o cenário de demonstração, e os emails do seed usam domínios `.test`.

## Percurso da API

| Ação | Pedido |
| --- | --- |
| Obter professor e projeto | `GET /api/users?role=TEACHER`, depois `GET /api/projects?teacherId={teacherId}` |
| Consultar o projeto e alunos elegíveis | `GET /api/projects/{id}` devolve `students` e `competencyWeights` |
| Consultar dados académicos | `GET /api/students`, depois `GET /api/students/{studentId}/questionnaire`, `/enrollments` e `/profile` |
| Criar outro projeto | `POST /api/projects` com `name`, `teacherId` e `studentIds`. `description` e `competencyWeights` são opcionais |
| Alterar pesos do projeto | `PUT /api/projects/{id}/weights` com `competencyWeights`. Um objeto substitui os pesos anteriores. Omissão ou `null` repõe os seis pesos iguais |
| Gerar grupos | `POST /api/projects/{id}/generations`, sem corpo. `201` devolve a geração e a sua URL no cabeçalho `Location` |
| Listar histórico | `GET /api/projects/{id}/generations` devolve `id`, `generatedAt` e `groupCount` |
| Consultar grupos e explicações | `GET /api/projects/{id}/generations/{generationId}` devolve os resultados guardados |
| Alterar uma nota | `PUT /api/students/{studentId}/enrollments/{enrollmentId}` com `{"grade":20}`. Para uma cadeira repetida, altera a tentativa mais recente para que a mudança se reflita no perfil |

Para a apresentação, usa os IDs devolvidos pela API. Faz uma primeira geração, altera os pesos ou uma nota e volta a gerar. O histórico passa a ter duas entradas. Volta a abrir a primeira pelo seu `id` para comparar. Com os 23 alunos, os tamanhos são `5, 5, 5, 4, 4`.

## Contrato de leitura mobile

- `groups[].id` identifica o grupo. `number` é a posição na geração. Cada membro tem `id`, `name` e `scores` por competência.
- `explanation.competencyAverages` conta só alunos com dados na competência. Uma chave ausente significa dados insuficientes para a média.
- `groupScore` é a média das pontuações ponderadas dos membros. `overallScore` é a média das pontuações dos grupos dessa geração. `difference` é `groupScore - overallScore`, em pontos. Perfis e pontuações usam 0 a 100.
- `strengths` associa o ID do aluno à sua competência mais forte entre aquelas com peso positivo. `missingCompetencies` indica competências importantes para as quais o grupo ficou sem um membro forte. `studentsWithoutData` contém os IDs dos alunos cuja colocação foi estimada por falta de dados.
- Uma geração migrada do Sprint 1 preserva grupos e membros. Usa a data de criação do projeto, `explanation: null` e `scores: {}`. As gerações novas guardam o nome, as pontuações e as explicações disponíveis no momento da execução.
- Em caso de erro, usa `status` e `detail` da resposta `application/problem+json` quando disponíveis. `400` indica pedido malformado ou campos inválidos, `404` indica recurso desconhecido ou geração de outro projeto, e `422` indica uma regra de negócio, como pesos inválidos, alunos duplicados ou uma turma incompatível com grupos de 4 e 5.
- Este contrato cobre a criação do projeto, os alunos selecionados e a consulta de gerações pelo professor. A publicação para os alunos, a avaliação, os pedidos de inscrição e as associações professor–cadeira mantêm os contratos pendentes do PR #64.

## Exemplo validado com MockMvc

Configuração aplicada ao projeto devolvido pela API:

```http
PUT /api/projects/1/weights
Content-Type: application/json

{"competencyWeights":{"DATABASES":0.5,"PROGRAMMING":0.3,"COMMUNICATION":0.2}}
```

O primeiro `POST /api/projects/1/generations` devolveu `201` e `Location: /api/projects/1/generations/1`. A consulta dessa URL devolveu o resultado abaixo, abreviado ao primeiro grupo e ao seu primeiro membro.

```json
{
  "id": 1,
  "projectId": 1,
  "generatedAt": "2026-12-06T16:26:32.239418Z",
  "groups": [
    {
      "id": 1,
      "number": 1,
      "name": "Group 1",
      "members": [
        {
          "id": 10,
          "name": "João Pereira",
          "scores": {
            "PROGRAMMING": 74.125,
            "MATHEMATICS_AND_LOGIC": 62.88461538461539,
            "DATABASES": 72.5,
            "DESIGN_AND_UX": 42.5,
            "COMMUNICATION": 80.0,
            "ORGANISATION_AND_LEADERSHIP": 67.5
          }
        }
      ],
      "explanation": {
        "competencyAverages": {
          "ORGANISATION_AND_LEADERSHIP": 61.0,
          "PROGRAMMING": 57.1,
          "DATABASES": 62.2,
          "COMMUNICATION": 66.0,
          "DESIGN_AND_UX": 45.5,
          "MATHEMATICS_AND_LOGIC": 78.4
        },
        "groupScore": 61.4,
        "overallScore": 60.7,
        "difference": 0.7,
        "strengths": {
          "10": "COMMUNICATION",
          "15": "COMMUNICATION",
          "16": "COMMUNICATION",
          "18": "COMMUNICATION",
          "22": "DATABASES"
        },
        "missingCompetencies": [],
        "studentsWithoutData": []
      }
    }
  ]
}
```

Na demonstração foi atualizada para 20 a nota 16 da segunda tentativa de AED da Carla. A sua pontuação de Programação passou de 59,33 a 64,00. A segunda geração usou `{"DESIGN_AND_UX":1}` e o primeiro grupo devolveu uma pontuação de 55.2. Consultar novamente a primeira geração devolveu o mesmo JSON da primeira execução.

`GET /api/projects/1/generations` devolveu:

```json
[
  {
    "id": 2,
    "generatedAt": "2026-12-06T16:26:32.295142Z",
    "groupCount": 5
  },
  {
    "id": 1,
    "generatedAt": "2026-12-06T16:26:32.239418Z",
    "groupCount": 5
  }
]
```
