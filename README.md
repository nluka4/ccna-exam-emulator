# CCNA Exam Simulator

A single-user CCNA study application for importing your own questions, organizing them by Jeremy's IT Lab course day, running randomized practice exams, reviewing missed answers, and tracking long-term performance.

The application does **not** include Boson/Cisco proprietary question content or branding. The built-in questions are original demo data only.

## Stack

- **Frontend:** React, TypeScript, Vite, React Router, Tailwind CSS, Axios, Recharts
- **Backend:** Node.js, Express, TypeScript, Prisma, Zod, Multer, csv-parse
- **Database:** PostgreSQL
- **Infrastructure:** Docker + Docker Compose

## Architecture

Backend requests follow:

```text
Route -> Controller -> Service -> Repository -> Prisma -> PostgreSQL
```

- Controllers own HTTP concerns.
- Services own business rules such as CSV validation, randomization, answer evaluation, and scoring.
- Repositories own all Prisma/database access.
- React never calculates exam scores and never receives correct answers while an exam is in progress.

Exam questions are snapshotted into `ExamAttemptQuestion` as JSONB. This keeps historical attempts reviewable even if the source question is edited or deleted later.

## Directory structure

```text
.
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── validators/
│   │   ├── app.ts
│   │   └── server.ts
│   └── tests/
├── frontend/
│   └── src/
│       ├── api/
│       ├── components/
│       ├── hooks/
│       ├── layouts/
│       ├── pages/
│       ├── types/
│       └── utils/
├── examples/questions-template.csv
├── docker-compose.yml
└── .env.example
```

## Run with Docker

Prerequisite: Docker Desktop or Docker Engine with Compose.

```bash
cp .env.example .env
docker compose up --build
```

Open:

- Frontend: http://localhost:5173
- Backend health: http://localhost:4000/health
- PostgreSQL: localhost:5432

The backend container automatically runs `prisma migrate deploy` and the idempotent seed before starting.

Stop containers:

```bash
docker compose down
```

Keep the named PostgreSQL volume if you want exam history and imported questions to survive. To intentionally wipe the database:

```bash
docker compose down -v
```

Useful logs:

```bash
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f postgres
```

## Environment variables

Root `.env` for Docker Compose:

```env
POSTGRES_DB=ccna_exam_simulator
POSTGRES_USER=ccna_user
POSTGRES_PASSWORD=change_me_in_dev
PASSING_SCORE=825
```

Backend development variables are documented in `backend/.env.example`. Frontend API configuration is documented in `frontend/.env.example`.

## Local development without Docker for Node processes

You still need a reachable PostgreSQL database.

Backend:

```bash
cd backend
npm install
cp .env.example .env
npm run prisma:generate
npm run prisma:migrate:dev
npm run prisma:seed
npm run dev
```

Frontend:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

## CSV import

Use `examples/questions-template.csv` or download the same template from the Import page.

Required columns:

```text
external_id,day_number,topic,question_type,question,option_a,option_b,option_c,option_d,option_e,option_f,correct_answers,explanation
```

Supported question types:

- `SINGLE_CHOICE`
- `MULTIPLE_CHOICE`

Multiple correct answers use semicolons, for example:

```text
A;C
```

Empty option columns are ignored. Quoted commas and newlines are supported. Validation checks positive day numbers, required text, supported question type, at least two options, valid answer labels, correct answer cardinality, explanations, duplicate IDs within the file, and duplicate `external_id` values already stored in PostgreSQL.

Invalid rows are reported without crashing the server. Valid rows are imported transactionally.

## Exam behavior

1. Select one or more course topics.
2. Choose `10`, `25`, `50`, `100`, or all available questions.
3. Choose whether to randomize question and answer order.
4. The backend creates an `IN_PROGRESS` attempt and snapshot records.
5. The frontend receives question text, display options, and previously selected answers only.
6. Correct answers, `isCorrect`, and explanations are withheld until completion.
7. Each answer is saved to PostgreSQL, so browser refresh or closing/reopening the app preserves progress.
8. On finish, unanswered questions count as incorrect and multiple-choice answers require an exact set match.

## Scoring

Percentage:

```text
correctAnswers / totalQuestions * 100
```

Practice scaled score:

```text
round(percentage * 10)
```

The default passing threshold is `PASSING_SCORE=825`. This is an application practice score and does **not** claim to reproduce Cisco's proprietary scoring algorithm.

## REST API

### Topics

- `GET /api/topics`
- `GET /api/topics/:id`
- `GET /api/topics/:id/questions`

### Questions

- `GET /api/questions`
- `GET /api/questions/:id`
- Filters: `search`, `topicId`, `questionType`, `dayMin`, `dayMax`

### Import

- `POST /api/import/questions` with multipart field `file`

### Exams

- `POST /api/exams`
- `GET /api/exams`
- `GET /api/exams/active`
- `GET /api/exams/:id`
- `PUT /api/exams/:examId/answers/:attemptQuestionId`
- `POST /api/exams/:id/finish`

### Statistics

- `GET /api/statistics/overview`
- `GET /api/statistics/history`

Successful responses use:

```json
{ "success": true, "data": {} }
```

Errors use:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "...",
    "details": {}
  }
}
```

## Tests and validation

Backend business-critical tests cover single-choice evaluation, multiple-choice exact matching, unanswered questions, percentage/scaled score, pass/fail, CSV parsing, invalid answer references, and duplicate IDs inside an import.

```bash
cd backend
npm test
npm run build
npm run prisma:validate
```

Frontend:

```bash
cd frontend
npm run build
```

## Troubleshooting

### Port 5432 is already in use

Stop the local PostgreSQL service using the port, or change the host-side mapping in `docker-compose.yml`.

### Frontend shows API/network errors

Check:

```bash
docker compose ps
docker compose logs -f backend
```

Confirm the backend health endpoint responds at `http://localhost:4000/health`.

### Prisma cannot reach PostgreSQL

Wait for the PostgreSQL health check, then inspect:

```bash
docker compose logs -f postgres
docker compose logs -f backend
```

### Requested question count is larger than available

The setup page shows the exact number available in selected topics and blocks an invalid start request. Choose a smaller fixed count or **All available**.
