import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, types } from 'pg';
import { db } from './db.js';

// S1: numeric/decimal → number instead of string
types.setTypeParser(1700, (val: string) => parseFloat(val));
// S2: date → 'YYYY-MM-DD' string instead of JS Date (which shifts timezone)
types.setTypeParser(1082, (val: string) => val);

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly db = db;
  readonly pool: Pool;

  constructor() {
    // client_encoding sent as a startup parameter — prevents WIN1252 default on Windows
    this.pool = new Pool({ connectionString: process.env['DATABASE_URL'], client_encoding: 'UTF8' } as any);
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
