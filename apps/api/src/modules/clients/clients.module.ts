import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module.js';
import { ClientsController } from './api/clients.controller.js';
import { ProjectsService } from './service/projects.service.js';

@Module({ imports: [FinanceModule], controllers: [ClientsController], providers: [ProjectsService] })
export class ClientsModule {}
