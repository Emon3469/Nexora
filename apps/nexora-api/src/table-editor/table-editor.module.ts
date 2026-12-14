import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TableEditorService } from './table-editor.service';
import { TableEditorController } from './table-editor.controller';

@Module({
  imports: [AuthModule],
  providers: [TableEditorService],
  controllers: [TableEditorController],
})
export class TableEditorModule {}
