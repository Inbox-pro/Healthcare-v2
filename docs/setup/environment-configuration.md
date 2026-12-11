# Inbox Health HMS — Environment Configuration Specification

This document details all environment variables used across the Inbox Health HMS full-stack application.

## Core Variables

| Variable | Description | Default / Example | Required |
|---|---|---|:---:|
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`) | `development` | Yes |
| `PORT` | NestJS backend HTTP listening port | `5000` | Yes |
| `FRONTEND_URL` | Frontend URL for CORS origin validation | `http://localhost:3000` | Yes |
| `CORS_ORIGIN` | Allowed origin for CORS headers | `http://localhost:3000` | Yes |

## Database Connections

| Variable | Description | Example | Required |
|---|---|---|:---:|
| `DATABASE_URL` | PostgreSQL connection string for Prisma ORM | `postgresql://postgres:pwd@localhost:5432/inbox_health_hms?schema=public` | Yes |
| `POSTGRES_USER` | PostgreSQL user account | `postgres` | Yes |
| `POSTGRES_PASSWORD` | PostgreSQL user password | `your_secure_password` | Yes |
| `POSTGRES_DB` | PostgreSQL database name | `inbox_health_hms` | Yes |
| `MONGODB_URI` | MongoDB connection URI for auxiliary collections | `mongodb://localhost:27017/inbox_health_hms` | Yes |

## Authentication & Security

| Variable | Description | Default / Notes | Required |
|---|---|---|:---:|
| `JWT_ACCESS_SECRET` | Secret key used to sign JWT access tokens | 32+ character high-entropy string | Yes |
| `JWT_ACCESS_EXPIRES` | Lifespan of JWT access tokens | `15m` | Yes |
| `JWT_REFRESH_SECRET` | Secret key used to sign JWT refresh tokens | 32+ character high-entropy string | Yes |
| `JWT_REFRESH_EXPIRES` | Lifespan of JWT refresh tokens | `7d` | Yes |
| `BOOTSTRAP_TOKEN` | Header token required for initial super admin bootstrap | Generated base64 string | Production |

## Outbound Email (SMTP)

| Variable | Description | Example | Required |
|---|---|---|:---:|
| `SMTP_HOST` | SMTP server host | `smtp.mailgun.org` | No |
| `SMTP_PORT` | SMTP port (`587` or `465`) | `587` | No |
| `SMTP_USER` | SMTP username | `postmaster@your-domain.com` | No |
| `SMTP_PASS` | SMTP password | `secure_smtp_pass` | No |
| `SMTP_FROM` | Sender email address and name | `Inbox Health <security@inboxhealth.org>` | No |

