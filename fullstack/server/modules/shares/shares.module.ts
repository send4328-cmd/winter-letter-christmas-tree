import { Module } from '@nestjs/common';

import { SharesAutomation } from './shares.automation';
import { SharesController } from './shares.controller';
import { SharesService } from './shares.service';

@Module({
  controllers: [SharesController],
  providers: [SharesService, SharesAutomation],
  exports: [SharesService],
})
export class SharesModule {}
