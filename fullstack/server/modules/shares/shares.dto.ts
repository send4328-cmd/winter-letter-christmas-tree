import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

import {
  SHARE_ENCRYPTION_VERSION,
  SHARE_MAX_PHOTOS,
  type CreateShareRequest,
  type DeleteShareRequest,
  type ShareLetterInput,
  type SharePhotoInput,
  type UpdateShareRequest,
} from '@shared/api.interface';

export class SharePhotoInputDto implements SharePhotoInput {
  @IsString()
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  bucketId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  filePath?: string;
}

export class ShareLetterInputDto implements ShareLetterInput {
  @IsString()
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  bucketId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  filePath?: string;
}

export class CreateShareRequestDto implements CreateShareRequest {
  @IsInt()
  @IsIn([SHARE_ENCRYPTION_VERSION])
  encryptionVersion!: 1;

  @IsArray()
  @ArrayMaxSize(SHARE_MAX_PHOTOS)
  @ValidateNested({ each: true })
  @Type(() => SharePhotoInputDto)
  photos!: SharePhotoInputDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ShareLetterInputDto)
  letter?: ShareLetterInputDto | null;
}

export class DeleteShareRequestDto implements DeleteShareRequest {
  @IsString()
  @MaxLength(64)
  editToken!: string;
}

export class UpdateShareRequestDto implements UpdateShareRequest {
  @IsString()
  @MaxLength(64)
  editToken!: string;

  @IsInt()
  @IsIn([SHARE_ENCRYPTION_VERSION])
  encryptionVersion!: 1;

  @IsArray()
  @ArrayMaxSize(SHARE_MAX_PHOTOS)
  @ValidateNested({ each: true })
  @Type(() => SharePhotoInputDto)
  photos!: SharePhotoInputDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ShareLetterInputDto)
  letter?: ShareLetterInputDto | null;
}
