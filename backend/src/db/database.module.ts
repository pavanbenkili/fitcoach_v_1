import { Global, Module } from '@nestjs/common';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ENTITIES } from './entities';
import { USE_POSTGRES } from './db-types';

/**
 * Two modes, chosen by DATABASE_URL:
 *  - postgres://user:pass@host:5432/dbname  -> PostgreSQL (recommended for production)
 *  - anything else (default "fitcoach.db")  -> SQLite file via sql.js (zero setup, dev only)
 *
 * `synchronize: true` creates/updates tables automatically. Handy while the app changes often;
 * once the schema is stable set DB_SYNC=false and use TypeORM migrations.
 * For a managed Postgres that requires TLS (Neon, Supabase, RDS with force_ssl) set DB_SSL=true.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: (): TypeOrmModuleOptions => {
        const synchronize = process.env.DB_SYNC !== 'false';
        if (USE_POSTGRES) {
          return {
            type: 'postgres',
            url: process.env.DATABASE_URL,
            ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
            entities: ENTITIES,
            synchronize,
          };
        }
        const file = (process.env.DATABASE_URL || 'fitcoach.db').replace(/^file:/, '');
        return {
          type: 'sqljs',
          location: file,
          autoSave: true,
          entities: ENTITIES,
          synchronize,
        };
      },
    }),
    TypeOrmModule.forFeature(ENTITIES),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
