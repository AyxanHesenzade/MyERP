import { Module } from '@nestjs/common';
import { LearningController } from './api/learning.controller.js';
import { LearningService } from './service/learning.service.js';

@Module({ controllers: [LearningController], providers: [LearningService] })
export class LearningModule {}
