import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { JwtPayload } from '@nexora/types';
import type { AppRequest } from '../../common/request.types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload => {
    const request = ctx.switchToHttp().getRequest<AppRequest>();
    return request.user as JwtPayload;
  },
);
