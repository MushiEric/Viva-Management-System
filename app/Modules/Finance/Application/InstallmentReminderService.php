<?php

namespace App\Modules\Finance\Application;

use App\Models\User;
use App\Modules\Audit\Application\AuditLogger;
use App\Modules\Communication\Infrastructure\Sms\BeemSmsClient;
use App\Modules\Finance\Infrastructure\Models\Invoice;
use App\Modules\Settings\Infrastructure\Models\SystemSetting;
use DomainException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Tracks invoices a trainee started paying in installments but has not finished,
 * and flags them once the configured number of days has passed since the first payment.
 */
final readonly class InstallmentReminderService
{
    public function __construct(
        private BeemSmsClient $sms,
        private AuditLogger $audit,
    ) {
    }

    public function reminderDays(): int
    {
        return (int) (SystemSetting::current()->installment_reminder_days ?? 14);
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    public function due(): Collection
    {
        $days = $this->reminderDays();
        $cutoff = now()->subDays($days);

        $firstPaidAt = DB::table('payment_allocations')
            ->join('payments', 'payments.id', '=', 'payment_allocations.payment_id')
            ->whereColumn('payment_allocations.invoice_id', 'invoices.id')
            ->where('payments.status', 'confirmed')
            ->selectRaw('MIN(payments.paid_at)');

        return Invoice::query()
            ->select('invoices.*')
            ->selectSub($firstPaidAt, 'first_paid_at')
            ->with('trainee:id,trainee_number,full_name,phone')
            ->whereIn('status', ['partially_paid', 'overdue'])
            ->where('amount_paid', '>', 0)
            ->whereColumn('amount_paid', '<', 'total')
            ->where(clone $firstPaidAt, '<=', $cutoff)
            ->orderBy('first_paid_at')
            ->get()
            ->map(function (Invoice $invoice) {
                $firstPaidAt = Carbon::parse($invoice->getAttribute('first_paid_at'));

                return [
                    'invoice_id' => $invoice->id,
                    'invoice_number' => $invoice->invoice_number,
                    'trainee_id' => $invoice->trainee_id,
                    'trainee_number' => $invoice->trainee?->trainee_number,
                    'trainee_name' => $invoice->trainee?->full_name,
                    'phone' => $invoice->trainee?->phone,
                    'total' => (float) $invoice->total,
                    'amount_paid' => (float) $invoice->amount_paid,
                    'balance' => round((float) $invoice->total - (float) $invoice->amount_paid, 2),
                    'first_paid_at' => $firstPaidAt->toIso8601String(),
                    'days_since_first_payment' => (int) $firstPaidAt->diffInDays(now()),
                    'last_reminded_at' => $invoice->last_reminded_at?->toIso8601String(),
                ];
            })
            ->values();
    }

    public function sendSms(Invoice $invoice, User $actor): Invoice
    {
        if ((float) $invoice->amount_paid <= 0 || (float) $invoice->amount_paid >= (float) $invoice->total || in_array($invoice->status, ['draft', 'cancelled', 'paid'], true)) {
            throw new DomainException('This invoice has no outstanding installment balance.');
        }

        $trainee = $invoice->trainee;
        if (! $trainee?->phone || BeemSmsClient::normalizePhone($trainee->phone) === null) {
            throw new DomainException('The trainee has no valid phone number for an SMS reminder.');
        }
        if (! $this->sms->isConfigured()) {
            throw new DomainException('SMS is not configured. Add the Beem credentials before sending reminders.');
        }

        $balance = number_format((float) $invoice->total - (float) $invoice->amount_paid);
        $firstName = strtok($trainee->full_name, ' ');
        $brand = SystemSetting::current()->brand_name ?: 'VIVA Digital Center';

        $this->sms->send(
            $trainee->phone,
            "Hello {$firstName}, this is a friendly reminder from {$brand}. "
            ."You have a remaining balance of TZS {$balance} on invoice {$invoice->invoice_number}. "
            .'Please complete your payment. Thank you.',
        );

        $invoice->update(['last_reminded_at' => now()]);
        $this->audit->record($actor, 'invoice.installment_reminder_sent', $invoice, null, [
            'invoice_number' => $invoice->invoice_number,
            'balance' => $balance,
        ]);

        return $invoice->fresh();
    }
}
