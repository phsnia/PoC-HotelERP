import { Body, Controller, Get, HttpCode, Post, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Login', description: 'Đăng nhập bằng username + password. Trả access_token (JWT, 15 phút) và refresh_token. Sai mật khẩu → 401.' })
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.username, dto.password);
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Refresh access token', description: 'Dùng refresh_token để lấy cặp access/refresh mới. Refresh token cũ bị thu hồi (rotate). Token hết hạn hoặc đã dùng → 401.' })
  refresh(@Body('refresh_token') token: string) {
    return this.auth.refresh(token);
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout', description: 'Thu hồi refresh token hiện tại. Access token vẫn valid đến khi hết hạn (stateless JWT).' })
  logout() {
    return { message: 'Logged out' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user info', description: 'Trả thông tin user đang đăng nhập: id, username, full_name, roles. Dùng để hiển thị tên + phân quyền trên UI.' })
  me(@Request() req: { user: { id: string } }) {
    return this.auth.me(req.user.id);
  }
}
