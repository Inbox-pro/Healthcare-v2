import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { RbacModule } from '../rbac/rbac.module';
import { MulterModule } from '@nestjs/platform-express';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [
    DatabaseModule,
    RbacModule,
    MulterModule.register({
      limits: {
        fileSize: 15 * 1024 * 1024, // 15 MB max per file
        files: 5,                   // Maximum 5 files
        fields: 20,                 // Maximum 20 non-file fields
        fieldNameSize: 100,         // Maximum field name length
      },
    }),
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}

