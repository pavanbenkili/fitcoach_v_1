/** True when DATABASE_URL points at PostgreSQL (postgres://... or postgresql://...). */
export const USE_POSTGRES = /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL || '');

// Column type for date/time fields: SQLite calls it "datetime", PostgreSQL "timestamptz".
export const DATE_TYPE = (USE_POSTGRES ? 'timestamptz' : 'datetime') as 'datetime';
