// Module Doan - Hoi phi: du tru kinh phi, de nghi chi, chi ngoai ke hoach, tong ket
import { Module } from '@nestjs/common';
import { BudgetPlansService } from './budget-plans.service';
import { BudgetSummaryService } from './budget-summary.service';
import { BudgetController } from './budget.controller';
import { ExpenseDocxService } from './expense-docx.service';
import { ExpenseSignersService } from './expense-signers.service';
import { ExpensesService } from './expenses.service';

@Module({
  controllers: [BudgetController],
  providers: [BudgetPlansService, ExpensesService, BudgetSummaryService, ExpenseDocxService, ExpenseSignersService],
})
export class BudgetModule {}
