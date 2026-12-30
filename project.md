Here is the revised, self-contained Markdown document. It covers the official API only, removes all AI-related content, and includes administrator-managed access-code generation and distribution.



# Production Institute Management API â€“ Master Specification

**Document type:** Official API implementation specification\
**Project:** French Language Institute Management System\
**Backend:** Node.js, Express.js, MongoDB, Mongoose\
**API version:** `/api/v1`\
**Document purpose:** Complete implementation requirements and API contract for the backend.

---

# 1. Project Overview

Develop a production-ready REST API for a French language institute management platform.

The system will manage:

- Administrator accounts and permissions.
- Student accounts and personal information.
- Teacher accounts and read-only access.
- Admission requests.
- Academic levels and programs.
- Batches and student enrollments.
- Student academic progression.
- Tests and examination templates.
- Question papers and examination sessions.
- Online examination rooms.
- Individual student examination access codes.
- Student answers and submissions.
- Automatic and manual grading.
- Examination results.
- Syllabus and learning resources.
- Financial records and financial reports.
- Student and teacher dashboard data.

The API must provide all the data and operations required by a separate frontend application.

**Important scope restriction:** This project concerns the backend API only. Do not build the frontend application as part of this implementation.

The API must be self-contained. All necessary data structures, validation rules, workflows, relationships, and business rules are specified in this document. Do not depend on external PDFs or unspecified documents to understand or implement the requirements.

---

# 2. Technology Stack

Use the following technologies:

| Technology             | Purpose                          |
| ---------------------- | -------------------------------- |
| Node.js                | Backend runtime                  |
| Express.js             | REST API framework               |
| MongoDB                | Database                         |
| Mongoose               | Database modeling and validation |
| JWT or secure sessions | Authentication                   |
| Argon2id               | Password hashing                 |
| Zod or Joi             | Request validation               |
| Helmet                 | HTTP security headers            |
| Express Rate Limit     | Request rate limiting            |
| Multer                 | File upload handling             |
| Private server storage | Uploaded file storage             |
| Swagger / OpenAPI 3.1  | API documentation                |
| Vitest or Jest         | Automated testing                |
| Supertest              | API integration testing          |

Use compatible, stable dependency versions and maintain a package lockfile.

The application must have a modular architecture. Do not place the entire application inside a single server file.

Recommended structure:

```
src/
â”œâ”€â”€ config/
â”œâ”€â”€ models/
â”œâ”€â”€ routes/
â”œâ”€â”€ controllers/
â”œâ”€â”€ services/
â”œâ”€â”€ middleware/
â”œâ”€â”€ validators/
â”œâ”€â”€ utils/
â”œâ”€â”€ constants/
â”œâ”€â”€ jobs/
â”œâ”€â”€ storage/
â”œâ”€â”€ docs/
â”œâ”€â”€ tests/
â””â”€â”€ app.js

server.js
```

Each module must have a clearly defined responsibility.

---

# 3. User Roles and Permissions

The system has three roles:

1. `admin`
2. `student`
3. `teacher`

The role must be stored in the central `users` collection.

## 3.1 Administrator

The administrator has full management permissions.

The administrator can:

- Create, view, edit, deactivate, and archive student accounts.
- Create, view, edit, deactivate, and archive teacher accounts.
- Assign initial login credentials to students and teachers.
- Reset passwords and manage account access.
- Create and manage batches.
- Assign students to batches.
- Manage enrollments and academic progression.
- Review admission requests.
- Create and manage test templates.
- Create and manage question papers.
- Schedule examinations.
- Configure examination durations.
- Manage individual examination access codes and their statuses.
- Generate and distribute access codes from the examination-session dashboard.
- Review student examination attempts.
- View student answers and submissions.
- Manually grade writing and speaking examinations.
- Confirm and publish examination results.
- Manage syllabus and learning resources.
- Upload and manage documents and practical files.
- Record and manage financial records.
- View financial records and reports.
- View audit logs.

Only administrators can modify institutional records.

## 3.2 Student

Students have strictly read-only access to their personal and academic records.

Students can:

- Log in to their dashboard.
- View their personal information.
- View their current academic level.
- View their current batch and enrollment.
- View their academic progression.
- View their test schedule and examination information.
- Download eligible question papers.
- Access their online examinations.
- Enter the access code provided by an administrator.
- Submit examination answers.
- View released examination scores and results.
- View their syllabus and learning resources.
- Download authorized documents.
- View their financial history and cumulative spending.

Students cannot:

- Register themselves.
- Create accounts.
- Edit their personal information.
- Change their academic level.
- Change their batch.
- Modify enrollment records.
- Modify financial records.
- Create, edit, or delete examination records.
- Modify published results.
- Access another student's records.
- Access correct answers or answer keys.

All student permissions must be enforced by the backend.

The student dashboard must not provide modification endpoints for personal, academic, enrollment, or financial records.

## 3.3 Teacher

Teachers have limited, read-only access.

Teachers can:

- Log in to their dashboard.
- View the student list.
- View student academic progression.
- View student academic levels and batches.
- View the syllabus.
- View authorized learning resources.
- Download authorized practical files and documents.

Teachers cannot:

- Create students.
- Edit student information.
- Delete student records.
- Modify batches.
- Assign students.
- Create or modify examinations.
- Grade examinations.
- Confirm results.
- Modify scores.
- Manage financial records.
- Modify syllabus or resources.
- Modify any institutional record.

The teacher role is strictly read-only.

## 3.4 Permission Enforcement

Every protected endpoint must check:

1. Whether the user is authenticated.
2. Whether the account is active.
3. Whether the user has the required role.
4. Whether the user is authorized to access the requested resource.
5. Whether the requested operation is permitted.

Hiding a button in the frontend is not sufficient security.

---

# 4. Authentication and Account Management

## 4.1 Account Creation

Students cannot create their own accounts.

Only an administrator can create a student account.

The public website will contain an admission request form. Submitting this form creates an admission request, not a student account.

The administrator reviews the request and decides whether to accept or reject it.

When accepting an application, the administrator can create the student account and assign the student to an academic level and batch.

## 4.2 Initial Credentials

The administrator determines the student's initial login credentials.

The administrator can:

- Set the initial password.
- Set or assign the login email.
- Reset the password.
- Deactivate the account.
- Reactivate the account.
- Manage account access.

Passwords must never be stored in plaintext.

Use Argon2id or another appropriately configured password-hashing algorithm.

The administrator must not be able to retrieve or view a student's stored password. The administrator can only reset it.

A temporary password followed by a mandatory password change at first login is recommended. Confirm this behavior before making it mandatory.

## 4.3 Authentication Requirements

Implement:

- Secure login.
- Logout.
- Access-token validation.
- Refresh-token rotation if JWT authentication is used.
- Password hashing.
- Password reset.
- Account activation and deactivation.
- Rate limiting on authentication endpoints.
- Brute-force protection.
- Secure token storage and invalidation.

Do not expose password hashes or authentication secrets in API responses.

---

# 5. Database Collections

Use the following principal MongoDB collections:

```
users
admission_requests
batches
enrollments
financial_records
syllabus
resources
test_templates
question_papers
exam_sessions
exam_attempts
exam_access_codes
exam_results
audit_logs
```

Authentication-related collections may also be created when required by the chosen authentication architecture.

Use MongoDB ObjectId references where documents are related.

All relevant collections must include timestamps:

```
{
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

Use UTC timestamps in the database. Store the relevant timezone separately for examination scheduling and display.

Do not permanently delete historical academic records merely because a student, batch, or related entity is archived.

---

# 6. Users Collection

Collection: `users`

This collection stores administrator, student, and teacher accounts.

## 6.1 Example Student Document

```
{
  "_id": "695000000000000000000001",
  "firstName": "John",
  "lastName": "Smith",
  "email": "john@example.com",
  "phone": "+911234567890",
  "passwordHash": "HASHED_PASSWORD",
  "role": "student",
  "status": "active",
  "registrationDate": "2026-12-28T10:00:00.000Z",
  "currentLevel": "A2",
  "currentBatch": "695000000000000000000101",
  "currentEnrollment": "695000000000000000000201",
  "academicHistory": [
    {
      "level": "A1",
      "batch": "695000000000000000000100",
      "enrollment": "695000000000000000000200",
      "startDate": "2026-08-01T00:00:00.000Z",
      "endDate": "2026-09-30T23:59:59.000Z",
      "status": "completed"
    },
    {
      "level": "A2",
      "batch": "695000000000000000000101",
      "enrollment": "695000000000000000000201",
      "startDate": "2026-10-01T00:00:00.000Z",
      "endDate": "2026-11-30T23:59:59.000Z",
      "status": "in_progress"
    }
  ],
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

## 6.2 Field Definitions

| Field               | Type     | Description                          |
| ------------------- | -------- | ------------------------------------ |
| `_id`               | ObjectId | Unique account identifier            |
| `firstName`         | String   | Student's first name                 |
| `lastName`          | String   | Student's last name                  |
| `email`             | String   | Unique login email                   |
| `phone`             | String   | Contact number                       |
| `passwordHash`      | String   | Secure password hash                 |
| `role`              | String   | `admin`, `student`, or `teacher`     |
| `status`            | String   | `active`, `inactive`, or `suspended` |
| `registrationDate`  | Date     | Account registration date            |
| `currentLevel`      | String   | Current academic program             |
| `currentBatch`      | ObjectId | Reference to current batch           |
| `currentEnrollment` | ObjectId | Reference to current enrollment      |
| `academicHistory`   | Array    | Historical academic progression      |

For administrator and teacher accounts, student-specific fields may be absent.

## 6.3 Academic Levels

Use these supported programs:

```
A1
A2
B1
B2
TCF_CANADA
TEF_CANADA
```

A student can initially enter at any of these levels.

Do not assume that every student must start at A1.

Academic progression must preserve historical records.

When a student moves to another level, update the current level and enrollment while retaining the previous enrollment and progression history.

---

# 7. Admission Requests

Collection: `admission_requests`

The public website submits admission requests through a public endpoint.

Submitting an admission request does not create a user account.

## 7.1 Example Document

```
{
  "_id": "695000000000000000000301",
  "firstName": "John",
  "lastName": "Smith",
  "email": "john@example.com",
  "phone": "+911234567890",
  "requestedProgram": "B1",
  "message": "I would like to join the B1 course.",
  "status": "pending",
  "reviewedBy": null,
  "reviewedAt": null,
  "adminNotes": null,
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

## 7.2 Statuses

```
pending
accepted
rejected
```

## 7.3 Workflow

1. A visitor submits the public admission form.
2. The API validates the submitted information.
3. The API creates an admission request.
4. The administrator sees the request in the admin dashboard.
5. The administrator reviews the request.
6. The administrator accepts or rejects it.
7. If accepted, the administrator creates the student's account.
8. The administrator assigns the student's initial program and batch.

Do not automatically create student accounts when admission requests are submitted.

---

# 8. Batches Collection

Collection: `batches`

Each batch represents a group of students enrolled in a particular program during a defined period.

Each batch normally runs for two months.

## 8.1 Example Document

```
{
  "_id": "695000000000000000000401",
  "name": "B1 January 2027",
  "level": "B1",
  "startDate": "2027-01-01T00:00:00.000Z",
  "endDate": "2027-02-28T23:59:59.000Z",
  "schedule": [
    {
      "day": "Monday",
      "startTime": "17:00",
      "endTime": "18:00"
    },
    {
      "day": "Wednesday",
      "startTime": "17:00",
      "endTime": "18:00"
    }
  ],
  "timezone": "Asia/Kolkata",
  "capacity": 4,
  "status": "active",
  "syllabus": "695000000000000000000601",
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

## 8.2 Field Definitions

| Field       | Type     | Description                          |
| ----------- | -------- | ------------------------------------ |
| `name`      | String   | Batch name                           |
| `level`     | String   | Academic program                     |
| `startDate` | Date     | Batch start date                     |
| `endDate`   | Date     | Batch end date                       |
| `schedule`  | Array    | Weekly class schedule                |
| `timezone`  | String   | Batch timezone                       |
| `capacity`  | Number   | Maximum number of students           |
| `status`    | String   | `active`, `completed`, or `archived` |
| `syllabus`  | ObjectId | Associated syllabus                  |

The administrator can create, edit, deactivate, complete, and archive batches.

The API must validate batch capacity before assigning a student.

Do not silently remove enrollment history when a batch is archived.

---

# 9. Enrollments Collection

Collection: `enrollments`

An enrollment connects a student to a particular academic program and batch.

A student can have multiple enrollments over time.

## 9.1 Example Document

```
{
  "_id": "695000000000000000000501",
  "student": "695000000000000000000001",
  "batch": "695000000000000000000401",
  "level": "B1",
  "courseType": "group",
  "coursePrice": 6000,
  "currency": "INR",
  "startDate": "2027-01-01T00:00:00.000Z",
  "endDate": "2027-02-28T23:59:59.000Z",
  "status": "active",
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

## 9.2 Field Definitions

| Field         | Type     | Description         |
| ------------- | -------- | ------------------- |
| `student`     | ObjectId | Student reference   |
| `batch`       | ObjectId | Batch reference     |
| `level`       | String   | Enrolled program    |
| `courseType`  | String   | Group or private    |
| `coursePrice` | Number   | Agreed course price |
| `currency`    | String   | Currency code       |
| `startDate`   | Date     | Enrollment start    |
| `endDate`     | Date     | Enrollment end      |
| `status`      | String   | Enrollment status   |

Possible statuses:

```
pending
active
completed
cancelled
```

The administrator creates and manages enrollments.

When a student progresses to another level, create a new enrollment. Do not overwrite the previous enrollment.

---

# 10. Financial Records Collection

Collection: `financial_records`

This is an administrator-managed record-keeping and reporting feature only. The API must not process, collect, transfer, verify, refund, or checkout money, and must not provide payment gateways, payment transactions, invoices, or receipts.

Each record stores `amount`, `currency`, `date`, `description`, `type` (`revenue` or `expense`), `category`, optional associated `student`, `createdBy`, and timestamps. Revenue is counted exactly once. A student spending summary is the sum of revenue records associated with that student; it is a view of those revenue records, not a second financial entry. Expenses are not counted as revenue.

Administrators can create, modify, remove, and report financial records. Record deletion must leave an audit log containing the prior record details. Administrator reports support date ranges and separate totals by currency and record type. Students can only read their own previously specified financial history and cumulative spending. Teachers have no financial access.

---

# 11. Syllabus Collection

Collection: `syllabus`

The syllabus describes the academic content for a particular program or batch.

## 11.1 Example Document

```
{
  "_id": "695000000000000000000601",
  "name": "B1 French Syllabus",
  "level": "B1",
  "description": "Complete B1 course syllabus.",
  "chapters": [
    {
      "chapterNumber": 1,
      "title": "Daily Life",
      "topics": [
        {
          "title": "Daily routines",
          "description": "Vocabulary and grammar related to daily activities."
        },
        {
          "title": "Past experiences",
          "description": "Describing past experiences."
        }
      ]
    }
  ],
  "status": "active",
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

The administrator can create, edit, publish, deactivate, and archive syllabus records.

Students and teachers can view authorized syllabus information.

---

# 12. Resources Collection

Collection: `resources`

Resources include:

- Books.
- Reading documents.
- Grammar documents.
- Lecture materials.
- Practical files.
- Exercise documents.
- Other educational files.

## 12.1 Example Document

```
{
  "_id": "695000000000000000000801",
  "title": "B1 Grammar Exercises",
  "description": "Grammar practice document for B1 students.",
  "level": "B1",
  "category": "grammar",
  "file": {
    "originalName": "b1-grammar.pdf",
    "storageKey": "resources/b1/b1-grammar.pdf",
    "mimeType": "application/pdf",
    "size": 250000
  },
  "visibility": "students_and_teachers",
  "status": "published",
  "uploadedBy": "695000000000000000000901",
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

## 12.2 File Storage

Do not store file binaries directly in MongoDB.

Store files on the server in the private directory configured by `FILE_STORAGE_DIR`; use Multer disk storage and do not expose this directory as static content. Production must use a persistent volume.

MongoDB stores metadata and the storage key.

The backend must verify permissions before issuing a download URL or streaming a file.

Do not expose permanent public storage URLs for private resources.

---

# 13. Examination System Overview

The examination system is a central part of the application.

It must distinguish between the following entities:

1. Test template.
2. Question paper.
3. Examination session.
4. Student examination attempt.
5. Examination result.

These entities must not be treated as interchangeable.

## 13.1 Academic Test Structure

Every academic level or examination program has two tests:

```
Test 1
Test 2
```

Each test is marked out of 100.

The student must complete both tests to obtain the combined level result.

## 13.2 Test Structure by Level

| Program    | Test 1        | Test 2        | Total |
| ---------- | ------------- | ------------- | ----- |
| A1         | Grammar /100  | Grammar /100  | /200  |
| A2         | Grammar /100  | Grammar /100  | /200  |
| B1         | Four subjects | Four subjects | /200  |
| B2         | Four subjects | Four subjects | /200  |
| TCF Canada | Four subjects | Four subjects | /200  |
| TEF Canada | Four subjects | Four subjects | /200  |

For A1 and A2, each test contains exactly one subject:

```
GRAMMAIRE
```

For B1, B2, TCF Canada, and TEF Canada, each test contains four subjects:

```
EE â€“ Expression Ã©crite
EO â€“ Expression orale
CE â€“ ComprÃ©hension Ã©crite
CO â€“ ComprÃ©hension orale
```

Each of these four subjects is marked out of 25.

Therefore:

```
EE: /25
EO: /25
CE: /25
CO: /25

Total: /100
```

There is no minimum score required for an individual subject.

Do not implement a 15/25 subject minimum.

## 13.3 Passing Criteria

The passing threshold is 70/100 for each test.

The final level result is calculated using both tests.

```
Test 1: /100
Test 2: /100

Combined score: /200
```

A student passes the level when:

```
Test 1 + Test 2 >= 140
```

A student fails the level when:

```
Test 1 + Test 2 < 140
```

Example:

```
{
  "test1": 75,
  "test2": 70,
  "combinedScore": 145,
  "maximumScore": 200,
  "status": "passed"
}
```

Another example:

```
{
  "test1": 65,
  "test2": 70,
  "combinedScore": 135,
  "maximumScore": 200,
  "status": "failed"
}
```

Do not introduce additional passing conditions.

The final result must not be published until all required scores are available and the administrator confirms the result.

---

# 14. Test Templates Collection

Collection: `test_templates`

A test template defines the structure and scoring configuration for a program.

It is not an individual student's examination.

## 14.1 Example Document

```
{
  "_id": "695000000000000000001001",
  "program": "B1",
  "version": 1,
  "tests": [
    {
      "testNumber": 1,
      "maximumScore": 100,
      "subjects": [
        {
          "code": "EE",
          "name": "Expression Ã©crite",
          "maximumScore": 25,
          "gradingType": "manual"
        },
        {
          "code": "EO",
          "name": "Expression orale",
          "maximumScore": 25,
          "gradingType": "manual"
        },
        {
          "code": "CE",
          "name": "ComprÃ©hension Ã©crite",
          "maximumScore": 25,
          "gradingType": "automatic"
        },
        {
          "code": "CO",
          "name": "ComprÃ©hension orale",
          "maximumScore": 25,
          "gradingType": "automatic"
        }
      ]
    },
    {
      "testNumber": 2,
      "maximumScore": 100,
      "subjects": [
        {
          "code": "EE",
          "name": "Expression Ã©crite",
          "maximumScore": 25,
          "gradingType": "manual"
        },
        {
          "code": "EO",
          "name": "Expression orale",
          "maximumScore": 25,
          "gradingType": "manual"
        },
        {
          "code": "CE",
          "name": "ComprÃ©hension Ã©crite",
          "maximumScore": 25,
          "gradingType": "automatic"
        },
        {
          "code": "CO",
          "name": "ComprÃ©hension orale",
          "maximumScore": 25,
          "gradingType": "automatic"
        }
      ]
    }
  ],
  "passingScorePerTest": 70,
  "combinedPassingScore": 140,
  "status": "active",
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

The template for A1 and A2 must contain only one subject per test:

```
{
  "code": "GRAMMAIRE",
  "name": "Grammaire",
  "maximumScore": 100,
  "gradingType": "automatic_or_manual"
}
```

The actual grading method for A1/A2 must be configured according to the paper's question types.

## 14.2 Template Versioning

Templates must be versioned.

When a template changes, create a new version rather than changing the structure of an examination that has already been assigned or completed.

Every examination attempt must retain a snapshot or immutable reference to the exact template version used.

Historical results must not change because a newer template was created.

---

# 15. Question Papers Collection

Collection: `question_papers`

Question papers contain the actual examination content.

The administrator creates and configures papers.

The number of exercises and questions must be dynamic. Do not hardcode a fixed number of exercises or questions.

A question paper may contain:

- Program or level.
- Test number.
- Subject.
- Title.
- Instructions.
- Examination date.
- Duration.
- Exercises.
- Questions.
- Options.
- Correct answers.
- Points.
- Audio files.
- Reading passages.
- Writing prompts.

## 15.1 General Paper Structure

```
{
  "_id": "695000000000000000001101",
  "program": "B1",
  "testNumber": 1,
  "subject": "CE",
  "title": "B1 ComprÃ©hension Ã©crite â€“ Test 1",
  "instructions": "Read each passage and answer the questions.",
  "durationMinutes": 60,
  "exercises": [
    {
      "exerciseNumber": 1,
      "name": "Exercise 1",
      "title": "Reading comprehension",
      "contentHeading": "A short article",
      "content": "Reading passage goes here.",
      "instructions": "Read the passage carefully.",
      "durationMinutes": 15,
      "questions": [
        {
          "questionNumber": 1,
          "prompt": "What is the main idea of the passage?",
          "type": "single_choice",
          "options": [
            {
              "optionId": "A",
              "text": "Option A"
            },
            {
              "optionId": "B",
              "text": "Option B"
            },
            {
              "optionId": "C",
              "text": "Option C"
            },
            {
              "optionId": "D",
              "text": "Option D"
            }
          ],
          "correctAnswer": "B",
          "points": 1
        }
      ]
    }
  ],
  "status": "draft",
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

The example demonstrates the structure. The actual number of exercises and questions must remain configurable.

## 15.2 Administrator Paper Form

The question paper management form must allow the administrator to configure:

- Program.
- Test number.
- Subject.
- Paper title.
- General instructions.
- Examination date.
- Examination session.
- Total duration.
- Exercise count.
- Exercise names.
- Exercise titles.
- Content headings.
- Reading passages or other exercise content.
- Exercise instructions.
- Exercise durations where applicable.
- Question count.
- Question prompts.
- Question types.
- Answer options.
- Correct answers.
- Points.
- Audio files.
- Writing prompts.
- Speaking instructions.

The administrator must be able to add, edit, remove, and reorder exercises and questions before the examination begins.

Do not hardcode exercise names or question counts.

Once an examination attempt has started, changes to its paper must not alter the student's active examination. Use an immutable snapshot.

Correct answers must never be included in student-facing API responses.

---

# 16. Examination Delivery Models

There are two examination delivery models.

## 16.1 A1 and A2: Downloadable Question Papers

A1 and A2 examinations use downloadable question papers.

Workflow:

1. Administrator creates a question paper.
2. Administrator selects A1 or A2.
3. Administrator selects Test 1 or Test 2.
4. Administrator selects `GRAMMAIRE`.
5. Administrator sets the examination date.
6. The paper may be uploaded before the examination date.
7. The student sees the paper only when it becomes available.
8. The student downloads the paper.
9. After the examination date, the paper is no longer accessible from the student dashboard.
10. The administrator retains access to the paper.

### Availability Rules

Before the scheduled date:

- The paper is not visible to the student.
- The download endpoint must deny access.

On the scheduled date:

- The paper becomes available according to its configured availability date.

After the examination:

- The paper disappears from the student dashboard.
- Student API endpoints must no longer return the paper.
- Direct file access must also be blocked.
- The administrator retains the paper and can reuse it or create another one.

The backend must enforce these rules. Hiding a download button in the frontend is not sufficient.

The exact examination duration and any additional retention period have not been specified. Do not invent them.

---

# 17. B1, B2, TCF Canada, and TEF Canada: Online Examination Room

These programs use an online examination room.

The administrator prepares the examination paper and configures the examination session.

Each assigned student receives a unique access code generated by an administrator.

## 17.1 Examination Session

An examination session defines:

- Program.
- Test number.
- Subject or subjects.
- Question paper.
- Scheduled date.
- Access start time.
- Access end time.
- Timezone.
- Examination durations.
- Assigned students.
- Session status.

Example:

```
{
  "_id": "695000000000000000001201",
  "program": "B1",
  "testNumber": 1,
  "paper": "695000000000000000001101",
  "scheduledDate": "2027-01-15T00:00:00.000Z",
  "accessStart": "2027-01-15T11:30:00.000Z",
  "accessEnd": "2027-01-15T13:30:00.000Z",
  "timezone": "Asia/Kolkata",
  "assignedStudents": [
    "695000000000000000000001"
  ],
  "status": "scheduled",
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T10:00:00.000Z"
}
```

The administrator can create, edit, schedule, cancel, and manage examination sessions.

Once a session has started, its active configuration must be protected from unintended changes.

## 17.2 Individual Access Codes

Every assigned student receives a unique access code for their examination session.

Codes must be generated automatically on the scheduled examination date.

The system must not use one shared code for an entire batch.

Example:

```
{
  "_id": "695000000000000000001301",
  "student": "695000000000000000000001",
  "examSession": "695000000000000000001201",
  "codeHash": "SECURE_HASHED_CODE",
  "status": "active",
  "generatedAt": "2027-01-15T11:30:00.000Z",
  "usedAt": null,
  "createdAt": "2027-01-15T11:30:00.000Z",
  "updatedAt": "2027-01-15T11:30:00.000Z"
}
```

### Access-Code Workflow

1. The administrator schedules the examination.
2. The administrator assigns students to the examination session.
3. Before the access window closes, an administrator generates codes from the exam-session dashboard.
4. The dashboard displays each generated code beside its assigned student's name.
5. The administrator distributes each code to the matching student.
6. The student enters the supplied code to access the examination room.
7. The backend verifies the code hash, student identity, session assignment, and access window.
8. A code cannot be used by another student.

Students must not be able to generate or retrieve access codes through their dashboard or API. The administrator dashboard is the only code-generation and plaintext-retrieval interface.

Store a one-way hash for validation and an authenticated encrypted copy for administrator distribution. Restrict encrypted-code retrieval to the administrator-only generation endpoint.

## 17.3 Access Window and Reconnection

Example:

```
Scheduled access window: 5:00 PM â€“ 7:00 PM
```

A student may enter during this window.

If a student enters before the access window closes and gets disconnected, they may reconnect after the access window closes, provided their examination timer is still active.

For example:

- Student enters at 6:30 PM.
- The access window closes at 7:00 PM.
- The student's subject timer has not expired.
- The student disconnects at 7:05 PM.
- The student can reconnect because the attempt was already started and remains active.

However:

- A student who never entered before the access window closed cannot start a new attempt afterward.
- An expired examination attempt cannot be restarted using the same code.
- Reconnection must restore the existing attempt, not create a new one.
- Reconnection must not reset the timer.

## 17.4 Examination Timing

The administrator configures examination durations.

The configured duration applies consistently to all students assigned to the same examination.

The timer for an individual subject starts when the student opens that subject.

The backend must record:

```
startedAt
expiresAt
submittedAt
remainingTime
```

The server is the authority for time calculations.

Do not rely on the student's browser clock.

When an examination session starts, use a stable configuration snapshot so that changing the administrator's configuration later does not unexpectedly change an active examination.

## 17.5 Subject Navigation

There is no mandatory subject order. Students may choose any configured and currently available subject. Do not force a fixed sequence or require one subject to be completed before another is opened. Each subject has an independent server-authoritative timer that starts on its first open. A submitted, timed-out, or otherwise locked subject cannot be reopened or edited. Save answer changes incrementally so a connection loss does not discard work. Blank answers are valid.

The overall attempt deadline starts at the first successful entry and is calculated from the configured online duration plus explicitly configured breaks. Closing the access window prevents new entries, but students with an existing attempt may reconnect until that attempt expires. At a subject deadline, automatically submit that subject; at the overall deadline, submit every remaining started subject using saved answers, including blank answers. Leave never-started subjects incomplete for administrator review.

After the access window closes, students with an active attempt may resume it without seeing the access-code form. Once their attempt ends, students who participated see the test as completed; students who never started a subject see it as missed.

## 17.6 Early Submission and Expiration

Students can submit an examination before the timer expires.

When the timer expires:

- The student must no longer be able to modify answers.
- The API must lock the attempt.
- If the student has not clicked Submit, the backend must automatically submit started subjects.
- The saved answers must be retained.
- Blank answers must be accepted and scored as unanswered.
- The attempt must become available for grading or automatic evaluation.

The automatic finalization process must work even if the student closes the browser or loses their connection.

Use a reliable server-side job or scheduled processing mechanism, with the database remaining the source of truth.

---

# 18. Expression Ã‰crite (EE)

Subject code:

```
EE
```

Expression Ã©crite is a manually graded subject.

The student writes responses directly in the examination interface.

There are no multiple-choice answer options for EE.

## 18.1 Exercise Structure

An EE exercise can contain:

- Exercise number.
- Exercise name.
- Exercise title.
- Content heading.
- Prompt or subject.
- Instructions.
- Optional word-count guidance.
- Duration.
- Student response.

Example:

```
{
  "exerciseNumber": 1,
  "name": "Task 1",
  "title": "Describe a personal experience",
  "contentHeading": "Writing task",
  "content": "Describe an experience that changed your perspective.",
  "instructions": "Write a coherent response.",
  "durationMinutes": 20,
  "minimumWords": null,
  "maximumWords": null
}
```

The administrator must be able to configure the number of exercises, prompts, labels, titles, instructions, and durations.

## 18.2 B1 and B2

B1 and B2 writing papers use configurable exercises.

The usual internal structure may contain two exercises, but the administrator must be able to configure the paper.

Do not hardcode exercise labels.

## 18.3 TCF Canada Writing

TCF Canada uses three writing tasks.

Total duration:

```
60 minutes
```

The administrator must configure the three tasks and their content.

Do not invent task-specific timing or word limits where they have not been provided in the examination configuration.

## 18.4 TEF Canada Writing

TEF Canada uses two sections.

| Section   | Duration   | Requirement                                       |
| --------- | ---------- | ------------------------------------------------- |
| Section A | 25 minutes | Continue an article; minimum 80 words             |
| Section B | 35 minutes | Express and justify an opinion; minimum 200 words |

Total duration:

```
60 minutes
```

The administrator must be able to configure the section prompts and instructions.

## 18.5 Student Writing Workflow

1. Student opens the EE subject.
2. The server starts the timer.
3. Student reads the prompt.
4. Student writes the response.
5. Responses are automatically saved to the backend.
6. Student can edit while the timer remains active.
7. Student can submit early.
8. At expiration, editing is disabled and the attempt is automatically finalized if it has not already been submitted.

The backend must preserve submitted and incomplete writing responses.

## 18.6 Manual Grading

The administrator reviews the writing responses and assigns a score out of 25.

The teacher account cannot grade.

The student cannot see the manual score until the administrator confirms it.

The API must store the score, grading status, grader, grading date, and any administrator feedback.

---

# 19. ComprÃ©hension Ã‰crite (CE)

Subject code:

```
CE
```

CE consists of reading passages and multiple-choice questions.

It is automatically graded.

## 19.1 Exercise Structure

Each exercise can contain:

- Exercise number.
- Exercise name.
- Title.
- Content heading.
- Reading passage.
- Instructions.
- Questions.
- Answer options.
- Correct answers.
- Points.

Example:

```
{
  "exerciseNumber": 1,
  "name": "Exercise 1",
  "title": "Reading comprehension",
  "contentHeading": "A newspaper article",
  "content": "The reading passage appears here.",
  "instructions": "Read the text and answer the questions.",
  "questions": [
    {
      "questionNumber": 1,
      "prompt": "What is the author's main argument?",
      "type": "single_choice",
      "options": [
        {
          "optionId": "A",
          "text": "Option A"
        },
        {
          "optionId": "B",
          "text": "Option B"
        },
        {
          "optionId": "C",
          "text": "Option C"
        },
        {
          "optionId": "D",
          "text": "Option D"
        }
      ],
      "correctAnswer": "C",
      "points": 1
    }
  ]
}
```

The administrator can add any required number of exercises and questions.

## 19.2 Official Canada Examination Defaults

| Examination   | Default Questions | Duration   |
| ------------- | ----------------- | ---------- |
| TCF Canada CE | 39                | 60 minutes |
| TEF Canada CE | 40                | 60 minutes |

The administrator can configure the question count.

The default template should use the official question count.

When a custom question count is configured, preserve the subject duration unless the administrator explicitly changes it.

## 19.3 Student Workflow

1. Student opens CE.
2. The server starts the timer.
3. Student reads passages.
4. Student answers questions.
5. Answers are saved to the backend.
6. Student can modify answers while the subject timer is active.
7. Student submits early or the system finalizes the attempt at expiration.
8. The system automatically grades the objective questions.

The student must never receive the correct answer or answer key through the API.

## 19.4 Scoring

The CE subject is scored out of 25 internally.

The system must calculate the score from the student's answers.

The conversion from the raw number of correct answers to a score out of 25 must be configured consistently.

A proportional conversion is recommended:

```
(raw correct answers / total scored questions) Ã— 25
```

Round to two decimal places if this policy is approved.

Do not introduce a minimum passing score for CE.

## 19.5 Result Visibility

The automatically calculated CE score becomes visible to the student one day after the examination, using the examination's recorded completion time as the reference.

The API must enforce this release date.

---

# 20. Expression Orale (EO)

Subject code:

```
EO
```

EO is conducted live with the teacher through Google Meet.

The API stores and provides the Google Meet link. It does not create Google Meet meetings.

## 20.1 Exercise Structure

Each EO examination can contain:

- Exercise number.
- Exercise name.
- Exercise title.
- Instructions.
- Preparation duration, if applicable.
- Speaking duration.
- Scheduled date and time.
- Google Meet link.

Example:

```
{
  "exerciseNumber": 1,
  "name": "Task 1",
  "title": "Guided interview",
  "instructions": "Answer the examiner's questions.",
  "preparationMinutes": 0,
  "durationMinutes": 2
}
```

## 20.2 B1 and B2

The administrator can configure the number of exercises and their durations.

The total duration is calculated from the configured exercise durations, including preparation time where applicable.

## 20.3 TCF Canada Speaking

TCF Canada uses three speaking tasks.

Total duration:

```
12 minutes
```

| Task   | Duration                                                 |
| ------ | -------------------------------------------------------- |
| Task 1 | 2 minutes                                                |
| Task 2 | 5 minutes 30 seconds, including 2 minutes of preparation |
| Task 3 | 4 minutes 30 seconds                                     |

The administrator must be able to configure the task instructions and schedule.

## 20.4 TEF Canada Speaking

TEF Canada uses two sections.

Total duration:

```
15 minutes
```

| Section   | Duration   | Objective          |
| --------- | ---------- | ------------------ |
| Section A | 5 minutes  | Obtain information |
| Section B | 10 minutes | Argue to convince  |

## 20.5 Student Dashboard

The student must see:

- Examination title.
- Examination date.
- Examination time.
- Exercise names.
- Exercise instructions.
- Individual exercise durations.
- Total duration.
- Google Meet link.

The student can click the link to join the examination.

The administrator can modify the Google Meet link and schedule.

## 20.6 Grading

The administrator manually reviews the speaking examination and assigns a score out of 25.

The teacher account cannot enter or modify scores.

The score is visible to the student only after administrator confirmation.

---

# 21. ComprÃ©hension Orale (CO)

Subject code:

```
CO
```

CO consists of listening exercises with audio files and multiple-choice questions.

It is automatically graded.

## 21.1 Exercise Structure

Each exercise can contain:

- Exercise number.
- Exercise name.
- Title.
- Instructions.
- Audio file.
- Questions.
- Answer options.
- Correct answers.
- Points.
- Configured playback behavior.

Example:

```
{
  "exerciseNumber": 1,
  "name": "Exercise 1",
  "title": "Listening comprehension",
  "instructions": "Listen carefully and answer the questions.",
  "audio": {
    "storageKey": "exams/b1/co/exercise-1.mp3",
    "mimeType": "audio/mpeg"
  },
  "questions": [
    {
      "questionNumber": 1,
      "prompt": "Where is the conversation taking place?",
      "type": "single_choice",
      "options": [
        {
          "optionId": "A",
          "text": "At a restaurant"
        },
        {
          "optionId": "B",
          "text": "At a station"
        },
        {
          "optionId": "C",
          "text": "At a school"
        },
        {
          "optionId": "D",
          "text": "At a hotel"
        }
      ],
      "correctAnswer": "A",
      "points": 1
    }
  ]
}
```

The administrator can add or remove exercises and questions.

Do not hardcode a fixed number of questions.

## 21.2 Official Canada Examination Defaults

| Examination   | Default Questions | Duration   |
| ------------- | ----------------- | ---------- |
| TCF Canada CO | 39                | 35 minutes |
| TEF Canada CO | 40                | 40 minutes |

The default templates must follow these examination structures.

The administrator may configure a different number of questions.

However, the official default timing and question sequencing must not be silently changed.

If the administrator changes the question count, the system must preserve the configured subject duration and clearly identify that the paper uses a custom question count.

The exact pacing algorithm for custom question counts must be explicitly configured and tested. Do not invent a new official timing sequence.

## 21.3 Audio Playback and Answer Submission

The examination must respect the listening examination's configured playback behavior.

Audio must not be replayable when the paper specifies single playback.

Students cannot freely return to previously completed listening questions.

When a student answers a question or exercise, save the answer automatically after a short debounce and also save any pending changes before subject submission. Blank answers are allowed.

Once locked:

- The student cannot change the answer.
- The student cannot reopen the completed question.
- The student cannot replay audio that is configured for single playback.

The server must validate the examination state before accepting an answer.

## 21.4 Scoring

CO is automatically graded.

The subject score is out of 25 internally.

Use the approved scoring conversion policy consistently.

The student must not receive the correct answers or answer key.

## 21.5 Result Visibility

The automatically calculated CO score becomes visible to the student one day after the examination, using the recorded examination completion time.

---

# 22. Exam Attempts Collection

Collection: `exam_attempts`

An exam attempt represents one student's actual participation in an examination session.

It must be separate from the reusable question paper and examination session.

## 22.1 Example Document

```
{
  "_id": "695000000000000000001401",
  "student": "695000000000000000000001",
  "examSession": "695000000000000000001201",
  "paper": "695000000000000000001101",
  "templateVersion": 1,
  "testNumber": 1,
  "program": "B1",
  "subject": "CE",
  "status": "in_progress",
  "startedAt": "2027-01-15T11:45:00.000Z",
  "expiresAt": "2027-01-15T12:45:00.000Z",
  "submittedAt": null,
  "answers": [
    {
      "questionNumber": 1,
      "selectedAnswer": "B",
      "answeredAt": "2027-01-15T11:50:00.000Z",
      "locked": false
    }
  ],
  "grading": {
    "gradingType": "automatic",
    "rawScore": null,
    "maximumRawScore": null,
    "finalScore": null,
    "status": "pending"
  },
  "createdAt": "2027-01-15T11:45:00.000Z",
  "updatedAt": "2027-01-15T11:50:00.000Z"
}
```

## 22.2 Attempt Statuses

Use clearly defined statuses, including:

```
not_started
in_progress
submitted
expired
incomplete
pending_review
graded
```

The actual status transitions must be validated by the backend.

## 22.3 Required Behavior

- An attempt belongs to one student and one examination session.
- A student cannot access another student's attempt.
- An attempt must retain the question paper version used.
- Student answers must be saved incrementally.
- Administrators may review a student's saved answers for grading, but cannot edit those answers.
- An attempt must not be duplicated by repeated requests.
- Reconnection must restore the existing attempt.
- An expired attempt cannot be restarted.
- Incomplete attempts must remain available to the administrator.
- Automatic and manual grading must be recorded separately.

Do not delete unfinished attempts or answers.

---

# 23. Examination Results Collection

Collection: `exam_results`

The result record contains the student's subject scores and final test results.

## 23.1 Example B1 Result

```
{
  "_id": "695000000000000000001501",
  "student": "695000000000000000000001",
  "program": "B1",
  "testNumber": 1,
  "subjects": [
    {
      "code": "EE",
      "maximumScore": 25,
      "score": 18,
      "gradingType": "manual",
      "status": "confirmed",
      "confirmedBy": "695000000000000000000901",
      "confirmedAt": "2027-01-20T10:00:00.000Z"
    },
    {
      "code": "EO",
      "maximumScore": 25,
      "score": 20,
      "gradingType": "manual",
      "status": "confirmed",
      "confirmedBy": "695000000000000000000901",
      "confirmedAt": "2027-01-20T10:00:00.000Z"
    },
    {
      "code": "CE",
      "maximumScore": 25,
      "score": 22,
      "gradingType": "automatic",
      "status": "released"
    },
    {
      "code": "CO",
      "maximumScore": 25,
      "score": 19,
      "gradingType": "automatic",
      "status": "released"
    }
  ],
  "totalScore": 79,
  "maximumScore": 100,
  "status": "confirmed",
  "createdAt": "2027-01-20T10:00:00.000Z",
  "updatedAt": "2027-01-20T10:00:00.000Z"
}
```

## 23.2 Result Release Rules

For CE and CO:

- Calculate the score automatically.
- Keep the result unavailable to the student until one day after the examination.
- Release the score automatically when the release time arrives.

For EE and EO:

- Administrator reviews the submission.
- Administrator enters the score.
- Administrator confirms the score.
- Only then can the student see the score.

The teacher cannot confirm or change results.

## 23.3 Final Test Result

A test result is complete when all required subject scores are final.

For B1, B2, TCF Canada, and TEF Canada:

```
EE + EO + CE + CO = Test score /100
```

For A1 and A2:

```
GRAMMAIRE = Test score /100
```

The administrator confirms and publishes the final test result.

The student dashboard must distinguish between:

- Not started.
- In progress.
- Awaiting automatic release.
- Awaiting manual grading.
- Awaiting administrator confirmation.
- Published.

## 23.4 Final Level Result

When Test 1 and Test 2 have final results:

```
Combined score = Test 1 + Test 2
```

Passing:

```
Combined score >= 140/200
```

Failing:

```
Combined score < 140/200
```

Do not calculate a final pass/fail result while required scores are missing.

Do not automatically change the student's academic level merely because the result is published. The administrator manages academic progression.

---

# 24. Incomplete Examinations and Administrator Review

Incomplete examination attempts are important and must be preserved.

If a student:

- Leaves an examination without completing it.
- Disconnects and does not reconnect.
- Fails to submit before the timer expires.
- Leaves a subject unfinished.

The backend must preserve the saved work.

The administrator dashboard must display the incomplete attempt.

The administrator must be able to:

- Identify the student.
- Identify the examination session.
- Identify the subject.
- View the saved answers or written response.
- View the attempt status.
- View the examination timing information.
- Review the work.
- Assign the appropriate score or failing mark.
- Confirm the grading decision.

Do not discard the work.

Do not automatically award a passing score.

Do not automatically delete an incomplete attempt.

The administrator's final decision must be stored with an audit record.

---

# 25. Student Dashboard API Requirements

The student dashboard must obtain all necessary information from authenticated API endpoints.

The student dashboard is read-only for institutional records.

It must display:

## 25.1 Personal Information

- First name.
- Last name.
- Email.
- Phone number.
- Registration date.
- Account status.

## 25.2 Academic Information

- Current program.
- Current level.
- Current batch.
- Enrollment start date.
- Enrollment end date.
- Batch schedule.
- Course type.
- Course price.
- Currency.
- Academic progression history.

## 25.3 Financial Information

- Enrollment price.
- Financial history.
- Financial record dates.
- Financial record categories.
- Recorded amounts.
- Cumulative spending.

Students can only see their own financial information.

## 25.4 Examination Information

- Test 1.
- Test 2.
- Subject names.
- Examination dates.
- Examination status.
- Available examination papers.
- Online examination information.
- Instructions to obtain an access code from the administrator.
- Examination duration.
- Examination status.
- Published scores.
- Final results.

## 25.5 A1/A2 Paper Availability

The dashboard must display an A1/A2 downloadable paper only when it becomes available.

After the examination date, the paper must disappear from the student dashboard and its download endpoint must deny access.

## 25.6 Online Examination Information

For B1, B2, TCF Canada, and TEF Canada, display:

- Examination title.
- Program.
- Test number.
- Subject.
- Examination date.
- Access start and end times.
- Duration.
- Code-entry instructions and access-window details.
- Examination status.
- Entry or reconnection information.

The administrator provides each assigned student with their code. Students cannot retrieve codes from their dashboard.

## 25.7 Result Visibility

Display CE and CO results one day after the examination.

Display EE and EO results only after administrator confirmation.

Display the final test and combined level result only when all required scores are confirmed and published.

## 25.8 Learning Resources

Display authorized:

- Syllabus.
- Chapters.
- Topics.
- Books.
- Reading documents.
- Grammar materials.
- Practical files.
- Other published resources.

---

# 26. Teacher Dashboard API Requirements

The teacher dashboard is read-only.

It must display:

- Student list.
- Student names.
- Student academic levels.
- Student batches.
- Student progression.
- Authorized syllabus.
- Authorized learning resources.
- Practical files.

Teachers must not have access to administrative modification endpoints.

Do not expose password information, access-code hashes, answer keys, or other confidential system information.

Student examination responses and detailed grading information should not be exposed through teacher endpoints unless a separate explicit permission is approved.

---

# 27. Administrator Dashboard API Requirements

The administrator dashboard requires access to all authorized management functions.

It must provide:

## Student Management

- Create students.
- View students.
- Edit student information.
- Manage account status.
- Reset passwords.
- Assign initial academic levels.
- Assign batches.
- View academic history.

## Teacher Management

- Create teachers.
- View teachers.
- Edit teacher information.
- Manage account status.
- Reset passwords.

## Admission Management

- View admission requests.
- Accept applications.
- Reject applications.
- Add administrative notes.

## Batch and Enrollment Management

- Create batches.
- Edit batches.
- Archive batches.
- Assign students.
- Manage enrollments.
- View enrollment history.

## Examination Management

- Manage templates.
- Manage question papers.
- Manage exercises.
- Manage questions.
- Configure examination dates.
- Configure durations.
- Create examination sessions.
- Assign students.
- Generate and distribute individual access codes.
- View access-code status.
- Review examination attempts.
- View saved student responses.
- Manually grade EE and EO.
- Confirm results.
- Publish final results.

## Syllabus and Resources

- Create syllabus.
- Edit syllabus.
- Upload resources.
- Edit resource information.
- Publish resources.
- Archive resources.

## Finance

- Record financial records.
- Edit financial records.
- Void or remove records with an audit trail.
- View student spending.
- View institute revenue.

---

# 28. API Endpoint Structure

All endpoints must use the `/api/v1` prefix.

The following endpoint structure is the required API contract at the resource level. Implement appropriate request schemas, response schemas, authentication, authorization, and error handling for each operation.

## 28.1 Authentication

```
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
POST   /api/v1/auth/refresh
POST   /api/v1/auth/forgot-password
POST   /api/v1/auth/reset-password
POST   /api/v1/auth/change-password
GET    /api/v1/auth/me
```

## 28.2 Users

```
POST   /api/v1/users
GET    /api/v1/users
GET    /api/v1/users/:id
PATCH  /api/v1/users/:id
PATCH  /api/v1/users/:id/status
PATCH  /api/v1/users/:id/archive
POST   /api/v1/users/:id/reset-password
GET    /api/v1/users/:id/academic-history
```

Only administrators can create or modify user records.

## 28.3 Admission Requests

```
POST   /api/v1/admission-requests
GET    /api/v1/admission-requests
GET    /api/v1/admission-requests/:id
PATCH  /api/v1/admission-requests/:id/status
PATCH  /api/v1/admission-requests/:id/notes
```

The public submission endpoint must have rate limiting and input validation.

Administrative endpoints require administrator authentication.

## 28.4 Batches

```
POST   /api/v1/batches
GET    /api/v1/batches
GET    /api/v1/batches/:id
PATCH  /api/v1/batches/:id
PATCH  /api/v1/batches/:id/status
GET    /api/v1/batches/:id/students
```

## 28.5 Enrollments

```
POST   /api/v1/enrollments
GET    /api/v1/enrollments
GET    /api/v1/enrollments/:id
PATCH  /api/v1/enrollments/:id
PATCH  /api/v1/enrollments/:id/status
GET    /api/v1/students/:studentId/enrollments
```

## 28.6 Financial Records

```
POST   /api/v1/financial-records
GET    /api/v1/financial-records
GET    /api/v1/financial-records/:id
PATCH  /api/v1/financial-records/:id
DELETE /api/v1/financial-records/:id
GET    /api/v1/students/:studentId/financial-records
GET    /api/v1/finance/summary
```

Deleting a record must preserve its prior details in the audit log. Financial records are not payment transactions.

## 28.7 Syllabus

```
POST   /api/v1/syllabus
GET    /api/v1/syllabus
GET    /api/v1/syllabus/:id
PATCH  /api/v1/syllabus/:id
DELETE /api/v1/syllabus/:id
```

## 28.8 Resources

```
POST   /api/v1/resources
GET    /api/v1/resources
GET    /api/v1/resources/:id
PATCH  /api/v1/resources/:id
DELETE /api/v1/resources/:id
GET    /api/v1/resources/:id/download
```

File downloads must be authorized by the backend.

## 28.9 Test Templates

```
POST   /api/v1/test-templates
GET    /api/v1/test-templates
GET    /api/v1/test-templates/:id
PATCH  /api/v1/test-templates/:id
POST   /api/v1/test-templates/:id/new-version
```

## 28.10 Question Papers

```
POST   /api/v1/question-papers
GET    /api/v1/question-papers
GET    /api/v1/question-papers/:id
PATCH  /api/v1/question-papers/:id
DELETE /api/v1/question-papers/:id
POST   /api/v1/question-papers/:id/exercises
PATCH  /api/v1/question-papers/:id/exercises/:exerciseId
DELETE /api/v1/question-papers/:id/exercises/:exerciseId
```

Question and exercise operations must preserve the paper's configured structure.

Once a paper is assigned to an active examination, changes must not alter existing attempts.

## 28.11 Examination Sessions

```
POST   /api/v1/exam-sessions
GET    /api/v1/exam-sessions
GET    /api/v1/exam-sessions/:id
PATCH  /api/v1/exam-sessions/:id
POST   /api/v1/exam-sessions/:id/assign-students
POST   /api/v1/exam-sessions/:id/schedule
POST   /api/v1/exam-sessions/:id/cancel
GET    /api/v1/exam-sessions/:id/attempts
```

## 28.12 Examination Access Codes

```
POST   /api/v1/exam-sessions/:id/access-codes/generate
GET    /api/v1/admin/exam-sessions/:sessionId/access-code-status
```

Only administrators can generate access codes. The administrator endpoint returns codes for distribution to their assigned students; it is available after scheduling and before the access window closes.

Students enter the code provided by an administrator. The student dashboard and student API do not generate or return plaintext access codes.

## 28.13 Examination Attempts

```
POST   /api/v1/exam-sessions/:sessionId/enter
GET    /api/v1/exam-attempts/:attemptId
POST   /api/v1/exam-attempts/:attemptId/subjects/:subject/open
PATCH  /api/v1/exam-attempts/:attemptId/answers
POST   /api/v1/exam-attempts/:attemptId/subjects/:subject/submit
POST   /api/v1/exam-attempts/:attemptId/submit
POST   /api/v1/exam-attempts/:attemptId/reconnect
GET    /api/v1/admin/exam-attempts
GET    /api/v1/admin/exam-attempts/:attemptId
```

The backend must validate ownership, timing, session state, and attempt state.

Correct answers must not be returned by student endpoints.

## 28.14 Examination Grading

```
POST   /api/v1/admin/exam-attempts/:attemptId/grade
PATCH  /api/v1/admin/exam-results/:resultId
POST   /api/v1/admin/exam-results/:resultId/confirm
POST   /api/v1/admin/exam-results/:resultId/publish
GET    /api/v1/student/exam-results
GET    /api/v1/student/exam-results/:resultId
```

Only administrators can manually grade, confirm, or publish results.

## 28.15 Student Dashboard

```
GET    /api/v1/student/dashboard
GET    /api/v1/student/profile
GET    /api/v1/student/academic-history
GET    /api/v1/student/enrollments
GET    /api/v1/student/financial-records
GET    /api/v1/student/tests
GET    /api/v1/student/examinations
GET    /api/v1/student/level-result
GET    /api/v1/student/resources
GET    /api/v1/student/syllabus
```

## 28.16 Teacher Dashboard

```
GET    /api/v1/teacher/dashboard
GET    /api/v1/teacher/students
GET    /api/v1/teacher/students/:id/progression
GET    /api/v1/teacher/syllabus
GET    /api/v1/teacher/resources
```

All teacher endpoints are read-only.

## 28.17 Administrator Dashboard

```
GET    /api/v1/admin/dashboard
GET    /api/v1/admin/audit-logs
```

---

# 29. API Response Format

Use a consistent JSON response structure.

## 29.1 Successful Response

```
{
  "success": true,
  "message": "Student retrieved successfully.",
  "data": {
    "_id": "695000000000000000000001",
    "firstName": "John",
    "lastName": "Smith",
    "email": "john@example.com"
  }
}
```

## 29.2 Error Response

```
{
  "success": false,
  "message": "You are not authorized to access this resource.",
  "error": {
    "code": "FORBIDDEN",
    "details": []
  }
}
```

Use appropriate HTTP status codes:

| Status | Meaning                                  |
| ------ | ---------------------------------------- |
| 200    | Successful request                       |
| 201    | Resource created                         |
| 204    | Successful request with no response body |
| 400    | Invalid request                          |
| 401    | Unauthenticated                          |
| 403    | Unauthorized                             |
| 404    | Resource not found                       |
| 409    | Conflict                                 |
| 422    | Validation error                         |
| 429    | Too many requests                        |
| 500    | Internal server error                    |

Do not expose internal stack traces or database errors to clients.

---

# 30. Validation Requirements

Every request must be validated on the backend.

Examples:

- Email must have a valid format.
- Required fields cannot be empty.
- Phone numbers must be validated.
- Roles must match supported roles.
- Academic levels must match supported programs.
- Dates must be valid.
- Batch end dates must not precede start dates.
- Batch capacity must not be exceeded.
- Course prices and financial record amounts must be valid numbers.
- Currency must be provided.
- Test numbers must be valid.
- Subject codes must match the selected program.
- Subject scores cannot exceed their maximum.
- Test totals cannot exceed 100.
- Combined results cannot exceed 200.
- Examination durations must be positive.
- Access codes must be unique and correctly assigned.
- Students cannot access another student's records.
- A student cannot submit answers after expiration.
- A locked listening answer cannot be modified.
- A completed examination cannot be restarted.

Validation must also protect against unexpected fields and unauthorized changes.

---

# 31. Security Requirements

The API must be designed with production security in mind.

Implement:

1. Secure password hashing.
2. Authentication middleware.
3. Role-based authorization.
4. Resource ownership checks.
5. Request validation.
6. Rate limiting.
7. Brute-force protection.
8. Secure HTTP headers.
9. Strict CORS configuration.
10. Secure file storage.
11. Short-lived download URLs.
12. Access-code hashing.
13. Correct-answer protection.
14. Audit logs.
15. Safe error handling.
16. Database indexes.
17. Protection against duplicate submissions.
18. Protection against unauthorized exam entry.
19. Protection against timer manipulation.
20. Protection against repeated or replayed requests.

Never return:

- Password hashes.
- Refresh-token secrets.
- Access-code hashes.
- Correct answers.
- Private storage keys.
- Internal authentication secrets.

The backend must never trust a score, timer, role, student ID, or ownership claim supplied by the frontend without validating it.

---

# 32. Examination Data Integrity and Timing

Examination behavior must remain reliable even when:

- The student refreshes the page.
- The student closes the browser.
- The internet connection is interrupted.
- The student reconnects from another device.
- The examination timer expires while the student is offline.
- The same submission request is sent more than once.

Requirements:

- Save answers incrementally.
- Use server-generated timestamps.
- Calculate expiration on the server.
- Preserve the original attempt.
- Use idempotent submission behavior.
- Prevent duplicate grading.
- Prevent duplicate access-code generation.
- Prevent unauthorized attempt creation.
- Preserve historical paper and template versions.
- Use database transactions where multiple documents must be updated atomically.

Redis may be used for caching, queues, temporary locks, and rate-limit counters, but it must not be the source of truth for examination answers, final submissions, or timing records.

---

# 33. File Management

All uploaded files must be stored outside MongoDB in the private server directory configured by `FILE_STORAGE_DIR`. Multer stores files on disk; the directory must not be exposed as static content. Production deployments must mount a persistent volume at this path, back it up, and share it across API instances.

MongoDB stores file metadata, including:

- Original filename.
- Storage key.
- MIME type.
- File size.
- Upload date.
- Uploader.
- Related resource or question paper.

The API must validate file type and size. Signed, short-lived API URLs provide downloads and range-based audio playback without exposing the underlying server path.

Use authorization checks before providing access to files.

Examination audio files, question-paper files, student resources, and other documents must have appropriate access restrictions.

---

# 34. Audit Logs

Collection: `audit_logs`

Important administrative actions must be recorded.

Examples:

- Student account creation.
- Student account modification.
- Password reset.
- Batch creation.
- Student assignment.
- Enrollment modification.
- Financial record modification.
- Question paper modification.
- Examination scheduling.
- Examination cancellation.
- Manual grading.
- Result confirmation.
- Result publication.
- Resource deletion or archival.

Example:

```
{
  "_id": "695000000000000000001601",
  "actor": "695000000000000000000901",
  "action": "EXAM_RESULT_CONFIRMED",
  "resourceType": "exam_result",
  "resourceId": "695000000000000000001501",
  "details": {
    "student": "695000000000000000000001",
    "testNumber": 1
  },
  "createdAt": "2027-01-20T10:00:00.000Z"
}
```

Audit records must not be editable by ordinary users.

---

# 35. Database Indexing

Create appropriate indexes.

Recommended indexes include:

## Users

```
email: unique
role
status
currentLevel
currentBatch
```

## Admission Requests

```
status
email
createdAt
```

## Batches

```
level
status
startDate
endDate
```

## Enrollments

```
student
batch
level
status
```

## Financial Records

```
student
enrollment
date
status
```

## Resources

```
level
category
status
```

## Test Templates

```
program
version
status
```

## Question Papers

```
program
testNumber
subject
status
```

## Examination Sessions

```
program
testNumber
scheduledDate
status
```

## Exam Attempts

```
student
examSession
subject
status
```

## Exam Access Codes

```
student
examSession
status
```

Enforce uniqueness where required, particularly for login emails and access-code assignments.

---

# 36. Background Jobs

Use reliable background jobs for time-dependent operations.

Required jobs include:

1. Releasing CE results one day after the examination.
2. Releasing CO results one day after the examination.
3. Finalizing expired examination attempts.
4. Updating examination session statuses where applicable.
5. Processing scheduled tasks that must occur even when students are offline.

Background jobs must be idempotent.

Running a job twice must not generate duplicate codes, duplicate results, or duplicate submissions.

The database must retain the authoritative timestamps and statuses.

---

# 37. Dashboard Data Aggregation

Create dashboard endpoints that return structured data instead of forcing the frontend to make unnecessary requests.

The student dashboard endpoint should provide the authenticated student's:

- Profile summary.
- Current enrollment.
- Current batch.
- Academic progression.
- Financial summary, including cumulative spending associated with the student.
- Test summary.
- Examination schedule.
- Released results.
- Syllabus.
- Authorized resources.

The teacher dashboard endpoint should provide:

- Student list.
- Student progression summaries.
- Authorized syllabus.
- Authorized resources.

The administrator dashboard may provide:

- Total active students.
- Total active teachers.
- Active batches.
- Pending admission requests.
- Upcoming examinations.
- In-progress examinations.
- Incomplete attempts awaiting review.
- Pending manual grading.
- Published results.
- Financial summaries.

Do not expose sensitive information merely because it is included in an aggregated dashboard response.

---

# 38. Testing Requirements

The implementation must include automated tests.

At minimum, test:

## Authentication

- Valid login.
- Invalid login.
- Inactive account login.
- Token expiration.
- Logout.
- Password reset.

## Permissions

- Administrator access.
- Student read-only restrictions.
- Teacher read-only restrictions.
- Student ownership checks.
- Unauthorized endpoint access.

## Student Management

- Administrator creates a student.
- Duplicate email rejection.
- Student enrollment creation.
- Academic progression.
- Account deactivation.

## Examinations

- Correct test-template selection.
- Test 1 and Test 2 assignment.
- Individual access-code generation.
- Access-code ownership validation.
- Access-window validation.
- Reconnection after access-window closure.
- Timer preservation.
- Answer autosaving.
- Early submission.
- Automatic finalization.
- Incomplete-attempt preservation.
- Correct-answer protection.
- Automatic grading.
- Manual grading.
- Delayed result release.
- Final result calculation.

## A1/A2

- Paper unavailable before examination date.
- Paper available on scheduled date.
- Paper inaccessible after examination.
- Administrator retains access.

## Financial Records

- Financial record creation.
- Financial record modification.
- Student financial access restrictions.
- Dashboard totals.

## Reliability

- Duplicate requests.
- Simultaneous exam entry.
- Simultaneous answer submissions.
- Background job retries.
- Database transaction failures.
- File access authorization.

Use integration tests with a suitable MongoDB test environment.

Test simultaneous examination access and submissions rather than relying only on unit tests.

---

# 39. Deployment and Production Requirements

The implementation must include:

- Environment-based configuration.
- Separate development, testing, and production environments.
- Secure environment variables.
- Production database configuration.
- MongoDB backups.
- Backup restoration procedures.
- Error logging.
- Request logging.
- Monitoring.
- Health-check endpoint.
- Graceful server shutdown.
- Database connection handling.
- Secure file storage configuration.
- API documentation.
- Deployment instructions.

Use a MongoDB replica set if transactions are required.

Do not commit secrets, credentials, database passwords, or private storage keys to source control.

The API must be tested in a production-like environment before deployment.

A successful build alone does not establish production readiness. Authentication, permissions, data integrity, examination timing, recovery behavior, and backup restoration must all be tested.

---

# 40. API Documentation Requirements

Generate complete OpenAPI 3.1 documentation.

The documentation must include:

- Every endpoint.
- HTTP method.
- Authentication requirements.
- Required roles.
- Path parameters.
- Query parameters.
- Request body schemas.
- Response schemas.
- Validation rules.
- Error responses.
- Pagination behavior.
- File upload behavior.
- File download behavior.
- Examination timing behavior.
- Access-code behavior.
- Result release behavior.

The API documentation must be sufficient for a separate frontend developer to build the application without inspecting backend source code.

---

# 41. Implementation Rules

The following rules are mandatory:

1. Implement the API according to this document.
2. Do not build the frontend.
3. Do not invent additional business features.
4. Do not silently change the examination scoring rules.
5. Do not hardcode exercise or question counts where they must be configurable.
6. Do not expose correct answers to students.
7. Do not give students or teachers administrative permissions.
8. Do not allow students to register themselves.
9. Do not allow teachers to modify records or grade examinations.
10. Do not delete historical academic records.
11. Do not discard incomplete examination attempts.
12. Do not reset an examination timer when a student reconnects.
13. Do not allow a student to start an examination after the access window closes.
14. Allow reconnection after the access window closes if the student already started the examination and the timer remains active.
15. Require an administrator to generate individual access codes from the exam-session dashboard.
16. Return plaintext codes only through the administrator-authorized generation endpoint.
17. Release automatic CE and CO scores one day after the examination.
18. Release manual EE and EO scores only after administrator confirmation.
19. Require administrator confirmation before publishing final results.
20. Use the combined score of 140/200 as the level-passing threshold.
21. Do not apply an individual subject minimum of 15/25.
22. Keep examination templates, papers, sessions, attempts, and results separate.
23. Preserve historical examination versions.
24. Enforce security and authorization in the backend.
25. Document all implemented endpoints and schemas.

---

# 42. Confirmed Policy Decisions

The following decisions supersede conflicting statements earlier in this document:

- Student initial credentials require a password change on first successful login. Afterward students cannot change or recover passwords themselves; administrators manage student password resets. Administrators may change their own password and may recover it by email.
- Administrator email recovery uses Resend. Store only single-use token hashes with short expiration; never email passwords or expose reset tokens in logs or API responses.
- Teachers may read student basic details, progression, current level, enrollment/batch details, syllabus, learning resources, and question papers only while those papers are available to students. Teachers may not access attempts, answers, answer keys, examination codes, grading, results publication, or financial records.
- Subjects have no mandatory order. A student may open any available subject. Each subject timer starts on first open and is independent; submissions, subject expiry, and overall expiry lock the corresponding work. The overall deadline is based on first entry and configured online duration plus explicitly configured breaks.
- CE and CO use `correct answers / scored questions * 25`, rounded to two decimal places. Question counts, exercise counts, question types, options, correct answers, points, and subject duration remain configurable. Changing counts never silently changes duration.
- Scheduling validates required subjects and papers, positive durations, exercise content, choice options/answer keys, resources, time windows, and template validity. A custom question count alone is not an error.
- EO is a separately scheduled live Google Meet appointment and is not part of the online attempt timer. Store the meeting link, appointment date/time, tasks, task durations, and total EO duration. Reference online durations are TCF Canada: 155 minutes (CO 35, CE 60, EE 60); TEF Canada: 160 minutes (CO 40, CE 60, EE 60). EO is separate (TCF 12 minutes, TEF 15 minutes).
- Financial tracking is record-keeping only. Records distinguish revenue from expenses; student spending is a view over associated revenue records and must not be counted as a second entry.
- CLB conversion remains disabled unless an approved conversion table is supplied. Administrators generate and distribute access codes from the exam-session dashboard; email or SMS code delivery is not required.

A1/A2 examination durations are configured by administrators; do not invent a fixed duration.

---

# 43. Recommended Implementation Tools and Services

The following are technical recommendations for building and operating the API. They do not introduce additional institute features.

| Tool                                 | Recommendation | Purpose                           |
| ------------------------------------ | -------------- | --------------------------------- |
| Node.js                              | Current LTS    | Backend runtime                   |
| Express.js                           | Recommended    | API framework                     |
| MongoDB Atlas or self-hosted MongoDB | Either         | Database hosting                  |
| Mongoose                             | Recommended    | Data models and relationships     |
| Argon2id                             | Recommended    | Password hashing                  |
| Zod                                  | Recommended    | Request validation                |
| Swagger UI                           | Recommended    | API documentation                 |
| Persistent private server volume    | Required       | Uploaded file storage             |
| Redis                                | Optional       | Caching and background processing |
| BullMQ                               | Optional       | Reliable background jobs          |
| Vitest                               | Recommended    | Automated testing                 |
| Supertest                            | Recommended    | API integration testing           |
| PM2 or a process manager             | Optional       | Process management                |
| Docker                               | Recommended    | Reproducible deployment           |

## Additional Technical Recommendations

- Use MongoDB transactions for operations that must update multiple related documents atomically.
- Use immutable snapshots for active examinations.
- Use a reliable job queue for scheduled result releases and examination finalization.
- Keep the database as the source of truth for exam timing and submissions.
- Use private, persistent server storage for examination papers and educational resources.
- Maintain regular backups and test restoration.
- Keep an audit trail for important administrative actions.

---

# 44. Final Implementation Objective

The final deliverable must be a complete, documented, tested, and deployable backend API for the French language institute.

It must provide all required operations and data structures for:

- User and account management.
- Admission requests.
- Student management.
- Teacher management.
- Academic levels and progression.
- Batch management.
- Enrollments.
- Financial Records.
- Syllabus.
- Learning resources.
- Test templates.
- Question papers.
- Examination sessions.
- Individual student access codes.
- Online examination attempts.
- Student answer storage.
- Automatic and manual grading.
- Result release and publication.
- Student dashboard data.
- Teacher dashboard data.
- Administrator dashboard data.

The backend must be secure, maintainable, scalable, and consistent.

The implementation must follow the business rules in this document and must not substitute unapproved assumptions for missing requirements.

