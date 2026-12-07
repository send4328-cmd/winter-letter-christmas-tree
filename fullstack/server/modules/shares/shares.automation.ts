import { Logger } from '@nestjs/common';
import { Automation, BindTrigger } from '@lark-apaas/fullstack-nestjs-core';

import { SharesService } from './shares.service';

@Automation()
export class SharesAutomation {
  private readonly logger = new Logger(SharesAutomation.name);

  constructor(private readonly sharesService: SharesService) {}

  @BindTrigger('daily_share_purge')
  async purgeExpiredShares(): Promise<void> {
    const removed = await this.sharesService.purgeExpired(1000);
    this.logger.log(`每日清理过期分享完成，共删除 ${removed} 条`);
  }
}
