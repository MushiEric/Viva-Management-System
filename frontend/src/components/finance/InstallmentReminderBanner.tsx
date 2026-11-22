import { useState } from 'react';
import { BellRing, ChevronDown, ChevronUp, MessageSquare, Wallet } from 'lucide-react';

export interface InstallmentReminder {
    invoice_id: number;
    invoice_number: string;
    trainee_id: number;
    trainee_number: string | null;
    trainee_name: string | null;
    phone: string | null;
    total: number;
    amount_paid: number;
    balance: number;
    first_paid_at: string;
    days_since_first_payment: number;
    last_reminded_at: string | null;
}

interface Props {
    reminders: InstallmentReminder[];
    reminderDays: number;
    canManage: boolean;
    sendingInvoiceId: number | null;
    onRecordPayment: (reminder: InstallmentReminder) => void;
    onSendSms: (reminder: InstallmentReminder) => void;
}

const COLLAPSED_COUNT = 3;
const money = (amount: number) => `TZS ${Number(amount).toLocaleString()}`;
const shortDate = (value: string) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function InstallmentReminderBanner({ reminders, reminderDays, canManage, sendingInvoiceId, onRecordPayment, onSendSms }: Props) {
    const [expanded, setExpanded] = useState(false);

    if (reminders.length === 0) {
        return null;
    }

    const totalBalance = reminders.reduce((sum, item) => sum + item.balance, 0);
    const visible = expanded ? reminders : reminders.slice(0, COLLAPSED_COUNT);
    const hidden = reminders.length - COLLAPSED_COUNT;

    return (
        <section role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-sm">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex gap-3">
                    <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <div>
                        <h2 className="font-display text-base font-bold text-amber-900">
                            {reminders.length} {reminders.length === 1 ? 'trainee has' : 'trainees have'} an unfinished installment
                        </h2>
                        <p className="text-sm text-amber-800">
                            More than {reminderDays} days since the first payment. {money(totalBalance)} still to collect.
                        </p>
                    </div>
                </div>
            </div>

            <ul className="mt-4 divide-y divide-amber-200 rounded-xl border border-amber-200 bg-white">
                {visible.map((item) => {
                    const percent = item.total > 0 ? Math.round((item.amount_paid / item.total) * 100) : 0;

                    return (
                        <li key={item.invoice_id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-bold text-ink">
                                    {item.trainee_name ?? 'Unknown trainee'}
                                    <span className="ml-2 font-medium text-slate-500">{item.invoice_number}</span>
                                </p>
                                <div className="mt-1.5 flex items-center gap-3">
                                    <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                                        <div className="h-full rounded-full bg-viva-green" style={{ width: `${percent}%` }} />
                                    </div>
                                    <p className="text-xs text-slate-600">
                                        Paid {money(item.amount_paid)} of {money(item.total)} · <strong className="text-red-700">{money(item.balance)} due</strong>
                                    </p>
                                </div>
                                <p className="mt-1 text-xs text-slate-500">
                                    First paid {shortDate(item.first_paid_at)} ({item.days_since_first_payment} days ago)
                                    {item.last_reminded_at && <> · SMS sent {shortDate(item.last_reminded_at)}</>}
                                </p>
                            </div>
                            {canManage && (
                                <div className="flex shrink-0 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => onSendSms(item)}
                                        disabled={!item.phone || sendingInvoiceId === item.invoice_id}
                                        title={item.phone ? `Send SMS to ${item.phone}` : 'No phone number on record'}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-viva-blue px-3 py-2 text-xs font-bold text-viva-blue disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <MessageSquare className="h-3.5 w-3.5" />
                                        {sendingInvoiceId === item.invoice_id ? 'Sending...' : 'Send SMS'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onRecordPayment(item)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-viva-green px-3 py-2 text-xs font-bold text-white"
                                    >
                                        <Wallet className="h-3.5 w-3.5" />
                                        Record payment
                                    </button>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>

            {hidden > 0 && (
                <button
                    type="button"
                    onClick={() => setExpanded(!expanded)}
                    className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-amber-900 hover:underline"
                >
                    {expanded ? <><ChevronUp className="h-4 w-4" />Show less</> : <><ChevronDown className="h-4 w-4" />Show {hidden} more</>}
                </button>
            )}
        </section>
    );
}
