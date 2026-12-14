<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table): void {
                $table->index(['deleted_at', 'is_active', 'stock', 'sale_price', 'id'], 'products_storefront_listing_index');
                $table->index(['deleted_at', 'is_active', 'is_featured', 'id'], 'products_featured_listing_index');
            });

            if (in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
                Schema::table('products', function (Blueprint $table): void {
                    $table->fullText(['name', 'slug', 'sku', 'description'], 'products_search_fulltext');
                });
            }
        }

        if (Schema::hasTable('orders')) {
            Schema::table('orders', function (Blueprint $table): void {
                $table->index(['user_id', 'status', 'id'], 'orders_cursor_listing_index');
            });
        }

        if (Schema::hasTable('audit_logs')) {
            Schema::table('audit_logs', function (Blueprint $table): void {
                $table->index(['created_at', 'id'], 'audit_logs_cursor_listing_index');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('products')) {
            if (in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
                Schema::table('products', function (Blueprint $table): void {
                    $table->dropFullText('products_search_fulltext');
                });
            }

            Schema::table('products', function (Blueprint $table): void {
                $table->dropIndex('products_storefront_listing_index');
                $table->dropIndex('products_featured_listing_index');
            });
        }

        if (Schema::hasTable('orders')) {
            Schema::table('orders', function (Blueprint $table): void {
                $table->dropIndex('orders_cursor_listing_index');
            });
        }

        if (Schema::hasTable('audit_logs')) {
            Schema::table('audit_logs', function (Blueprint $table): void {
                $table->dropIndex('audit_logs_cursor_listing_index');
            });
        }
    }
};
