import { Module } from '@nestjs/common';
import { EducationController } from './api/education.controller.js';
import { EducationService } from './service/education.service.js';

@Module({ controllers: [EducationController], providers: [EducationService] })
export class EducationModule {}
