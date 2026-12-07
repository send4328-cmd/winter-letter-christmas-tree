import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';

import type {
  DeleteShareResponse,
  ShareActiveDetail,
  ShareDetail,
} from '@shared/api.interface';
import { SharesService } from './shares.service';
import {
  CreateShareRequestDto,
  DeleteShareRequestDto,
  UpdateShareRequestDto,
} from './shares.dto';

@Controller('api/shares')
export class SharesController {
  constructor(private readonly sharesService: SharesService) {}

  @Post()
  create(@Body() dto: CreateShareRequestDto) {
    return this.sharesService.createShare(dto);
  }

  @Post('purge')
  @HttpCode(200)
  async purge(): Promise<{ removed: number }> {
    const removed = await this.sharesService.purgeExpired(50);
    return { removed };
  }

  @Get(':code')
  get(@Param('code') code: string): Promise<ShareDetail> {
    return this.sharesService.getShare(code);
  }

  @Put(':code')
  update(
    @Param('code') code: string,
    @Body() dto: UpdateShareRequestDto,
  ): Promise<ShareActiveDetail> {
    return this.sharesService.updateShare(code, dto);
  }

  @Delete(':code')
  @HttpCode(200)
  delete(
    @Param('code') code: string,
    @Body() dto: DeleteShareRequestDto,
  ): Promise<DeleteShareResponse> {
    return this.sharesService.deleteShare(code, dto);
  }
}
