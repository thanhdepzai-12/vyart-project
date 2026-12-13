<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['user_id', 'software_release_id', 'software_license_id'])]
class SoftwareDownload extends Model {}
