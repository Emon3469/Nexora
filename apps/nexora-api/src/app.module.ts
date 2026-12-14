import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ObserveModule } from './observe';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DbModule } from './database/db.module';
import { MailModule } from './mail/mail.module';
import { AuthModule } from './auth/auth.module';
import { OrgsModule } from './organizations/orgs.module';
import { UsersModule } from './Users/users.module';
import { ProjectsModule } from './projects/projects.module';
import { TableEditorModule } from './table-editor/table-editor.module';
import { ProjectApiModule } from './project-api/project-api.module';
import { SqlEditorModule } from './sql-editor/sql-editor.module';
import { RealtimeModule } from './websocket/realtime.module';
import { StorageModule } from './storage/storage.module';
import { ProjectAuthModule } from './project-auth/project-auth.module';

@Module({
  imports: [
    // Must stay first so it can shut down last and flush telemetry.
    ObserveModule.forRoot({ serviceId: 'nexora-api' }),
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
    }),
    DbModule,
    MailModule,
    AuthModule,
    OrgsModule,
    UsersModule,
    ProjectsModule,
    TableEditorModule,
    ProjectApiModule,
    SqlEditorModule,
    RealtimeModule,
    StorageModule,
    ProjectAuthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
