<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['software_license_id', 'device_hash'])]
class SoftwareActivation extends Model {}
