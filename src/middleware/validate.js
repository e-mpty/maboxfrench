import { HttpError } from '../utils/http-error.js';

export const validate = schema => (req, res, next) => {
  const parsed = schema.safeParse({ body: req.body, params: req.params, query: req.query });
  if (!parsed.success) return next(new HttpError(422, 'VALIDATION_ERROR', 'Request validation failed', parsed.error.issues));
  req.validated = parsed.data;
  next();
};
