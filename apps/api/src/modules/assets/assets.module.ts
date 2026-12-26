import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module.js';
import { AssetsController } from './api/assets.controller.js';
import { ItemsService } from './service/items.service.js';

@Module({ imports: [FinanceModule], controllers: [AssetsController], providers: [ItemsService] })
export class AssetsModule {}
