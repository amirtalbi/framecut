import Joi from 'joi';

export interface AppConfig {
  nodeEnv: string;
  frontendUrl: string;
  jwtAccessExpires: string;
  jwtAccessSecret: string;
  jwtRefreshExpires: string;
  jwtRefreshSecret: string;
  minioBucket: string;
  minioEndpoint: string;
  minioPort: number;
  minioSecretKey: string;
  minioAccessKey: string;
  minioUseSsl: boolean;
  redisUrl: string;
  smtpHost: string;
  smtpPass: string;
  smtpPort: number;
  smtpUser: string;
  smtpFrom: string;
  retentionDays: number;
}

export const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  FRONTEND_URL: Joi.string().uri().required(),
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES: Joi.string().default('7d'),
  DATABASE_URL: Joi.string().uri().required(),
  REDIS_URL: Joi.string().uri().required(),
  MINIO_ENDPOINT: Joi.string().required(),
  MINIO_PORT: Joi.number().integer().required(),
  MINIO_USE_SSL: Joi.boolean().truthy('true').falsy('false').default(false),
  MINIO_ACCESS_KEY: Joi.string().required(),
  MINIO_SECRET_KEY: Joi.string().required(),
  MINIO_BUCKET: Joi.string().required(),
  SMTP_HOST: Joi.string().allow('').default(''),
  SMTP_PORT: Joi.number().integer().default(587),
  SMTP_USER: Joi.string().allow('').default(''),
  SMTP_PASS: Joi.string().allow('').default(''),
  SMTP_FROM: Joi.string().allow('').default('noreply@localhost'),
  RETENTION_DAYS: Joi.number().integer().min(1).default(30),
});

export function appConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const minioUseSsl = (process.env.MINIO_USE_SSL ?? 'false') === 'true';
  if (nodeEnv === 'production' && !minioUseSsl) {
    throw new Error('MINIO_USE_SSL must be true in production');
  }

  return {
    nodeEnv,
    frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES ?? '15m',
    jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? '',
    jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES ?? '7d',
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? '',
    minioBucket: process.env.MINIO_BUCKET ?? 'framecut-videos',
    minioEndpoint: process.env.MINIO_ENDPOINT ?? 'localhost',
    minioPort: Number(process.env.MINIO_PORT ?? '9000'),
    minioSecretKey: process.env.MINIO_SECRET_KEY ?? '',
    minioAccessKey: process.env.MINIO_ACCESS_KEY ?? '',
    minioUseSsl,
    redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
    smtpHost: process.env.SMTP_HOST ?? '',
    smtpPass: process.env.SMTP_PASS ?? '',
    smtpPort: Number(process.env.SMTP_PORT ?? '587'),
    smtpUser: process.env.SMTP_USER ?? '',
    smtpFrom: process.env.SMTP_FROM ?? 'noreply@localhost',
    retentionDays: Number(process.env.RETENTION_DAYS ?? '30'),
  };
}