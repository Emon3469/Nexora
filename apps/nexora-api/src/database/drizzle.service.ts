import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema';

export type Database = NeonHttpDatabase<typeof schema>;

@Injectable()
export class DrizzleService {
  public readonly db: Database;

  constructor(config: ConfigService) {
    const connectionString = config.get<string>('DATABASE_URL');
    if (!connectionString) {
      throw new Error(
        'DATABASE_URL is not set. Fill it in apps/nexora-api/.env (see .env.example).',
      );
    }
    // Created in the constructor so `db` is ready before any other provider uses it.
    this.db = drizzle(neon(connectionString), { schema });
  }
}
