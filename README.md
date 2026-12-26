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

## Converted exam archive import (ZIP)

The Import page also accepts a converted-exam archive such as `ccna_searchable_exams.zip`:

```text
Exam_A/exam_A.csv
Exam_A/images/q01_question.png
Exam_A/images/q05_answer.png
...
page_map.csv   (optional: exam,q_no,start_page,end_page,note)
review.csv     (optional: exam,q_no,issue)
```

Each exam CSV has exactly these columns:

```text
exam,q_no,type,category,question,code_block,options,correct_answer,explanation,reference,question_image,answer_image
```

- Supported `type` values: `single_choice`, `multiple_choice`, `drag_and_drop`, `lab`, `other`.
- Options: `A. text || B. text`; answers `C` or `A, D`; drag and drop `ITEMS: a | b || TARGETS: x | y` with answers `target -> item || target -> item` (repeated targets form category groups, items may be reused, unused items are allowed). `UNKNOWN` answers are kept but never scored.
- Literal `\n` sequences become line breaks; command indentation is preserved.
- The text was read from the PDF, so the importer repairs its systematic misreadings: the digit 0 read as `@` (`Area @`, `Fa@/1`) or as `e` in interface names (`Fae/4`), and the `_ ` / `. ` left where a radio button was in front of an answer choice.
- Questions get stable, source-qualified IDs such as `exam-a-q01`, and images are stored per exam (`exam-a/q01_question.png`), so identical file names in different exams never collide. Empty `answer_image` values are fine.

The upload is extracted safely (no path traversal, symlinks or oversized entries), validated, and shown as a **preview** (counts by exam and type, row warnings, rejected rows, mock-ineligibility reasons) before anything is written. Confirming imports each valid row; existing IDs are skipped, so retrying the same archive is safe and keeps edits made in the question bank. Rows that cannot be imported are listed with the reason.

Each question is sorted into a course day (Jeremy's IT Lab days 1-63) by a keyword classifier over its text, category, choices and explanation; a question whose category names no CCNA domain gets the domain of that day. Questions imported before this existed can be sorted with **Sort into course days** in the question bank, and a day can be changed per question in the editor. Categories that name a CCNA domain are mapped to it. `review.csv` and `page_map.csv` notes are attached to their questions and shown as OCR warnings in the question bank, where domains, text, options, answer keys and drag-and-drop mappings can be corrected (the same validation runs again), OCR reviews marked resolved, and spoiler-free exhibits approved.

### Question pictures

The question image of each row is the original page and the faithful copy of the question (the CSV text can contain reading errors). Exams and the question bank show it, with the text version behind a toggle. Two parts of a page can reveal the answer, so the shown copy is cut: the bold `N/74 title` header (titles often name the answer) and the answer choices (pages can show the correct choice in a green box). The choices are located by their radio buttons / check boxes and rendered as answer buttons instead. The untouched page and the answer image stay locked until the exam is finished. Cleaned copies are cached next to the originals (`*.exam-v2.png`).

### Application data directory

Imported PNGs, approved exhibits and a copy of each imported CSV are stored outside Git in `APP_DATA_DIR` (default `%LOCALAPPDATA%\ccna-exam-simulator` on Windows, `~/.local/share/ccna-exam-simulator` elsewhere; `/data` on the `app_data` Docker volume). They survive restarts as long as that directory/volume is kept.

## Exam behavior

1. Select one or more course topics.
2. Choose `10`, `25`, `50`, `100`, or all available questions.
3. Choose whether to randomize question and answer order.
4. The backend creates an `IN_PROGRESS` attempt and snapshot records.
5. The frontend receives question text, display options, and previously selected answers only.
6. Correct answers, `isCorrect`, and explanations are withheld until completion.
7. Each answer is saved to PostgreSQL, so browser refresh or closing/reopening the app preserves progress.
8. On finish, unanswered questions count as incorrect and multiple-choice answers require an exact set match.

Practice exams draw only scorable choice questions from the selected course days.

## CCNA Mock Exam

**Mock Exam** builds a timed exam from every eligible course and imported question that has a CCNA domain, weighted by the CCNA 200-301 v1.1 blueprint:

| Domain | Weight |
| --- | --- |
| Network Fundamentals | 20% |
| Network Access | 20% |
| IP Connectivity | 25% |
| IP Services | 10% |
| Security Fundamentals | 15% |
| Automation and Programmability | 10% |

- 75 items by default (`MOCK_EXAM_DEFAULT_QUESTIONS`), of which 4 are interactive labs (`MOCK_EXAM_DEFAULT_LABS`); both numbers can be changed, and shorter mocks suggest fewer labs. These are presets of this app, not Cisco's numbers. Quotas use largest-remainder rounding with a stable tie-break (remainder, then weight, then blueprint order).
- The setup page shows required vs eligible questions per domain. If the bank is short it lists the deficits and the largest feasible count, which you can choose explicitly. Quotas and eligibility are enforced on the server.
- Questions are drawn randomly without replacement and shuffled; answer options are shuffled only when no option refers to another ("All of the above", "Both A and C").
- Excluded from the mock: labs without a verified definition, other unscored items, unknown answers, unparseable options or invalid keys, unvalidated drag-and-drop mappings, questions without a domain, pending OCR reviews that affect choices/text, and exhibit-dependent questions that have neither a question picture nor an approved exhibit. During the mock only the cleaned question picture is shown (see *Question pictures*), never the original page.
- A 120-minute server-side deadline (`MOCK_EXAM_MINUTES`). One question at a time: the answer can change until **Next**, then it is locked. Skipping and submitting ask for confirmation. Refresh resumes at the same question. At the deadline the attempt is finalized automatically (on access and by a background sweep); unanswered questions count as incorrect.
- Results show the raw score, percentage, practice scaled score, per-domain results, and missed/unanswered questions with explanations, references and answer images. Answer images and keys are only served once the attempt is completed. Mock attempts are labelled in history; all scores are practice scores.

## Appearance

The app has a light and a dark theme. It follows the system until you use the button in the header, and then remembers the choice in the browser. Colours are CSS variables in `frontend/src/index.css`, mapped to class names in `frontend/tailwind.config.js`. Consoles stay dark in both themes.

## Interactive labs

**Labs** lists hands-on labs with simulated Cisco devices. Pick a lab, open a device from the topology or its console tab, and configure it. The simulator is written in TypeScript and runs in the backend; typed commands never reach a shell, a real device or the network.

- Consoles support IOS modes, abbreviations, `?`, Tab, history (arrow keys), `do`, `no`, pasted blocks and `show ... | include`. A command outside the simulated set is refused with a message and changes nothing.
- Each accepted command is stored in order on the server. A refresh, a lost connection or a second tab continues from the last accepted state.
- Grading looks at the resulting configuration and at simulated traffic, so different commands with the same effect earn the same points. Each requirement has its own weight; a lab that was never changed earns 0.
- Practice labs offer hints, **Check work**, reset, an optional clock and a review with the example solution. In a mock exam all of this stays closed until the whole exam ends, and **Next** closes the lab permanently.
- A lab in a mock counts as one item and earns 0 to 1 point. The number of fully correct items is shown separately from the points.

In practice labs, a command typed in the wrong mode keeps the error a real device prints and adds a hint, for example to use `do` or `end`. Mock exams show only the device output.

### Loading labs

Lab definitions are JSON files, validated by `backend/src/labs/definition.ts`. Keep definitions based on private material outside this repository. An original example is in `backend/src/labs/examples`.

```bash
cd backend
npm run labs -- verify <directory>            # plays each solution and checks the grading
npm run labs -- import <directory> --dry-run  # shows what would change
npm run labs -- import <directory>
npm run labs -- export <directory>            # writes the stored definitions back to files
```

A definition is attached to the imported question with the same ID. The question itself is not changed, and importing the same files again changes nothing. With Docker, copy the files to the data volume first:

```bash
docker compose cp <directory>/. backend:/data/labs/
docker compose exec backend npm run labs -- import /data/labs
```

## Scoring

Percentage:

```text
correctAnswers / totalQuestions * 100
```

In a mock exam with labs, the points earned (including partial lab credit) replace `correctAnswers`.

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
- `GET /api/questions/summary`
- `GET /api/questions/:id`
- `PATCH /api/questions/:id` (domain, text, code, raw options/answer, explanation, `exhibitRequired`, `reviewResolved`, `topicDay`)
- `POST /api/questions/assign-topics` (sorts imported questions that have no course day yet)
- `GET /api/questions/:id/images/:kind` (`picture` = cleaned page, always available; `question`, `answer`, `exhibit`; `question` and `answer` return 403 while the question is in a running exam)
- `POST /api/questions/:id/exhibit` (multipart `file`, or `{ "useQuestionImage": true }`), `DELETE /api/questions/:id/exhibit`
- Filters: `search`, `topicId`, `questionType`, `dayMin`, `dayMax`, `domain` (or `UNASSIGNED`), `sourceExam`, `origin` (`IMPORTED`/`COURSE`), `hasReviewFlags`, `mockEligible`, `ineligibleReason`

### Import

- `POST /api/import/questions` with multipart field `file` (CSV)
- `POST /api/import/archive` with multipart field `file` (ZIP) → preview with a `token`
- `GET /api/import/archive/:token`, `POST /api/import/archive/:token/commit`, `DELETE /api/import/archive/:token`

### Exams

- `POST /api/exams`
- `GET /api/exams`
- `GET /api/exams/active`
- `GET /api/exams/:id`
- `PUT /api/exams/:examId/answers/:attemptQuestionId` (`selectedOptionLabels` or `dragDropResponse`)
- `POST /api/exams/:id/finish`
- `GET /api/exams/:examId/questions/:attemptQuestionId/:kind` (`picture`, `exhibit`, `question-image`, `answer-image`; the last two only after completion)

### Mock exams

- `GET /api/mock-exams/availability?questionCount=100`
- `POST /api/mock-exams` `{ "questionCount": 75, "labCount": 4 }` (without `labCount`: no labs)
- `GET /api/mock-exams/active`, `GET /api/mock-exams/:id`
- `PUT /api/mock-exams/:id/questions/:position/answer`
- `POST /api/mock-exams/:id/advance` `{ "fromPosition": 3, "answer": { ... } }`
- `POST /api/mock-exams/:id/submit`

### Labs

- `GET /api/labs`, `GET /api/labs/:labId/history`
- `POST /api/labs/:labId/sessions`, `GET /api/labs/sessions/:id`
- `POST /api/labs/sessions/:id/commands` `{ "requestId": "<uuid>", "revision": 0, "device": "SwitchA", "lines": ["enable"] }`
- `POST /api/labs/sessions/:id/{assist,check,hint,reset,submit}`

### Statistics

- `GET /api/statistics/overview`
- `GET /api/statistics/history`

Both accept `?mode=MOCK` or `?mode=PRACTICE`; without it, all completed exams count.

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

Backend business-critical tests cover single-choice evaluation, multiple-choice exact matching, unanswered questions, percentage/scaled score, pass/fail, CSV parsing, invalid answer references, and duplicate IDs inside an import. They also cover converted-archive parsing, safe ZIP extraction, drag-and-drop parsing and scoring, blueprint quotas and selection, and option shuffling.

Database suites (`tests/*.db.test.ts`) use synthetic fixtures and run against a **disposable** database given by `TEST_DATABASE_URL`. Its name must contain `test`, and it is reset with `prisma migrate reset` at the start of each run. Without it, those suites are skipped. They cover ZIP import and retry, repeated image names across exams, missing answer images, OCR warnings, unknown answers, legacy CSV import, bank corrections, answer access during active attempts, domain shortages, resume, forward-only locking and timer expiry.

```bash
cd backend
npm test                     # unit tests (+ DB suites when TEST_DATABASE_URL is set)
TEST_DATABASE_URL=postgresql://ccna_user:change_me_in_dev@localhost:5432/ccna_exam_simulator_test?schema=public npm test
npm run build
npm run prisma:validate
```

Frontend:

```bash
cd frontend
npm test
npm run build
```

### Applying the migration

`20261130000000_ccna_mock_exam` is additive: it adds the CCNA domain, source metadata, question types and mock-exam state, makes `Question.topicId` optional, and backfills a domain for existing questions from their course day. `20261222000000_interactive_labs` is additive too: it adds the lab tables and the columns for partial credit. Docker applies both automatically (`prisma migrate deploy`). Without Docker:

```bash
cd backend
npm run prisma:migrate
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
