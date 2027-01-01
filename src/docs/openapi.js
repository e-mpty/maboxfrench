const operations = [
  ['get','/admin/exam-assistance/usage','Exams','Monthly exam assistance usage and budget',true,false,'admin'],
  ['get','/testimonials/remaining','Website','Remaining student testimonial submissions',true,false,'student'],
  ['post','/testimonials','Website','Submit a testimonial for approval',true,true],
  ['get','/admin/testimonials','Website','List submitted testimonials',true,false,'admin'],
  ['patch','/admin/testimonials/{id}/approve','Website','Approve a pending testimonial',true,false,'admin'],
  ['delete','/admin/testimonials/{id}','Website','Permanently reject a testimonial',true,false,'admin'],
  ['get','/website-content/resources','Website','List visible learning resources',true,false],
  ['get','/website-content/resources/{id}/download','Website','Get an account-bound download URL',true,false],
  ['post','/admin/exam-assistance/preview','Exams','Preview an editable EE or CE paper',true,true,'admin'],
  ['post','/admin/exam-assistance/papers','Exams','Create an EE or CE draft from an active template',true,true,'admin'],
  ['post','/admin/exam-attempts/{attemptId}/writing-review','Exams','Suggest EE feedback and mark without grading',true,true,'admin'],
  ['post','/auth/login','Authentication','Sign in with email and password',false,true],
  ['post','/auth/logout','Authentication','Log out of the current browser tab session',true,false],
  ['post','/auth/refresh','Authentication','Rotate the HttpOnly refresh cookie',false,false],
  ['post','/auth/forgot-password','Authentication','Request administrator password recovery (non-enumerating)',false,true],
  ['post','/auth/reset-password','Authentication','Consume a single-use administrator reset token',false,true],
  ['post','/auth/change-password','Authentication','Change administrator password or complete required student first-login change',true,true],
  ['get','/auth/me','Authentication','Get authenticated account',true,false],
  ['post','/users','Users','Create a student, teacher, or administrator account',true,true,'admin'],
  ['get','/users','Users','List users',true,false,'admin'],
  ['get','/users/{id}','Users','Get authorized account',true,false],
  ['patch','/users/{id}','Users','Update user contact details',true,true,'admin'],
  ['patch','/users/{id}/status','Users','Change user account status',true,true,'admin'],
  ['patch','/users/{id}/archive','Users','Archive account without deleting history',true,false,'admin'],
  ['post','/users/{id}/reset-password','Users','Administrator password reset',true,true,'admin'],
  ['get','/users/{id}/academic-history','Users','Read authorized academic history',true,false],
  ['post','/admission-requests','Admissions','Submit public admission request',false,true],
  ['get','/admission-requests','Admissions','List admission requests',true,false,'admin'],
  ['get','/admission-requests/{id}','Admissions','Get admission request',true,false,'admin'],
  ['patch','/admission-requests/{id}/status','Admissions','Review admission and optionally create student',true,true,'admin'],
  ['patch','/admission-requests/{id}/notes','Admissions','Update private administrator notes',true,true,'admin'],
  ['post','/batches','Batches','Create batch',true,true,'admin'], ['get','/batches','Batches','List visible batches',true,false],
  ['get','/batches/{id}','Batches','Get visible batch',true,false], ['patch','/batches/{id}','Batches','Update batch',true,true,'admin'],
  ['patch','/batches/{id}/status','Batches','Change batch status',true,true,'admin'], ['get','/batches/{id}/students','Batches','List batch students',true,false,'admin,teacher'],
  ['post','/enrollments','Enrollments','Create student enrollment and progression record',true,true,'admin'], ['get','/enrollments','Enrollments','List enrollments',true,false,'admin'],
  ['get','/enrollments/{id}','Enrollments','Get authorized enrollment',true,false], ['get','/students/{studentId}/enrollments','Enrollments','List authorized student enrollments',true,false],
  ['post','/financial-records','Financial records','Create revenue or expense record (not a money-processing operation)',true,true,'admin'],
  ['get','/financial-records','Financial records','List records with filters and pagination',true,false,'admin'],
  ['get','/financial-records/{id}','Financial records','Get record',true,false,'admin'], ['patch','/financial-records/{id}','Financial records','Modify record',true,true,'admin'],
  ['delete','/financial-records/{id}','Financial records','Remove record and preserve audit details',true,true,'admin'],
  ['get','/students/{studentId}/financial-records','Financial records','List own student financial history or admin history',true,false],
  ['get','/finance/summary','Financial records','Summarize revenue, expenses, and student-associated revenue',true,false,'admin'],
  ['post','/syllabus','Learning','Create syllabus',true,true,'admin'], ['get','/syllabus','Learning','List authorized syllabus',true,false],
  ['get','/syllabus/{id}','Learning','Get authorized syllabus',true,false], ['patch','/syllabus/{id}','Learning','Update syllabus',true,true,'admin'], ['delete','/syllabus/{id}','Learning','Archive syllabus',true,true,'admin'],
  ['post','/resources','Learning','Upload private resource',true,true,'admin'], ['get','/resources','Learning','List authorized resources',true,false],
  ['get','/resources/{id}','Learning','Get authorized resource metadata',true,false], ['patch','/resources/{id}','Learning','Update resource metadata',true,true,'admin'],
  ['delete','/resources/{id}','Learning','Archive resource',true,true,'admin'], ['get','/resources/{id}/download','Learning','Get short-lived authorized download URL',true,false],
  ['get','/private-files/{token}','Files','Stream a short-lived signed file URL with byte-range support',false,false],
  ['post','/test-templates','Examinations','Create test template version',true,true,'admin'], ['get','/test-templates','Examinations','List templates',true,false,'admin'],
  ['get','/test-templates/{id}','Examinations','Get template',true,false,'admin'], ['patch','/test-templates/{id}','Examinations','Update draft template',true,true,'admin'],
  ['post','/test-templates/{id}/new-version','Examinations','Create immutable template version',true,true,'admin'],
  ['post','/question-papers','Examinations','Create a paper, then attach audio resources with the audio-resources operations',true,true,'admin'], ['get','/question-papers','Examinations','List authorized papers without exposing answer keys; uploaded audio is returned with short-lived playback URLs',true,false],
  ['get','/question-papers/{id}','Examinations','Get available paper, including audio only when the paper is available to the caller',true,false], ['patch','/question-papers/{id}','Examinations','Update draft paper',true,true,'admin'],
  ['delete','/question-papers/{id}','Examinations','Archive unassigned paper',true,true,'admin'], ['post','/question-papers/{id}/exercises','Examinations','Add paper exercise',true,true,'admin'],
  ['post','/question-papers/{id}/audio-resources','Examinations','Attach an external audio URL or upload an audio file',true,true,'admin'],
  ['patch','/question-papers/{id}/audio-resources/order','Examinations','Reorder all audio resources on a draft paper',true,true,'admin'],
  ['patch','/question-papers/{id}/audio-resources/{resourceId}','Examinations','Update audio metadata, change an external URL, or replace its file',true,true,'admin'],
  ['delete','/question-papers/{id}/audio-resources/{resourceId}','Examinations','Remove an audio resource and clean up its unreferenced upload',true,true,'admin'],
  ['patch','/question-papers/{id}/exercises/{exerciseId}','Examinations','Update draft exercise',true,true,'admin'], ['delete','/question-papers/{id}/exercises/{exerciseId}','Examinations','Remove draft exercise',true,true,'admin'],
  ['post','/exam-sessions','Examinations','Create session',true,true,'admin'], ['get','/exam-sessions','Examinations','List sessions',true,false,'admin'],
  ['get','/exam-sessions/{id}','Examinations','Get session (assigned student receives no answer keys)',true,false,'admin,student'],
  ['patch','/exam-sessions/{id}','Examinations','Update draft session',true,true,'admin'], ['post','/exam-sessions/{id}/assign-students','Examinations','Assign active students',true,true,'admin'],
  ['patch','/exam-sessions/{id}/timing','Examinations','Change exam start and duration',true,true,'admin'],
  ['post','/exam-sessions/{id}/schedule','Examinations','Validate and schedule session',true,true,'admin'], ['post','/exam-sessions/{id}/cancel','Examinations','Cancel session before attempts exist',true,true,'admin'],
  ['get','/exam-sessions/{id}/attempts','Examinations','List session attempts',true,false,'admin'],
  ['post','/exam-sessions/{id}/access-codes/generate','Examinations','Generate and retrieve assigned students codes for administrator distribution',true,true,'admin'],
  ['get','/admin/exam-sessions/{id}/access-code-status','Examinations','Get code usage counts without plaintext codes',true,false,'admin'],
  ['post','/exam-sessions/{sessionId}/enter','Examinations','Enter online session using own code',true,true,'student'], ['get','/exam-attempts/{attemptId}','Examinations','Get own attempt with sanitized paper',true,false,'student'],
  ['post','/exam-attempts/{attemptId}/reconnect','Examinations','Reconnect without resetting timers',true,false,'student'],
  ['post','/exam-attempts/{attemptId}/subjects/{subject}/open','Examinations','Open any available subject with independent server timer',true,false,'student'],
  ['patch','/exam-attempts/{attemptId}/answers','Examinations','Save answer for an open subject',true,true,'student'],
  ['post','/exam-attempts/{attemptId}/subjects/{subject}/submit','Examinations','Submit and lock a subject',true,false,'student'],
  ['post','/exam-attempts/{attemptId}/submit','Examinations','Submit online attempt',true,false,'student'],
  ['get','/admin/exam-attempts','Examinations','List attempts for review',true,false,'admin'], ['get','/admin/exam-attempts/{attemptId}','Examinations','Get full attempt and answer keys for authorized administrator',true,false,'admin'],
  ['post','/admin/exam-attempts/{attemptId}/grade','Examinations','Grade manual or incomplete subject',true,true,'admin'],
  ['patch','/admin/exam-results/{resultId}','Examinations','Update manual result scores',true,true,'admin'],
  ['post','/admin/exam-results/{resultId}/confirm','Examinations','Confirm completed result',true,false,'admin'],
  ['post','/admin/exam-results/{resultId}/publish','Examinations','Publish confirmed result',true,false,'admin'],
  ['get','/student/exam-results','Examinations','Get released subject scores and published results',true,false,'student'],
  ['get','/student/exam-results/{resultId}','Examinations','Get own released result',true,false,'student'],
  ['get','/student/dashboard','Dashboards','Get aggregated student dashboard',true,false,'student'], ['get','/student/profile','Dashboards','Get own profile',true,false,'student'],
  ['get','/student/academic-history','Dashboards','Get own progression',true,false,'student'], ['get','/student/enrollments','Dashboards','Get own enrollments',true,false,'student'],
  ['get','/student/financial-records','Dashboards','Get own financial history',true,false,'student'], ['get','/student/tests','Dashboards','Get test summaries',true,false,'student'],
  ['get','/student/examinations','Dashboards','Get own exam schedule',true,false,'student'], ['get','/student/resources','Dashboards','Get own authorized resources',true,false,'student'],
  ['get','/student/level-result','Dashboards','Get combined Test 1 and Test 2 result (140/200 threshold)',true,false,'student'],
  ['get','/student/syllabus','Dashboards','Get own syllabus',true,false,'student'], ['get','/teacher/dashboard','Dashboards','Get assigned-batch dashboard',true,false,'teacher'],
  ['get','/teacher/students','Dashboards','List students in assigned batches',true,false,'teacher'], ['get','/teacher/students/{id}/progression','Dashboards','View assigned student progression',true,false,'teacher'],
  ['get','/teacher/syllabus','Dashboards','View syllabus',true,false,'teacher'], ['get','/teacher/resources','Dashboards','View authorized resources',true,false,'teacher'],
  ['get','/admin/dashboard','Dashboards','Get administrator metrics and recent income records',true,false,'admin'], ['get','/admin/audit-logs','Dashboards','List audit log entries',true,false,'admin']
];

const response = description => ({ description, content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiEnvelope' } } } });
const requestSchemas = {
  '/testimonials': 'SubmitTestimonial',
  '/admin/exam-assistance/preview': 'PaperPreview',
  '/admin/exam-assistance/papers': 'GeneratePracticePaper',
  '/admin/exam-attempts/{attemptId}/writing-review': 'WritingReview',
  '/auth/login': 'LoginRequest', '/auth/change-password': 'ChangePasswordRequest', '/auth/forgot-password': 'ForgotPasswordRequest', '/auth/reset-password': 'ResetPasswordRequest',
  '/users': 'CreateUserRequest', '/admission-requests': 'AdmissionRequestInput', '/admission-requests/{id}/status': 'AdmissionReviewRequest', '/batches': 'CreateBatchRequest', '/enrollments': 'CreateEnrollmentRequest',
  '/batches/{id}': 'UpdateBatchRequest', '/financial-records': 'FinancialRecordInput', '/financial-records/{id}': 'UpdateFinancialRecordRequest',
  '/test-templates': 'TestTemplateInput', '/question-papers': 'QuestionPaperInput', '/exam-sessions': 'CreateExamSessionRequest', '/exam-sessions/{id}': 'UpdateExamSessionRequest',
  '/exam-sessions/{id}/assign-students': 'AssignStudentsRequest', '/exam-sessions/{id}/schedule': 'ScheduleExamRequest', '/exam-sessions/{id}/timing': 'ScheduleExamRequest', '/exam-sessions/{sessionId}/enter': 'EnterExamRequest',
  '/exam-attempts/{attemptId}/answers': 'SaveAnswerRequest', '/admin/exam-attempts/{attemptId}/grade': 'ManualGradeRequest'
};
const paths = {};
for (const [method, path, tag, summary, secured, hasBody, roles] of operations) {
  paths[path] ??= {};
  const parameters = [...path.matchAll(/\{([^}]+)\}/g)].map(match => ({ name: match[1], in: 'path', required: true, schema: { type: 'string' } }));
  if (['/auth/login', '/auth/refresh', '/auth/logout', '/auth/change-password'].includes(path)) parameters.push({ name: 'X-Auth-Tab', in: 'header', required: true, schema: { type: 'string', format: 'uuid' }, description: 'Isolates this refresh session to the current browser tab.' });
  paths[path][method] = {
    tags: [tag], summary, ...(roles ? { 'x-required-roles': roles.split(',') } : {}),
    ...(secured ? { security: [{ bearerAuth: [] }] } : {}),
    ...(parameters.length ? { parameters } : {}),
    ...(hasBody ? { requestBody: { required: true, content: { 'application/json': { schema: { $ref: `#/components/schemas/${requestSchemas[path] ?? 'JsonObject'}` } } } } } : {}),
    responses: { 200: response('Successful operation'), 201: response('Resource created'), 400: response('Invalid request'), 401: response('Authentication required'), 403: response('Forbidden'), 404: response('Not found'), 409: response('Conflict'), 413: response('Upload exceeds the configured size limit'), 415: response('Unsupported or invalid audio content'), 422: response('Validation failed'), 503: response('Audio storage or cleanup is unavailable') }
  };
}
paths['/question-papers/{id}/audio-resources'].post.requestBody.content = {
  'application/json': { schema: { $ref: '#/components/schemas/ExternalAudioResourceInput' } },
  'multipart/form-data': { schema: { $ref: '#/components/schemas/AudioUploadRequest' } }
};
paths['/question-papers/{id}/audio-resources/{resourceId}'].patch.requestBody.content = {
  'application/json': { schema: { $ref: '#/components/schemas/AudioResourceUpdate' } },
  'multipart/form-data': { schema: { $ref: '#/components/schemas/AudioReplacementUploadRequest' } }
};
paths['/question-papers/{id}/audio-resources/order'].patch.requestBody.content['application/json'].schema = { $ref: '#/components/schemas/AudioResourceOrderRequest' };
paths['/private-files/{token}'].get.parameters.push({
  name: 'Range',
  in: 'header',
  required: false,
  schema: { type: 'string', example: 'bytes=0-1023' },
  description: 'Optional single byte range for resumable downloads and browser audio playback.'
});
paths['/private-files/{token}'].get.responses[200] = {
  description: 'Private file bytes from a valid, unexpired signed URL.',
  content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } }
};
paths['/private-files/{token}'].get.responses[206] = {
  description: 'Requested byte range.',
  content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } }
};
paths['/private-files/{token}'].get.responses[416] = response('Requested byte range is invalid');

export const openapi = {
  openapi: '3.1.0', info: { title: 'Mabox French Institute API', version: '1.0.0', description: 'Production API contract. All timestamps are UTC ISO-8601 unless a session timezone is supplied. All routes are prefixed with /api/v1.' },
  servers: [{ url: '/api/v1' }], paths,
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } }, schemas: {
    JsonObject: { type: 'object', additionalProperties: true, description: 'See project.md and endpoint validation behavior for field constraints.' },
    ObjectId: { type: 'string', pattern: '^[a-fA-F0-9]{24}$', description: 'A 24-character hexadecimal MongoDB resource identifier.' },
    LoginRequest: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 1 } }, additionalProperties: false },
    ChangePasswordRequest: { type: 'object', required: ['currentPassword', 'newPassword'], properties: { currentPassword: { type: 'string' }, newPassword: { type: 'string', minLength: 12, maxLength: 128 } }, additionalProperties: false },
    ForgotPasswordRequest: { type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' } }, additionalProperties: false },
    ResetPasswordRequest: { type: 'object', required: ['token', 'newPassword'], properties: { token: { type: 'string' }, newPassword: { type: 'string', minLength: 12, maxLength: 128 } }, additionalProperties: false },
    CreateUserRequest: { type: 'object', required: ['firstName', 'lastName', 'email', 'password', 'role'], properties: { firstName: { type: 'string' }, lastName: { type: 'string' }, email: { type: 'string', format: 'email' }, phone: { type: 'string' }, password: { type: 'string', minLength: 12 }, role: { enum: ['student', 'teacher', 'admin'] }, currentLevel: { enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'] }, currentBatch: { type: 'string', description: 'Batch ID or exact available batch name' } }, additionalProperties: false },
    AdmissionRequestInput: { type: 'object', required: ['firstName', 'lastName', 'email', 'requestedLevel'], properties: { firstName: { type: 'string' }, lastName: { type: 'string' }, email: { type: 'string', format: 'email' }, phone: { type: 'string' }, requestedLevel: { enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'] }, message: { type: 'string' } }, additionalProperties: false },
    AdmissionReviewRequest: { type: 'object', required: ['status'], properties: { status: { enum: ['accepted', 'rejected'] }, createStudent: { type: 'boolean' }, password: { type: 'string', minLength: 12 }, currentBatch: { type: 'string', description: 'Batch ID or exact available batch name' }, startDate: { type: 'string', format: 'date-time' } } },
    CreateBatchRequest: { type: 'object', required: ['name', 'level', 'timezone', 'startDate', 'endDate'], properties: { description: { type: 'string', maxLength: 2000 }, name: { type: 'string' }, level: { enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'] }, timezone: { type: 'string' }, startDate: { type: 'string', format: 'date-time' }, endDate: { type: 'string', format: 'date-time' }, teacher: { $ref: '#/components/schemas/ObjectId' } } },
    UpdateBatchRequest: { type: 'object', properties: { description: { type: 'string', maxLength: 2000 }, name: { type: 'string' }, timezone: { type: 'string' }, startDate: { type: 'string', format: 'date-time' }, endDate: { type: 'string', format: 'date-time' }, teacher: { anyOf: [{ $ref: '#/components/schemas/ObjectId' }, { type: 'null' }] } }, additionalProperties: false },
    CreateEnrollmentRequest: { type: 'object', required: ['student', 'batch', 'startDate'], properties: { student: { $ref: '#/components/schemas/ObjectId' }, batch: { $ref: '#/components/schemas/ObjectId' }, startDate: { type: 'string', format: 'date-time' }, endDate: { type: 'string', format: 'date-time' } } },
    FinancialRecordInput: { type: 'object', required: ['amount', 'currency', 'date', 'description', 'type', 'category'], properties: { amount: { type: 'number', exclusiveMinimum: 0 }, currency: { type: 'string', minLength: 3, maxLength: 3 }, date: { type: 'string', format: 'date-time' }, description: { type: 'string' }, type: { enum: ['revenue', 'expense'] }, category: { type: 'string' }, student: { allOf: [{ $ref: '#/components/schemas/ObjectId' }], description: 'Optional associated student; student spending is summarized from associated revenue records.' } } },
    UpdateFinancialRecordRequest: { type: 'object', properties: { amount: { type: 'number', exclusiveMinimum: 0 }, currency: { type: 'string', minLength: 3, maxLength: 3 }, date: { type: 'string', format: 'date-time' }, description: { type: 'string' }, type: { enum: ['revenue', 'expense'] }, category: { type: 'string' }, student: { anyOf: [{ $ref: '#/components/schemas/ObjectId' }, { type: 'null' }] } }, additionalProperties: false },
    TestTemplateInput: { type: 'object', required: ['program', 'tests'], properties: { program: { enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'] }, tests: { type: 'array', items: { type: 'object', required: ['testNumber', 'subjects'], properties: { testNumber: { enum: [1, 2] }, maximumScore: { type: 'number', default: 100 }, subjects: { type: 'array', items: { type: 'object', required: ['code', 'name', 'gradingType'], properties: { code: { enum: ['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO'] }, name: { type: 'string' }, maximumScore: { type: 'number', default: 25 }, gradingType: { enum: ['automatic', 'manual', 'automatic_or_manual'] }, durationMinutes: { type: 'integer', minimum: 1 } } } } } } } } },
    QuestionPaperInput: { type: 'object', required: ['program', 'testNumber', 'subject', 'title', 'durationMinutes', 'exercises'], properties: { program: { enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'] }, testNumber: { enum: [1, 2] }, subject: { enum: ['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO'] }, title: { type: 'string' }, instructions: { type: 'string' }, durationMinutes: { type: 'integer', minimum: 1 }, exercises: { type: 'array', items: { type: 'object', additionalProperties: true } } }, description: 'Create the paper first, then attach its external or uploaded audio resources with the audio-resources endpoints.' },
    QuestionPaperResponse: { type: 'object', required: ['_id', 'program', 'testNumber', 'subject', 'title', 'durationMinutes', 'resources', 'exercises'], properties: { _id: { $ref: '#/components/schemas/ObjectId' }, program: { type: 'string' }, testNumber: { type: 'integer' }, subject: { type: 'string' }, title: { type: 'string' }, durationMinutes: { type: 'integer' }, resources: { type: 'array', items: { $ref: '#/components/schemas/AudioResource' } }, exercises: { type: 'array', items: { type: 'object', additionalProperties: true } } }, description: 'Existing papers without audio remain valid; resources defaults to an empty array. Student responses omit answer keys and contain only authorized playback URLs.' },
    QuestionPaperEnvelope: { type: 'object', required: ['success', 'data'], properties: { success: { const: true }, data: { $ref: '#/components/schemas/QuestionPaperResponse' } } },
    QuestionPaperListEnvelope: { type: 'object', required: ['success', 'data'], properties: { success: { const: true }, data: { type: 'array', items: { $ref: '#/components/schemas/QuestionPaperResponse' } } } },
    AudioResourceEnvelope: { type: 'object', required: ['success', 'data'], properties: { success: { const: true }, data: { $ref: '#/components/schemas/AudioResource' } } },
    AudioResource: { type: 'object', required: ['_id', 'type', 'title', 'source', 'mimeType', 'order', 'createdAt', 'updatedAt'], properties: { _id: { $ref: '#/components/schemas/ObjectId' }, type: { const: 'audio' }, title: { type: 'string' }, source: { enum: ['upload', 'external_url'] }, url: { type: 'string', format: 'uri-reference', description: 'External URL or relative signed API playback URL expiring no later than six hours or the examination access deadline. Upload URLs are not exposed to administrators.' }, originalFilename: { type: 'string' }, mimeType: { type: 'string', enum: ['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm'] }, fileSize: { type: 'integer', minimum: 1 }, durationSeconds: { type: 'integer', minimum: 1 }, order: { type: 'integer', minimum: 0 }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    ExternalAudioResourceInput: { type: 'object', required: ['source', 'title', 'url', 'mimeType'], properties: { source: { const: 'external_url' }, title: { type: 'string', minLength: 1, maxLength: 200 }, url: { type: 'string', format: 'uri', maxLength: 2048, description: 'HTTP(S) URL. The API does not fetch or verify the remote resource; redirects are followed by the student browser.' }, mimeType: { type: 'string', enum: ['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm'] }, durationSeconds: { type: 'integer', minimum: 1 }, order: { type: 'integer', minimum: 0 } }, additionalProperties: false },
    AudioUploadRequest: { type: 'object', required: ['title', 'file'], properties: { title: { type: 'string', minLength: 1, maxLength: 200 }, file: { type: 'string', format: 'binary', description: 'MP3, WAV, M4A, AAC, OGG, or WebM audio. File signature is checked.' }, durationSeconds: { type: 'integer', minimum: 1 }, order: { type: 'integer', minimum: 0 } }, description: 'Multipart audio upload. Maximum size is configured with QUESTION_PAPER_AUDIO_MAX_BYTES (default 50 MiB).' },
    AudioReplacementUploadRequest: { type: 'object', required: ['file'], properties: { title: { type: 'string', minLength: 1, maxLength: 200 }, file: { type: 'string', format: 'binary', description: 'MP3, WAV, M4A, AAC, OGG, or WebM audio. File signature is checked.' }, durationSeconds: { type: 'integer', minimum: 1 }, order: { type: 'integer', minimum: 0 } }, description: 'Replace an uploaded audio resource using multipart form data. Maximum size is configured with QUESTION_PAPER_AUDIO_MAX_BYTES (default 50 MiB).' },
    AudioResourceUpdate: { type: 'object', properties: { title: { type: 'string', minLength: 1, maxLength: 200 }, source: { const: 'external_url' }, url: { type: 'string', format: 'uri' }, mimeType: { type: 'string', enum: ['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm'] }, durationSeconds: { type: ['integer', 'null'], minimum: 1 }, order: { type: 'integer', minimum: 0 } }, additionalProperties: false, description: 'JSON metadata update or switch to an external URL. Use multipart/form-data with file to replace with an upload.' },
    AudioResourceOrderRequest: { type: 'object', required: ['resourceIds'], properties: { resourceIds: { type: 'array', items: { $ref: '#/components/schemas/ObjectId' }, uniqueItems: true, description: 'Every resource ID attached to the question paper, exactly once, in display order.' } }, additionalProperties: false },
    CreateExamSessionRequest: { type: 'object', required: ['name', 'program', 'testNumber', 'template'], properties: { name: { type: 'string' }, program: { enum: ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada'] }, testNumber: { enum: [1, 2] }, template: { $ref: '#/components/schemas/ObjectId' }, papers: { type: 'array', items: { $ref: '#/components/schemas/ObjectId' } }, oralExam: { type: 'object', properties: { meetingLink: { type: 'string', format: 'uri' }, scheduledAt: { type: 'string', format: 'date-time' }, totalDurationMinutes: { type: 'integer' } } } } },
    UpdateExamSessionRequest: { type: 'object', properties: { name: { type: 'string' }, papers: { type: 'array', items: { $ref: '#/components/schemas/ObjectId' } }, timezone: { type: 'string' }, oralExam: { type: 'object', additionalProperties: true } }, additionalProperties: false },
    AssignStudentsRequest: { type: 'object', required: ['studentIds'], properties: { studentIds: { type: 'array', items: { $ref: '#/components/schemas/ObjectId' }, minItems: 1 } } },
    ScheduleExamRequest: { type: 'object', required: ['timezone', 'accessOpensAt', 'totalDurationMinutes'], properties: { timezone: { type: 'string' }, accessOpensAt: { type: 'string', format: 'date-time' }, totalDurationMinutes: { type: 'integer', minimum: 1, description: 'Includes breaks. The server adds this many minutes to the start to calculate the end.' }, breakMinutes: { type: 'integer', minimum: 0 } } },
    EnterExamRequest: { type: 'object', required: ['code'], properties: { code: { type: 'string', minLength: 16 } } },
    SaveAnswerRequest: { type: 'object', required: ['subjectCode', 'questionId', 'response'], properties: { subjectCode: { enum: ['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO'] }, questionId: { type: 'string' }, response: {} } },
    SubmitTestimonial: { type: 'object', additionalProperties: false, required: ['content'], properties: { content: { type: 'string', minLength: 1, maxLength: 4000 } } },
    PaperPreview: { type: 'object', additionalProperties: false, required: ['program','subject','testNumber'], properties: {
      program: { enum: ['B1','B2','TCF Canada','TEF Canada'] }, subject: { enum: ['EE','CE'] }, testNumber: { enum: [1,2] },
      difficulty: { enum: ['A1','A2','B1','B2','C1','C2'], description: 'Required for CE' }, prompt: { type: 'string', maxLength: 1200 }
    } },
    GeneratePracticePaper: { type: 'object', additionalProperties: false, required: ['template', 'testNumber', 'subject', 'count', 'durationMinutes'], properties: {
      template: { $ref: '#/components/schemas/ObjectId' }, testNumber: { type: 'integer', enum: [1, 2] }, subject: { enum: ['EE', 'CE'] },
      count: { type: 'integer', minimum: 1, maximum: 40, description: 'At most 6 for EE' }, durationMinutes: { type: 'integer', minimum: 1, maximum: 1440 }, topic: { type: 'string', maxLength: 600 }
    } },
    WritingReview: { type: 'object', additionalProperties: false, required: ['subject'], properties: { subject: { enum: ['EE'] } } },
    ManualGradeRequest: { type: 'object', required: ['subject', 'score'], properties: { subject: { enum: ['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO'] }, score: { type: 'number', minimum: 0, maximum: 200 }, feedback: { type: 'string', maxLength: 4000 }, reviewVersion: { type: 'integer', minimum: 0, description: 'Admin approval of an EE suggestion only. Use the version returned by writing-review.' } } },
    ApiEnvelope: { type: 'object', properties: { success: { type: 'boolean' }, data: {}, error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, details: { type: 'array', items: {} }, requestId: { type: 'string' } } } }, required: ['success'] }
  } }
};

const questionPaperEnvelope = response('Question paper data. Students receive audio only while the existing paper-access rules allow it.');
questionPaperEnvelope.content['application/json'].schema = { $ref: '#/components/schemas/QuestionPaperEnvelope' };
paths['/question-papers/{id}'].get.responses[200] = questionPaperEnvelope;
paths['/question-papers'].get.responses[200] = {
  description: 'Authorized question papers; student records include short-lived playback URLs for uploaded audio.',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/QuestionPaperListEnvelope' } } }
};
for (const path of ['/question-papers', '/question-papers/{id}', '/question-papers/{id}/exercises']) {
  for (const method of ['post', 'patch']) {
    if (paths[path]?.[method]) paths[path][method].responses[201] = questionPaperEnvelope;
    if (paths[path]?.[method]) paths[path][method].responses[200] = questionPaperEnvelope;
  }
}
paths['/question-papers/{id}/audio-resources'].post.responses[201] = {
  description: 'Audio resource metadata; uploaded storage keys are never returned.',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/AudioResourceEnvelope' } } }
};
paths['/question-papers/{id}/audio-resources/{resourceId}'].patch.responses[200] = {
  description: 'Updated audio resource metadata; uploaded storage keys are never returned.',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/AudioResourceEnvelope' } } }
};
paths['/question-papers/{id}/audio-resources/order'].patch.responses[200] = questionPaperEnvelope;
