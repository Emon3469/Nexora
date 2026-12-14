import { Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { StorageController } from './storage.controller';
import { ProjectStorageController } from './project-storage.controller';
import { AuthModule } from '../auth/auth.module';
import { ProjectKeyGuard } from '../project-api/project-key.guard';

@Module({
  imports: [AuthModule],
  providers: [StorageService, ProjectKeyGuard],
  controllers: [StorageController, ProjectStorageController],
})
export class StorageModule {}
