import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ErrorCode,
  type AuthSession,
  authSessionSchema,
  type ChangePasswordRequest,
  changePasswordRequestSchema,
  type ForgotPasswordRequest,
  forgotPasswordRequestSchema,
  type ResetPasswordRequest,
  resetPasswordRequestSchema,
  type VerifyEmailRequest,
  verifyEmailRequestSchema,
  type LoginRequest,
  loginRequestSchema,
  type MeResponse,
  meResponseSchema,
  type SignupRequest,
  signupRequestSchema,
  type UpdateMeRequest,
  updateMeRequestSchema,
} from '@leadpilot/shared';
import type { Request, Response } from 'express';
import { DomainError } from '../common/errors/domain-error';
import { ApiZodResponse, ZodBody } from '../common/validation/zod-swagger';
import type { Env } from '../config/env.schema';
import { type AuthContext, CurrentAuth, Public } from './auth-context';
import { sessionExpired } from './auth.errors';
import { AccountService } from './account.service';
import { AuthService } from './auth.service';
import {
  clearRefreshCookie,
  isSecureCookie,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie';
import type { IssuedSession } from './session.service';
import { SessionService } from './session.service';
import { NotForDemo } from './abuse-guards';
import { LoginLockout } from './login-lockout';

/** Sign-up, sign-in and the signed-in user. Rate limited per IP (SPEC §4.8). */
@ApiTags('auth')
@Controller('auth')
@UseGuards(ThrottlerGuard)
// `default` is the password-guessing budget (signup, login); `refresh` is a
// higher one, since every page load refreshes; `invites*` belong to the
// invite routes, which are limited per workspace.
@SkipThrottle({ refresh: true, invites: true, invitesDay: true })
export class AuthController {
  private readonly secureCookie: boolean;

  constructor(
    private readonly auth: AuthService,
    private readonly account: AccountService,
    private readonly sessions: SessionService,
    config: ConfigService<Env, true>,
    private readonly lockout: LoginLockout,
  ) {
    this.secureCookie = isSecureCookie(config.get('NODE_ENV', { infer: true }));
  }

  @Public()
  @Post('signup')
  @ApiOperation({ summary: 'Create a workspace and its owner, and sign in' })
  @ApiZodResponse(HttpStatus.CREATED, authSessionSchema, 'Signed in; refresh cookie set')
  async signup(
    @ZodBody(signupRequestSchema) body: SignupRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSession> {
    return this.startSession(res, await this.auth.signup(body));
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in to the most recently used workspace' })
  @ApiZodResponse(HttpStatus.OK, authSessionSchema, 'Signed in; refresh cookie set')
  async login(
    @ZodBody(loginRequestSchema) body: LoginRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSession> {
    try {
      await this.lockout.check(body.email);
    } catch (error) {
      const retryAfter = (error as { retryAfter?: number }).retryAfter;
      if (retryAfter) res.setHeader('Retry-After', String(retryAfter));
      throw error;
    }
    try {
      return this.startSession(res, await this.auth.login(body));
    } catch (error) {
      if (error instanceof DomainError && error.code === ErrorCode.AUTH_INVALID_CREDENTIALS) {
        await this.lockout.failed(body.email);
      }
      throw error;
    }
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Email a password reset link',
    description: 'Always 204, whether or not the address has an account.',
  })
  @ApiNoContentResponse({ description: 'Asked' })
  async forgotPassword(
    @ZodBody(forgotPasswordRequestSchema) body: ForgotPasswordRequest,
  ): Promise<void> {
    await this.account.requestPasswordReset(body.email);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Choose a new password with the token from the email',
    description: 'AUTH_TOKEN_INVALID when the link is wrong, used or expired. Ends every session.',
  })
  @ApiNoContentResponse({ description: 'Password changed' })
  async resetPassword(
    @ZodBody(resetPasswordRequestSchema) body: ResetPasswordRequest,
  ): Promise<void> {
    await this.account.resetPassword(body.token, body.password);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirm an email address with the token from the email' })
  @ApiNoContentResponse({ description: 'Verified' })
  async verifyEmail(@ZodBody(verifyEmailRequestSchema) body: VerifyEmailRequest): Promise<void> {
    await this.account.verifyEmail(body.token);
  }

  @NotForDemo()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change the password of the signed-in person',
    description:
      'The old password must be right. Every other session ends; this browser gets a new one.',
  })
  @ApiZodResponse(HttpStatus.OK, authSessionSchema, 'A fresh session; refresh cookie set')
  async changePassword(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(changePasswordRequestSchema) body: ChangePasswordRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSession> {
    return this.startSession(
      res,
      await this.auth.changePassword(auth.userId, auth.workspaceId, body),
    );
  }

  @NotForDemo()
  @Post('resend-verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Send the verification email again (at most once a minute)' })
  @ApiNoContentResponse({ description: 'Sent, or already verified' })
  async resendVerification(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.account.sendVerification(auth.userId);
  }

  @Public()
  @SkipThrottle({ default: true, refresh: false })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Swap the refresh cookie for a new access token (and a new cookie)',
    description:
      'A refresh token that was already swapped revokes every session of that sign-in (AUTH_REFRESH_REUSED).',
  })
  @ApiZodResponse(HttpStatus.OK, authSessionSchema, 'New session; refresh cookie replaced')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSession> {
    const token = readRefreshCookie(req);
    if (!token) throw sessionExpired();
    try {
      return this.startSession(res, await this.sessions.rotate(token));
    } catch (error) {
      // A cookie that no longer works is cleared, so the browser stops sending
      // it. A server error keeps it: the client can retry with the same token.
      if (error instanceof DomainError && error.status === HttpStatus.UNAUTHORIZED) {
        clearRefreshCookie(res, this.secureCookie);
      }
      throw error;
    }
  }

  @Public()
  @SkipThrottle({ default: true, refresh: true })
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out: revoke this sign-in on every tab, clear the cookie' })
  @ApiNoContentResponse({ description: 'Signed out (also when there was no session)' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = readRefreshCookie(req);
    if (token) await this.sessions.revoke(token);
    clearRefreshCookie(res, this.secureCookie);
  }

  @SkipThrottle({ default: true, refresh: true })
  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'The signed-in user, their workspace and role' })
  @ApiZodResponse(HttpStatus.OK, meResponseSchema, 'The signed-in user')
  me(@CurrentAuth() auth: AuthContext): Promise<MeResponse> {
    return this.auth.me(auth.userId, auth.workspaceId);
  }

  @SkipThrottle({ default: true, refresh: true })
  @Patch('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: "Save the user's language (null: follow the workspace)" })
  @ApiZodResponse(HttpStatus.OK, meResponseSchema, 'The updated user')
  updateMe(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(updateMeRequestSchema) body: UpdateMeRequest,
  ): Promise<MeResponse> {
    return this.auth.updateMe(auth.userId, auth.workspaceId, body);
  }

  private startSession(res: Response, session: IssuedSession): AuthSession {
    setRefreshCookie(res, session.refreshToken, this.secureCookie);
    return session.body;
  }
}
