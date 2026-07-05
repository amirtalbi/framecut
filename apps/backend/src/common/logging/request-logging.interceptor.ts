import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

interface HttpRequestLike {
  method: string;
  originalUrl?: string;
  url: string;
  user?: { sub?: string };
}

interface HttpResponseLike {
  statusCode: number;
}

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const startedAt = Date.now();
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<HttpRequestLike>();
    const response = httpContext.getResponse<HttpResponseLike>();

    return next.handle().pipe(
      tap({
        next: () => this.logRequest(request, response, startedAt),
        error: () => this.logRequest(request, response, startedAt),
      }),
    );
  }

  private logRequest(request: HttpRequestLike, response: HttpResponseLike, startedAt: number): void {
    const durationMs = Date.now() - startedAt;
    const line = {
      level: 'log',
      type: 'http_request',
      method: request.method,
      path: request.originalUrl ?? request.url,
      statusCode: response.statusCode,
      durationMs,
      userId: request.user?.sub,
      timestamp: new Date().toISOString(),
    };
    process.stdout.write(`${JSON.stringify(line)}\n`);
  }
}
