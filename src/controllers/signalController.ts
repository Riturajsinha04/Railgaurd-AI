import { NextFunction, Request, Response } from 'express';
import { SignalService } from '../services/signalService';
import { QueryEventsSchema } from '../validators';

export class SignalController {
  private signalService: SignalService;

  constructor(signalService = new SignalService()) {
    this.signalService = signalService;
  }

  public getAllSignals = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const signals = await this.signalService.getAllSignals();
      res.status(200).json({
        success: true,
        data: {
          count: signals.length,
          signals
        }
      });
    } catch (err) {
      next(err);
    }
  };

  public getSignalById = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const signalId = String(req.params.signalId);
      const signal = await this.signalService.getSignalById(signalId);

      if (!signal) {
        res.status(404).json({
          success: false,
          error: {
            code: 'SIGNAL_NOT_FOUND',
            message: `Signal with ID '${signalId}' not found`
          }
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: signal
      });
    } catch (err) {
      next(err);
    }
  };

  public getSignalEvents = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const signalId = String(req.params.signalId);
      const parsedQuery = QueryEventsSchema.parse(req.query);

      // Verify signal exists or has recorded history
      const signal = await this.signalService.getSignalById(signalId);
      const { events, total } = await this.signalService.getSignalEvents(signalId, {
        limit: parsedQuery.limit,
        offset: parsedQuery.offset,
        messageType: parsedQuery.messageType
      });

      if (!signal && total === 0) {
        res.status(404).json({
          success: false,
          error: {
            code: 'SIGNAL_NOT_FOUND',
            message: `Signal with ID '${signalId}' not found`
          }
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          signalId,
          total,
          limit: parsedQuery.limit,
          offset: parsedQuery.offset,
          events
        }
      });
    } catch (err) {
      next(err);
    }
  };

  public getSignalStatus = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const signalId = String(req.params.signalId);
      const status = await this.signalService.getSignalStatus(signalId);

      if (!status) {
        res.status(404).json({
          success: false,
          error: {
            code: 'SIGNAL_NOT_FOUND',
            message: `Signal with ID '${signalId}' not found`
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
