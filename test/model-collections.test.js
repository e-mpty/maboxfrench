import { describe, expect, it } from 'vitest';
import { AdmissionRequest, Batch, Enrollment, FinancialRecord } from '../src/models/institute.js';
import { AuditLog } from '../src/models/audit-log.js';
import { Syllabus, Resource } from '../src/models/learning.js';
import { ExamAccessCode, ExamAttempt, ExamResult, ExamSession, QuestionPaper, TestTemplate } from '../src/models/exam.js';

describe('MongoDB collection names', () => {
  it('uses the specified snake_case collections in maboxfrench', () => {
    expect({
      admissionRequests: AdmissionRequest.collection.name,
      batches: Batch.collection.name,
      enrollments: Enrollment.collection.name,
      financialRecords: FinancialRecord.collection.name,
      auditLogs: AuditLog.collection.name,
      syllabus: Syllabus.collection.name,
      resources: Resource.collection.name,
      templates: TestTemplate.collection.name,
      papers: QuestionPaper.collection.name,
      sessions: ExamSession.collection.name,
      accessCodes: ExamAccessCode.collection.name,
      attempts: ExamAttempt.collection.name,
      results: ExamResult.collection.name
    }).toEqual({
      admissionRequests: 'admission_requests', batches: 'batches', enrollments: 'enrollments',
      financialRecords: 'financial_records', auditLogs: 'audit_logs', syllabus: 'syllabus',
      resources: 'resources', templates: 'test_templates', papers: 'question_papers',
      sessions: 'exam_sessions', accessCodes: 'exam_access_codes', attempts: 'exam_attempts', results: 'exam_results'
    });
  });
});
