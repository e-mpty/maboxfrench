# EE and CE exam assistance

## Enable on the API server

Install the locked backend dependencies with `npm ci`. Put `GEMINI_API_KEY` in the private backend environment, locally in the root `.env` or on the VPS in the shared environment file. Use a [Google AI Studio API key](https://aistudio.google.com/apikey) with access to the selected model. Never store it in the frontend, a screenshot, logs, chat or Git. Restart the API after changes. Removing the key disables new provider requests without disabling manual work.

The official @google/genai SDK uses [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output) with server-side validation. Both models default to [Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite). Configure `GEMINI_GENERATION_MODEL` and `GEMINI_EVALUATION_MODEL` independently. Use text models supporting strict JSON schemas. For custom models set both `GEMINI_INPUT_USD_PER_MILLION` and `GEMINI_OUTPUT_USD_PER_MILLION` to at least the highest applicable rates across the models. Verify rates when pricing changes.

## Administrator workflow

1. Go to Question papers → Create question paper. Select B1, B2, TCF Canada or TEF Canada, enter test 1 or 2 and choose EE or CE. EE uses two descriptive messages and an argumentative text for B1/B2, three tasks for TCF or sections A and B for TEF. CE uses 40 TEF-style questions with selectable A1–C2 difficulty. Each paper defaults to 60 minutes.
2. Optionally add non-identifying directions and click Generate with AI. EE uses one request and CE uses four. The preview fills the editor. Click Save to create a draft. Review every instruction, exercise, marking note, option and answer before using the existing publish action. The generator does not assign or publish papers. CE uses A–D option IDs and the current automatic marking system. There is no further provider request to score CE.
3. Go to Exam attempts → Review writing. Review the student's work first. For submitted, ungraded EE, request a suggested correction. Adjust the score and feedback, check the review box and approve, or discard. A suggestion exists only in that page until approval. Closing or refreshing discards unsaved suggestions. The server checks the attempt version, subject, status and mark limits again. If stale, refresh and review the current answers.
4. Approval saves a manual grade through the existing route. The ordinary result visibility, confirmation and publication rules still apply. A confirmed subject can be visible before the full result is published. Review feedback for accuracy and privacy before approval. Provider failures do not submit marks or modify answers.

## Data and limits

Provider requests contain the program, assessment parameters, optional topic or writing tasks, reference criteria and submitted writing. No account record, student ID, email field, access code or other subjects are needed. Free text can itself contain identifying details. Use manual grading when transfer is inappropriate. Google may use free-tier content to improve products. Check the [service terms](https://ai.google.dev/gemini-api/terms) and use an appropriate paid project for confidential submissions. The API supplies no tools and treats submitted text as untrusted. Model suggestions can still be wrong or manipulated. Human review is required.

`GEMINI_MONTHLY_REQUESTS` defaults to 100 and `GEMINI_MONTHLY_USD` defaults to 5 for the whole deployment. The `exam_api_usage` collection uses Gemini-prefixed keys and records per-UTC-month counts, tokens, estimated cost and provider/response failures. The server reserves an estimated upper cost before sending, using serialized bytes plus framing allowance and the output token ceiling. It reconciles with reported token counts and configured rates. If usage is unknown, the reservation stays charged. The budget is an application estimate using [standard paid text rates](https://ai.google.dev/gemini-api/docs/pricing) of $0.30 input and $2.50 output per million tokens, including reported thinking tokens. Free-tier requests also count toward this estimate. Reconcile it with actual provider billing. Calls time out after 100 seconds with no automatic SDK retries. A long paper may require a smaller set. Check the draft list before retrying a disconnected request.

The usage panel reads `GET /api/v1/admin/exam-assistance/usage`. Draft generation uses `POST /api/v1/admin/exam-assistance/papers`. An EE suggestion uses `POST /api/v1/admin/exam-attempts/:attemptId/writing-review`. Approval posts the edited grade to the existing grade endpoint with the returned `reviewVersion`. The normal audit log records generation, suggestion and approval. No separate review queue or student-facing assistance endpoint is created.

## Optional NCLC estimates

No default score conversion is supplied. Only configure `NCLC_CALIBRATION_JSON` with institution-validated benchmark data for the **specific session, program, skill and scoring scale**. Each session fixes the paper, test and rubric. The JSON array uses the following fields.

| Field | Meaning |
| --- | --- |
| session | Exam session MongoDB ID |
| program | Matching program name |
| subject | EE or CE |
| maximumScore | Exact skill maximum |
| source | Nonempty reference to the validated calibration evidence |
| bands | Ascending, non-overlapping array of objects with inclusive numeric min and max and integer level from 1 to 12 |

Missing, ambiguous or malformed rules and uncovered scores yield no estimate. Published student result details display eligible estimates separately from marks as practice estimates without official certification. The calculation does not change stored marks, progression or historical documents. The institution must establish the validity of the mapping. A source label alone is insufficient evidence.

## Verification

Run `npm test`. For the SDK and database integration case, set `TEST_MONGO_URI` to a local test server that permits temporary database creation and cleanup. The test uses synthetic data and a mocked SDK transport. No real key is required. In `frontend`, run the TypeScript check and production build. Before using real submissions, run a small EE and CE trial and a synthetic writing review in a test environment, verify the French and English admin flows, and compare the suggested score with a human assessment.
