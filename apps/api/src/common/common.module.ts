import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service';
import { DocumentNumberingService } from './numbering/document-numbering.service';

@Global()
@Module({
  providers: [AuditService, DocumentNumberingService],
  exports: [AuditService, DocumentNumberingService],
})
export class CommonModule {}
