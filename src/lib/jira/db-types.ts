type QueryResult = { data: unknown; error: { message: string } | null };

/**
 * Minimal structural type for the admin (service-role) Supabase client.
 *
 * The generated Database types do not include the Jira tables, so the admin
 * client is cast to this shape inside server-only modules. Every call is still
 * executed by the real client with service-role privileges.
 */
export type LooseQuery = {
  select: (columns?: string) => LooseQuery;
  insert: (values: unknown) => LooseQuery;
  update: (values: unknown) => LooseQuery;
  upsert: (values: unknown, options?: { onConflict?: string }) => LooseQuery;
  delete: () => LooseQuery;
  eq: (column: string, value: unknown) => LooseQuery;
  neq: (column: string, value: unknown) => LooseQuery;
  in: (column: string, values: unknown[]) => LooseQuery;
  is: (column: string, value: unknown) => LooseQuery;
  lte: (column: string, value: unknown) => LooseQuery;
  gte: (column: string, value: unknown) => LooseQuery;
  order: (column: string, options?: { ascending?: boolean }) => LooseQuery;
  limit: (count: number) => LooseQuery;
  maybeSingle: () => Promise<QueryResult>;
  single: () => Promise<QueryResult>;
  then: <T = QueryResult>(
    resolve: (value: QueryResult) => T,
    reject?: (reason: unknown) => unknown,
  ) => Promise<T>;
};

export type LooseDb = {
  from: (table: string) => LooseQuery;
};
