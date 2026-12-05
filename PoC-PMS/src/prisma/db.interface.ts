export interface IDbPool {
  query<T extends object = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: T[] }>;
}

export interface IPrismaService {
  pool: IDbPool;
}
