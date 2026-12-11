<?php

use App\Providers\AdminDashboardServiceProvider;
use App\Providers\AppServiceProvider;
use App\Providers\PhotoBoothServiceProvider;

return [
    AppServiceProvider::class,
    PhotoBoothServiceProvider::class,
    AdminDashboardServiceProvider::class,
];
