import { Module, type DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuditController } from './audit/audit.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { BACKUP_DIR, BackupService, DEFAULT_BACKUP_DIR } from './backup/backup.service.js';
import { CompanyController } from './companies/company.controller.js';
import { MembersController } from './companies/members.controller.js';
import { MembersService } from './companies/members.service.js';
import { ContactsService } from './contacts/contacts.service.js';
import { DbModule } from './db/db.module.js';
import { HealthController } from './health.controller.js';
import { OverviewController } from './overview/overview.controller.js';
import { OverviewService } from './overview/overview.service.js';
import { PushController } from './push/push.controller.js';
import { PushService } from './push/push.service.js';
import { MANIFESTS, type ModuleManifest } from './registry/manifest.js';
import { RegistryController } from './registry/registry.controller.js';
import { RegistryService } from './registry/registry.service.js';
import { JobsController } from './scheduler/jobs.controller.js';
import { SchedulerService } from './scheduler/scheduler.service.js';

@Module({
  imports: [DbModule],
  controllers: [
    HealthController, AuthController, MembersController, CompanyController, RegistryController, AuditController, OverviewController,
    JobsController, PushController,
  ],
  providers: [
    AuthService, MembersService, ContactsService, RegistryService, BackupService, SchedulerService, OverviewService, PushService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: BACKUP_DIR, useValue: DEFAULT_BACKUP_DIR },
  ],
  exports: [AuthService, ContactsService],
})
export class CoreModule {
  /** Core modulları import etmir, siyahı `app.module.ts`-dən gəlir. */
  static with(manifests: ModuleManifest[]): DynamicModule {
    return { module: CoreModule, global: true, providers: [{ provide: MANIFESTS, useValue: manifests }] };
  }
}
