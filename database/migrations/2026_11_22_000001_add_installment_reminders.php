<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('system_settings', function (Blueprint $table) {
            // Days after a trainee's first installment before the unpaid balance is flagged for follow-up.
            $table->unsignedSmallInteger('installment_reminder_days')->default(14)->after('mobile_money');
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->timestamp('last_reminded_at')->nullable()->after('issued_at');
        });
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropColumn('last_reminded_at');
        });

        Schema::table('system_settings', function (Blueprint $table) {
            $table->dropColumn('installment_reminder_days');
        });
    }
};
