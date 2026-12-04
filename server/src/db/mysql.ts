import mysql, {
  type Pool,
  type RowDataPacket,
  type ResultSetHeader,
} from "mysql2/promise";

export type SqlPrimitive = string | number | boolean | Date | null;

let pool: Pool | undefined;

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL || "mysql://root:@localhost:3307/nexgym";
}

export function shouldAllowPublicKeyRetrieval(dbUrl: string): boolean {
  try {
    const parsed = new URL(dbUrl);
    const param = parsed.searchParams.get("allowPublicKeyRetrieval");
    if (param !== null) {
      return param === "true" || param === "1";
    }
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

export function getPool(): Pool {
  if (!pool) {
    const uri = getDatabaseUrl();
    pool = mysql.createPool({
      uri,
      allowPublicKeyRetrieval: shouldAllowPublicKeyRetrieval(uri),
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: "+05:30",
      dateStrings: true,
    });
  }
  return pool;
}

export async function query<T extends RowDataPacket[]>(
  sql: string,
  params: SqlPrimitive[] = []
): Promise<T> {
  const [rows] = await getPool().query<T>(sql, params);
  return rows;
}

export async function execute(
  sql: string,
  params: SqlPrimitive[] = []
): Promise<ResultSetHeader> {
  const [result] = await getPool().execute<ResultSetHeader>(sql, params);
  return result;
}
