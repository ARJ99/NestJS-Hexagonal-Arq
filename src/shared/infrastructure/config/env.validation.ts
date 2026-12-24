import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export const PERSISTENCE_DRIVERS = ['prisma', 'memory'] as const;
export type PersistenceDriver = (typeof PERSISTENCE_DRIVERS)[number];

/**
 * The typed shape of the environment this app boots with.
 * @nestjs/config hands us the raw process env; unknown keys are ignored.
 */
export class EnvironmentVariables {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsOptional()
  @IsIn(PERSISTENCE_DRIVERS)
  PERSISTENCE_DRIVER: PersistenceDriver = 'prisma';

  @IsOptional()
  @IsString()
  DATABASE_URL?: string;
}

export function validateEnv(
  raw: Record<string, unknown>,
): EnvironmentVariables {
  const config = plainToInstance(EnvironmentVariables, raw);

  if (config.PERSISTENCE_DRIVER === undefined) {
    config.PERSISTENCE_DRIVER = 'prisma';
  }
  if (config.PORT === undefined) {
    config.PORT = 3000;
  }

  const errors = validateSync(config);

  if (errors.length > 0) {
    const details = errors
      .map((error) => Object.values(error.constraints ?? {}).join(', '))
      .filter(Boolean)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  if (config.PERSISTENCE_DRIVER !== 'memory' && !config.DATABASE_URL) {
    throw new Error(
      'Invalid environment configuration: DATABASE_URL is required when PERSISTENCE_DRIVER is "prisma".',
    );
  }

  return config;
}
