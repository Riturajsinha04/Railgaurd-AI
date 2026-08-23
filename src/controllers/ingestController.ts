import { NextFunction, Request, Response } from 'express';
import { SignalService } from '../services/signalService';
import { IngestPacketSchema } from '../validators';

export class IngestController {
  private signalService: SignalService;

  constructor(signalService = new SignalService()) {
    this.signalService = signalService;
  }

  public ingestPacket = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      // Allow either { packet: "..." } or { rawPacket: "..." } for maximum compatibility
      const rawPayload = req.body?.packet || req.body?.rawPacket;
      
      // Validate schema
      const parsed = IngestPacketSchema.parse({
        packet: rawPayload,
        receiverId: req.body?.receiverId || req.header('x-receiver-id')
      });

      const receiverId = parsed.receiverId || req.header('x-receiver-id') || 'RX_DEFAULT';
      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || null;

      const result = await this.signalService.ingestPacket({
        rawPacket: parsed.packet,
        receiverId,
        ipAddress
      });

      res.status(200).json({
        success: true,
        data: result
      });
    } catch (err) {
      next(err);
    }
  };
}
