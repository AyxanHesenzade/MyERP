import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module.js';
import { GoalsController } from './api/goals.controller.js';
import { GoalsService } from './service/goals.service.js';
import { TasksService } from './service/tasks.service.js';

@Module({ imports: [FinanceModule], controllers: [GoalsController], providers: [GoalsService, TasksService] })
export class GoalsModule {}
