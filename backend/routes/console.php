<?php

use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function (): void {
    $this->comment('MYFCam Laravel + React Vite Starter');
})->purpose('Display starter message');
