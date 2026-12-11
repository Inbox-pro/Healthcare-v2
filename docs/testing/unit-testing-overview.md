# Inbox Health HMS — Unit Testing Overview

This document provides a guide to the backend unit testing architecture of the Inbox Health HMS.

## Overview

The backend unit testing suite is located in the dedicated root folder [`unit-tests/`](../../unit-tests/README.md).

- **Total Test Suites:** 34 test suites covering Controllers, Services, Guards, Filters, Interceptors, Pipes, and Utility classes.
- **Mocking Strategy:** Uses centralized in-memory Prisma mocks (`test-mocks.ts`), ensuring unit tests never connect to or mutate live database data.
- **Endpoints Covered:** All 251 discovered API endpoints.

## Execution

Run all unit tests with Jest from the project root:

```bash
# Run all unit test suites in-band
npm run test:unit

# Run with watch mode
npm run test:unit:watch

# Run with code coverage reporting
npm run test:unit:cov
```

## Detailed Documentation
- [Unit Testing Architecture & Report](../../unit-tests/UNIT-TESTING-REPORT.md)
- [Complete 251-Endpoint API Checklist](../../unit-tests/API-CHECKLIST.md)

