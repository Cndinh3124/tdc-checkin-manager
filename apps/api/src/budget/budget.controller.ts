// /api/admin/budget - Doan - Hoi phi. Moi vai tro xem / lap de nghi chi trong pham vi don vi;
// nhap du tru, duyet de nghi chi chi Doan truong (@Roles + kiem tra lai o service).
import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser as CurrentUserType } from '../common/current-user';
import { CurrentUser, Roles } from '../common/decorators';
import { ReasonDto } from '../common/dto/reason.dto';
import { BudgetPlansService } from './budget-plans.service';
import { BudgetSummaryService } from './budget-summary.service';
import { ApproveExpenseDto, CreateExpenseDto, CreatePlanDto, CreateSignerDto, ExpenseQuery, PlanQuery, SetSignersDto, SummaryQuery, UpdateExpenseDto, UpdatePlanDto, UpdateSignerDto } from './dto/budget.dto';
import { ExpenseDocxService } from './expense-docx.service';
import { ExpenseSignersService } from './expense-signers.service';
import { ExpensesService } from './expenses.service';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

@Controller('admin/budget')
export class BudgetController {
  constructor(
    private readonly plans: BudgetPlansService,
    private readonly expenses: ExpensesService,
    private readonly summary: BudgetSummaryService,
    private readonly docx: ExpenseDocxService,
    private readonly signers: ExpenseSignersService,
  ) {}

  @Header('Cache-Control', 'no-store')
  @Get('summary')
  getSummary(@CurrentUser() u: CurrentUserType, @Query() q: SummaryQuery) {
    return this.summary.summary(u, q);
  }

  @Get('plans')
  listPlans(@CurrentUser() u: CurrentUserType, @Query() q: PlanQuery) {
    return this.plans.list(u, q);
  }

  @Roles('SCHOOL_ADMIN')
  @Post('plans')
  createPlan(@CurrentUser() u: CurrentUserType, @Body() dto: CreatePlanDto) {
    return this.plans.create(u, dto);
  }

  @Roles('SCHOOL_ADMIN')
  @Patch('plans/:id')
  updatePlan(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePlanDto) {
    return this.plans.update(u, id, dto);
  }

  @Roles('SCHOOL_ADMIN')
  @Post('plans/:id/void') @HttpCode(200)
  voidPlan(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.plans.void(u, id, dto.reason);
  }

  @Roles('SCHOOL_ADMIN')
  @Header('Cache-Control', 'no-store')
  @Get('signers')
  listSigners(@CurrentUser() u: CurrentUserType) {
    return this.signers.list(u);
  }

  @Roles('SCHOOL_ADMIN')
  @Post('signers')
  createSigner(@CurrentUser() u: CurrentUserType, @Body() dto: CreateSignerDto) {
    return this.signers.create(u, dto);
  }

  @Roles('SCHOOL_ADMIN')
  @Patch('signers/:id')
  updateSigner(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSignerDto) {
    return this.signers.update(u, id, dto);
  }

  @Roles('SCHOOL_ADMIN')
  @Post('signers/:id/deactivate') @HttpCode(200)
  deactivateSigner(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    return this.signers.deactivate(u, id);
  }

  @Header('Cache-Control', 'no-store')
  @Get('expenses')
  listExpenses(@CurrentUser() u: CurrentUserType, @Query() q: ExpenseQuery) {
    return this.expenses.list(u, q);
  }

  @Post('expenses')
  createExpense(@CurrentUser() u: CurrentUserType, @Body() dto: CreateExpenseDto) {
    return this.expenses.create(u, dto);
  }

  @Get('expenses/:id')
  getExpense(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.get(u, id);
  }

  @Patch('expenses/:id')
  updateExpense(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExpenseDto) {
    return this.expenses.update(u, id, dto);
  }

  @Roles('SCHOOL_ADMIN')
  @Post('expenses/:id/approve') @HttpCode(200)
  approve(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveExpenseDto) {
    return this.expenses.approve(u, id, dto.signers);
  }

  @Roles('SCHOOL_ADMIN')
  @Put('expenses/:id/signers')
  setSigners(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetSignersDto) {
    return this.expenses.setSigners(u, id, dto.signers);
  }

  @Post('expenses/:id/cancel') @HttpCode(200)
  cancel(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.expenses.cancel(u, id, dto.reason);
  }

  @Get('expenses/:id/export.docx')
  async exportDocx(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const file = await this.docx.build(u, id);
    // ten tep co dinh, khong dua du lieu nguoi dung vao header
    res.set({ 'Content-Type': DOCX, 'Content-Disposition': 'attachment; filename="giay-de-nghi-chi.docx"', 'Cache-Control': 'no-store' });
    return new StreamableFile(file);
  }
}
