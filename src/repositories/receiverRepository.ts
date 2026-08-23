import { PoolClient } from 'pg';
import { DatabaseManager } from '../db/database';
import { ReceiverRecord, ReceiverStatus } from '../types';

interface ReceiverDbRow {
  receiver_id: string;
  name: string;
  last_seen: string | Date;
  status: string;
  ip_address: string | null;
  api_key_hash: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

function toIsoString(val: string | Date): string {
  if (val instanceof Date) {
    return val.toISOString();
  }
  return new Date(val).toISOString();
}

function mapRowToReceiver(row: ReceiverDbRow): ReceiverRecord {
  return {
    receiverId: row.receiver_id,
    name: row.name,
    lastSeen: toIsoString(row.last_seen),
    status: row.status as ReceiverStatus,
    ipAddress: row.ip_address,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

export class ReceiverRepository {
  private get db(): DatabaseManager {
    return DatabaseManager.getInstance();
  }

  public async findById(receiverId: string, client?: PoolClient): Promise<ReceiverRecord | null> {
    const res = await this.db.query<ReceiverDbRow>(
      'SELECT * FROM receivers WHERE receiver_id = $1',
      [receiverId],
      client
    );
    return res.rows[0] ? mapRowToReceiver(res.rows[0]) : null;
  }

  public async findAll(client?: PoolClient): Promise<ReceiverRecord[]> {
    const res = await this.db.query<ReceiverDbRow>(
      'SELECT * FROM receivers ORDER BY receiver_id ASC',
      [],
      client
    );
    return res.rows.map(mapRowToReceiver);
  }

  public async upsert(
    data: {
      receiverId: string;
      name?: string;
      lastSeen: string;
      status: ReceiverStatus;
      ipAddress?: string | null;
      apiKeyHash?: string | null;
    },
    client?: PoolClient
  ): Promise<ReceiverRecord> {
    const now = new Date().toISOString();
    const name = data.name || `Receiver ${data.receiverId}`;

    const sql = `
      INSERT INTO receivers (
        receiver_id,
        name,
        last_seen,
        status,
        ip_address,
        api_key_hash,
        created_at,
        updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
      ON CONFLICT (receiver_id) DO UPDATE SET
        name = COALESCE(EXCLUDED.name, receivers.name),
        last_seen = EXCLUDED.last_seen,
        status = EXCLUDED.status,
        ip_address = COALESCE(EXCLUDED.ip_address, receivers.ip_address),
        updated_at = EXCLUDED.updated_at
      RETURNING *;
    `;

    const res = await this.db.query<ReceiverDbRow>(
      sql,
      [
        data.receiverId,
        name,
        data.lastSeen,
        data.status,
        data.ipAddress ?? null,
        data.apiKeyHash ?? null,
        now
      ],
      client
    );

    return mapRowToReceiver(res.rows[0]);
  }

  public async countTotal(client?: PoolClient): Promise<number> {
    const res = await this.db.query<{ count: string | number }>(
      'SELECT COUNT(*) as count FROM receivers',
      [],
      client
    );
    return Number(res.rows[0]?.count ?? 0);
  }

  public async countActive(timeoutSeconds: number, client?: PoolClient): Promise<number> {
    const cutoff = new Date(Date.now() - timeoutSeconds * 1000).toISOString();
    const res = await this.db.query<{ count: string | number }>(
      'SELECT COUNT(*) as count FROM receivers WHERE last_seen >= $1',
      [cutoff],
      client
    );
    return Number(res.rows[0]?.count ?? 0);
  }
}
