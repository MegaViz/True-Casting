// Deterministic environment for tests. No real database or email provider is used.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
process.env.JWT_ACCESS_SECRET =
  "test-access-secret-test-access-secret-0123456789";
process.env.CORS_ALLOWED_ORIGINS = "http://localhost:3000";
process.env.FRONTEND_URL = "http://localhost:3000";
process.env.EMAIL_VERIFICATION_REQUIRED = "true";
