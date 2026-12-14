import { Module } from '@nestjs/common';
import { SqlEditorService } from './sql-editor.service';
import { SqlEditorController } from './sql-editor.controller';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  providers: [SqlEditorService],
  controllers: [SqlEditorController],
})
export class SqlEditorModule {}
