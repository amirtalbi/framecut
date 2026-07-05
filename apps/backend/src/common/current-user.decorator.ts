import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface AuthenticatedRequest {
  user?: { email: string; sub: string };
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): { email: string; sub: string } | undefined => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.user;
  },
);