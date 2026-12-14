import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OrgRoleGuard } from './guards/org-role.guard';
import { UsersModule } from '../Users/users.module';

@Module({
  imports: [JwtModule.register({}), UsersModule],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, OrgRoleGuard],
  // JwtModule is re-exported so every module importing AuthModule can use JwtAuthGuard.
  exports: [AuthService, JwtAuthGuard, OrgRoleGuard, JwtModule],
})
export class AuthModule {}
