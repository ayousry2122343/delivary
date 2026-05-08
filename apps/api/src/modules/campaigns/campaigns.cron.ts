import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CampaignsService } from './campaigns.service';

@Injectable()
export class CampaignsCronService {
  private readonly logger = new Logger(CampaignsCronService.name);

  constructor(private readonly campaigns: CampaignsService) {}

  @Cron('*/1 * * * *')
  async processScheduledCampaigns() {
    const result = await this.campaigns.executeScheduledCampaigns();
    if (result.processed > 0) {
      this.logger.log(`Processed ${result.processed} scheduled campaign(s)`);
    }
  }
}
