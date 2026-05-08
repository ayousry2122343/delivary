import { Module } from '@nestjs/common';
import { EmailTemplatesModule } from '../email-templates/email-templates.module';
import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { CampaignsCronService } from './campaigns.cron';

@Module({
  imports: [EmailTemplatesModule],
  controllers: [CampaignsController],
  providers: [CampaignsService, CampaignsCronService],
})
export class CampaignsModule {}
