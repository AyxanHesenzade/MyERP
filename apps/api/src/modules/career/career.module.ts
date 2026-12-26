import { Module } from '@nestjs/common';
import { CareerController } from './api/career.controller.js';
import { ApplicationsService } from './service/applications.service.js';
import { CareerTodayService } from './service/career-today.service.js';
import { TemplatesService } from './service/templates.service.js';

@Module({ controllers: [CareerController], providers: [ApplicationsService, TemplatesService, CareerTodayService] })
export class CareerModule {}
