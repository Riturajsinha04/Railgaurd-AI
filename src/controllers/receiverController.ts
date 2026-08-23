import { NextFunction, Request, Response } from 'express';
import { ReceiverService } from '../services/receiverService';

export class ReceiverController {
  private receiverService: ReceiverService;

  constructor(receiverService = new ReceiverService()) {
    this.receiverService = receiverService;
  }

  public getAllReceivers = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const receivers = await this.receiverService.getAllReceivers();
      res.status(200).json({
        success: true,
        data: {
          count: receivers.length,
          receivers
        }
      });
    } catch (err) {
      next(err);
    }
  };

  public getReceiverById = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const receiverId = String(req.params.receiverId);
      const receiver = await this.receiverService.getReceiverById(receiverId);

      if (!receiver) {
        res.status(404).json({
          success: false,
          error: {
            code: 'RECEIVER_NOT_FOUND',
            message: `Receiver with ID '${receiverId}' not found`
          }
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: receiver
      });
    } catch (err) {
      next(err);
    }
  };

  public getReceiverStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const receiverId = String(req.params.receiverId);
      const status = await this.receiverService.getReceiverStatus(receiverId);

      if (!status) {
        res.status(404).json({
          success: false,
          error: {
            code: 'RECEIVER_NOT_FOUND',
            message: `Receiver with ID '${receiverId}' not found`
          }
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: status
      });
    } catch (err) {
      next(err);
    }
  };
}
