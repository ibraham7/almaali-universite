import { Body, Controller, Delete, Get, Patch, Put, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { AccountService, MAX_AVATAR_BYTES } from './account.service.js';

interface AuthRequest extends Request { user: { id: string } }

// بيانات الحساب الشخصية: لكل مستخدم مسجّل دخوله، ويرى ويعدّل بياناته هو فقط.
@Controller('account')
@UseGuards(JwtGuard)
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('me') me(@Req() req: AuthRequest) { return this.account.me(req.user.id); }
  @Patch('me') update(@Body() body: { phone?: string | null; recoveryEmail?: string | null; language?: string }, @Req() req: AuthRequest) { return this.account.update(req.user.id, body ?? {}); }

  @Put('me/avatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AVATAR_BYTES + 1, files: 1 } }))
  setAvatar(@UploadedFile() file: { buffer: Buffer } | undefined, @Req() req: AuthRequest) { return this.account.setAvatar(req.user.id, file); }

  @Delete('me/avatar') removeAvatar(@Req() req: AuthRequest) { return this.account.removeAvatar(req.user.id); }

  @Get('me/avatar')
  async avatar(@Req() req: AuthRequest, @Res() res: Response) {
    const { mime, data } = await this.account.avatar(req.user.id);
    res.set({ 'Content-Type': mime, 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' }).send(data);
  }
}
