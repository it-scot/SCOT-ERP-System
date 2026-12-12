import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';

/** Route params (cuid, seal numbers, document ids). */
const PARAM_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;

@Injectable()
export class ParamConstraintInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<{
      params?: Record<string, unknown>;
    }>();
    const params = request.params ?? {};
    for (const [key, value] of Object.entries(params)) {
      if (typeof value !== 'string' || !PARAM_PATTERN.test(value)) {
        throw new BadRequestException(`Invalid ${key}`);
      }
    }
    return next.handle();
  }
}
