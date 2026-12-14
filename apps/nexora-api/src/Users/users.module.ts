import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UsersService } from './users.service';
import { InviteService } from './invite.service';
import { UsersController } from './users.controller';

@Module({
  imports: [JwtModule.register({})],
  providers: [UsersService, InviteService],
  controllers: [UsersController],
  exports: [InviteService],
})
export class UsersModule {}
