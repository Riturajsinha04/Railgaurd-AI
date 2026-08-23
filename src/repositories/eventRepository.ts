import { PoolClient } from 'pg';
import { DatabaseManager } from '../db/database';
import { PacketProcessingStatus, SignalAspect, SignalEventRecord } from '../types';

interface EventDbRow {
  id: string | number;
  signal_id: string;
  receiver_id: string;
  packet_id: string | number;
  aspect: string;
  message_type: string;
  raw_packet: string;
  crc_received: string;
  crc_calculated: string;
  is_valid: boolean | number;
  validation_error: string | null;
  processing_status: string;
  received_at: string | Date;
}

function toIsoString(val: string | Date): string {
  if (val instanceof Date) {
    return val.toISOString();
  }
  return new Date(val).toISOString();
}

function mapRowToEvent(row: EventDbRow): SignalEventRecord {
  return {
    id: Number(row.id),
    signalId: row.signal_id,
    receiverId: row.receiver_id,
    packetId: Number(row.packet_id),
    aspect: row.aspect as SignalAspect,
    messageType: row.message_type as any,
    rawPacket: row.raw_packet,
    crcReceived: row.crc_received,
    crcCalculated: row.crc_calculated,
    isValid: row.is_valid === true || row.is_valid === 1,
    validationError: row.validation_error,
    processingStatus: row.processing_status as PacketProcessingStatus,
    receivedAt: toIsoString(row.received_at)
  };
}

export class EventRepository {
  private get db(): DatabaseManager {
    return DatabaseManager.getInstance();
  }

  public async create(
    data: {
      signalId: string;
      receiverId: string;
      packetId: number;
      aspect: string;
      messageType: string;
      rawPacket: string;
      crcReceived: string;
      crcCalculated: string;
      isValid: boolean;
      validationError?: string | null;
      processingStatus: PacketProcessingStatus;
      receivedAt?: string;
    },
    client?: PoolClient
  ): Promise<SignalEventRecord> {
    const receivedAt = data.receivedAt || new Date().toISOString();

    const sql = `
      INSERT INTO signal_events (
        signal_id,
        receiver_id,
        packet_id,
        aspect,
        message_type,
        raw_packet,
        crc_received,
        crc_calculated,
        is_valid,
        validation_error,
        processing_status,
        received_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *;
    `;

    const res = await this.db.query<EventDbRow>(
      sql,
      [
        data.signalId,
        data.receiverId,
        data.packetId,
        data.aspect,
        data.messageType,
        data.rawPacket,
        data.crcReceived,
        data.crcCalculated,
        data.isValid,
        data.validationError ?? null,
        data.processingStatus,
        receivedAt
      ],
      client
    );

    return mapRowToEvent(res.rows[0]);
  }

  public async findBySignalId(
    signalId: string,
    options: { limit?: number; offset?: number; messageType?: string } = {},
    client?: PoolClient
  ): Promise<{ events: SignalEventRecord[]; total: number }> {
    const limit = Math.min(Math.max(options.limit || 50, 1), 500);
    const offset = Math.max(options.offset || 0, 0);

    let countSql = 'SELECT COUNT(*) as count FROM signal_events WHERE signal_id = $1';
    let querySql = 'SELECT * FROM signal_events WHERE signal_id = $1';
    const params: any[] = [signalId];

    if (options.messageType) {
      countSql += ' AND message_type = $2';
      querySql += ' AND message_type = $2';
      params.push(options.messageType);
    }

    const countRes = await this.db.query<{ count: string | number }>(countSql, params, client);
    const total = Number(countRes.rows[0]?.count ?? 0);

    const queryParams = [...params, limit, offset];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;
    querySql += ` ORDER BY received_at DESC, id DESC LIMIT $${limitIdx} OFFSET $${offsetIdx}`;

    const queryRes = await this.db.query<EventDbRow>(querySql, queryParams, client);

    return {
      events: queryRes.rows.map(mapRowToEvent),
      total
    };
  }

  public async findByReceiverId(
    receiverId: string,
    options: { limit?: number; offset?: number } = {},
    client?: PoolClient
  ): Promise<{ events: SignalEventRecord[]; total: number }> {
    const limit = Math.min(Math.max(options.limit || 50, 1), 500);
    const offset = Math.max(options.offset || 0, 0);

    const countRes = await this.db.query<{ count: string | number }>(
      'SELECT COUNT(*) as count FROM signal_events WHERE receiver_id = $1',
      [receiverId],
      client
    );
    const total = Number(countRes.rows[0]?.count ?? 0);

    const queryRes = await this.db.query<EventDbRow>(
      'SELECT * FROM signal_events WHERE receiver_id = $1 ORDER BY received_at DESC, id DESC LIMIT $2 OFFSET $3',
      [receiverId, limit, offset],
      client
    );

    return {
      events: queryRes.rows.map(mapRowToEvent),
      total
    };
  }

  public async countTotal(client?: PoolClient): Promise<number> {
    const res = await this.db.query<{ count: string | number }>(
      'SELECT COUNT(*) as count FROM signal_events',
      [],
      client
    );
    return Number(res.rows[0]?.count ?? 0);
  }

  public async findLatestBySignalId(signalId: string, client?: PoolClient): Promise<SignalEventRecord | null> {
    const res = await this.db.query<EventDbRow>(
      'SELECT * FROM signal_events WHERE signal_id = $1 ORDER BY received_at DESC, id DESC LIMIT 1',
      [signalId],
      client
    );
    return res.rows[0] ? mapRowToEvent(res.rows[0]) : null;
  }
}
