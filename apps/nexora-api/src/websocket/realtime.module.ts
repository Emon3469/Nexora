import { Module } from '@nestjs/common';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimeService } from './realtime.service';
import { RealtimeController } from './realtime.controller';
import { TriggerService } from './trigger.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule], // provides JwtService (re-exported) and the guards
  providers: [RealtimeGateway, RealtimeService, TriggerService],
  controllers: [RealtimeController],
})
export class RealtimeModule {}
