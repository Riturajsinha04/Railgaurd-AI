import { PoolClient } from 'pg';
import { DatabaseManager } from '../db/database';
import { SignalAspect, SignalRecord, SignalStatus } from '../types';

interface SignalDbRow {
  signal_id: string;
  current_aspect: string;
  last_packet_id: string | number;
  last_seen: string | Date;
  status: string;
  last_aspect_change: string | Date;
  created_at: string | Date;
  updated_at: string | Date;
}

function toIsoString(val: string | Date): string {
  if (val instanceof Date) {
    return val.toISOString();
  }
  return new Date(val).toISOString();
}

function mapRowToSignal(row: SignalDbRow): SignalRecord {
  return {
    signalId: row.signal_id,
    currentAspect: row.current_aspect as SignalAspect,
    lastPacketId: Number(row.last_packet_id),
    lastSeen: toIsoString(row.last_seen),
    status: row.status as SignalStatus,
    lastAspectChange: toIsoString(row.last_aspect_change),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

export class SignalRepository {
  private get db(): DatabaseManager {
    return DatabaseManager.getInstance();
  }

  public async findById(signalId: string, client?: PoolClient): Promise<SignalRecord | null> {
    const res = await this.db.query<SignalDbRow>(
      'SELECT * FROM signals WHERE signal_id = $1',
      [signalId],
      client
    );
    return res.rows[0] ? mapRowToSignal(res.rows[0]) : null;
  }

  /**
   * Serializes packet ordering decisions for one physical signal for the
   * duration of the surrounding transaction. An advisory lock also works
   * before the signal's first row exists, unlike SELECT ... FOR UPDATE.
   */
  public async lockForPacketProcessing(signalId: string, client: PoolClient): Promise<void> {
    await this.db.query(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      [signalId],
      client
    );
  }

  public async findAll(client?: PoolClient): Promise<SignalRecord[]> {
    const res = await this.db.query<SignalDbRow>(
      'SELECT * FROM signals ORDER BY signal_id ASC',
      [],
      client
    );
    return res.rows.map(mapRowToSignal);
  }

  public async upsert(
    data: {
      signalId: string;
      currentAspect: SignalAspect;
      lastPacketId: number;
      lastSeen: string;
      status: SignalStatus;
      lastAspectChange?: string;
    },
    client?: PoolClient
  ): Promise<SignalRecord> {
    const now = new Date().toISOString();
    const lastAspectChange = data.lastAspectChange || now;

    const sql = `
      INSERT INTO signals (
        signal_id,
        current_aspect,
        last_packet_id,
        last_seen,
        status,
        last_aspect_change,
        created_at,
        updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
      ON CONFLICT (signal_id) DO UPDATE SET
        current_aspect = EXCLUDED.current_aspect,
        last_packet_id = EXCLUDED.last_packet_id,
        last_seen = EXCLUDED.last_seen,
        status = EXCLUDED.status,
        last_aspect_change = EXCLUDED.last_aspect_change,
        updated_at = EXCLUDED.updated_at
      RETURNING *;
    `;

    const res = await this.db.query<SignalDbRow>(
      sql,
      [
        data.signalId,
        data.currentAspect,
        data.lastPacketId,
        data.lastSeen,
        data.status,
        lastAspectChange,
        now
      ],
      client
    );

    return mapRowToSignal(res.rows[0]);
  }

  public async countTotal(client?: PoolClient): Promise<number> {
    const res = await this.db.query<{ count: string | number }>(
      'SELECT COUNT(*) as count FROM signals',
      [],
      client
    );
    return Number(res.rows[0]?.count ?? 0);
  }

  public async countActive(timeoutSeconds: number, client?: PoolClient): Promise<number> {
    const cutoff = new Date(Date.now() - timeoutSeconds * 1000).toISOString();
    const res = await this.db.query<{ count: string | number }>(
      'SELECT COUNT(*) as count FROM signals WHERE last_seen >= $1',
      [cutoff],
      client
    );
    return Number(res.rows[0]?.count ?? 0);
  }

  public async updateStatusesBasedOnTimeout(timeoutSeconds: number, client?: PoolClient): Promise<void> {
    const cutoff = new Date(Date.now() - timeoutSeconds * 1000).toISOString();
    const now = new Date().toISOString();

    await this.db.query(
      `
      UPDATE signals
      SET status = 'OFFLINE', updated_at = $1
      WHERE last_seen < $2 AND status != 'OFFLINE'
      `,
      [now, cutoff],
      client
    );
  }
}
