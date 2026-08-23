import { z } from 'zod';

export const IngestPacketSchema = z.object({
  packet: z.string({
    required_error: "Field 'packet' is required"
  }).min(1, "Field 'packet' must not be empty"),
  receiverId: z.string().optional()
});

export const QueryEventsSchema = z.object({
  limit: z.coerce.number().min(1).max(500).default(50),
  offset: z.coerce.number().min(0).default(0),
  messageType: z.enum(['HEARTBEAT', 'ASPECT_UPDATE']).optional()
});
