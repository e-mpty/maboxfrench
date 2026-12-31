import { Router } from 'express';
import { authenticateRequest } from '../../middleware/authenticate.js';
import templates from './templates.js';
import papers from './papers.js';
import sessions from './sessions.js';
import attempts from './attempts.js';
import assistance from './assistance.js';

export const examsRouter = Router();
examsRouter.use(authenticateRequest);
examsRouter.use(templates, papers, sessions, attempts, assistance);
