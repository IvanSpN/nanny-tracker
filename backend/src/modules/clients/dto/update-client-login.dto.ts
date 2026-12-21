import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

/** Тот же формат, к которому вход приводит логин: без пробелов по краям и в нижнем регистре. */
const normalizeLogin = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export const CLIENT_LOGIN_PATTERN = /^[a-z0-9._-]{3,32}$/;

export class UpdateClientLoginDto {
  @ApiProperty({
    example: 'anna.petrova',
    description: 'Новый логин клиента: 3–32 символа, латиница, цифры, точка, дефис, подчёркивание',
  })
  @Transform(normalizeLogin)
  @IsString()
  @Matches(CLIENT_LOGIN_PATTERN, {
    message: 'Логин: 3–32 символа — латинские буквы, цифры, точка, дефис или подчёркивание',
  })
  login!: string;
}
